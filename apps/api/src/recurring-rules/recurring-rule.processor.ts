import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  calendarDayEnd,
  MAX_CATCH_UP,
  occurrenceOnOrAfter,
} from '@finance-tracker/finance-utils';
import { Model } from 'mongoose';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { EntryService } from '../transactions/entry.service';
import {
  Transaction,
  TransactionDocument,
} from '../transactions/schemas/transaction.schema';
import { UsersService } from '../users/users.service';
import {
  RecurringRule,
  RecurringRuleDocument,
} from './schemas/recurring-rule.schema';

const isDuplicateKey = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === 11000;

/** What processing rules wrote, to announce it once. */
export interface RuleChanges {
  transactionIds: string[];
  /** Rules whose next date moved. */
  ruleIds: string[];
}

export const noChanges = (): RuleChanges => ({
  transactionIds: [],
  ruleIds: [],
});

/**
 * Daily job that creates a transaction for every due date of every active
 * recurring rule, overdue ones included. Running it again creates nothing
 * twice: the unique index on (recurringRuleId, dueDate) rejects the repeat.
 */
@Injectable()
export class RecurringRuleProcessor {
  private readonly logger = new Logger(RecurringRuleProcessor.name);

  constructor(
    @InjectModel(RecurringRule.name)
    private readonly ruleModel: Model<RecurringRuleDocument>,
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    private readonly entryService: EntryService,
    private readonly usersService: UsersService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async handleDueRules(): Promise<number> {
    const rules = await this.ruleModel
      .find({
        isActive: true,
        deletedAt: { $exists: false },
        nextDueDate: { $lte: calendarDayEnd() },
      })
      .exec();

    let created = 0;
    // one announcement per user, however many rules they have
    const byUser = new Map<string, RuleChanges>();
    for (const rule of rules) {
      const changes = byUser.get(rule.userId) ?? noChanges();
      byUser.set(rule.userId, changes);
      // One broken rule must not hold back everyone else's
      try {
        created += await this.processRule(rule, changes);
      } catch (error) {
        this.logger.error(
          `Could not process recurring rule ${String(rule._id)}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
    for (const [userId, changes] of byUser) this.announce(userId, changes);
    if (created > 0) {
      this.logger.log(`Created ${created} recurring transaction(s)`);
    }
    return created;
  }

  announce(userId: string, changes: RuleChanges): void {
    this.realtime.emitChange(
      userId,
      'transaction:created',
      changes.transactionIds,
    );
    this.realtime.emitChange(userId, 'recurring-rule:updated', changes.ruleIds);
  }

  /**
   * Creates what one rule has due; also run when a rule is created or resumed.
   * Each write is added to `changes` as it happens, so that a failure halfway
   * still announces what was saved; the caller announces.
   */
  async processRule(
    rule: RecurringRuleDocument,
    changes: RuleChanges = noChanges(),
  ): Promise<number> {
    if (!(await this.usersService.findById(rule.userId))) return 0;

    const ruleId = String(rule._id);
    const { type, accountId, amountMinor, categoryId } = rule.template;
    const { toAccountId, toAmountMinor, notes } = rule.template;
    // Throws, leaving the rule where it is, if an account was archived
    const { entry, currency } = await this.entryService.resolve(
      rule.userId,
      {
        type,
        accountId,
        amountMinor,
        categoryId,
        toAccountId,
        toAmountMinor,
        notes: notes ?? rule.description,
      },
      // a category deleted since does not stop the charge
      { keptCategoryId: categoryId },
    );

    const today = calendarDayEnd();
    const startingAt = rule.nextDueDate;
    let dueDate = startingAt;
    let created = 0;
    let handled = 0;

    const isDue = () =>
      dueDate <= today && (!rule.endDate || dueDate <= rule.endDate);
    while (isDue() && handled < MAX_CATCH_UP) {
      try {
        const saved = await new this.transactionModel({
          ...entry,
          userId: rule.userId,
          currency,
          date: dueDate,
          dueDate,
          recurringRuleId: ruleId,
        }).save();
        changes.transactionIds.push(String(saved._id));
        created += 1;
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
      handled += 1;
      dueDate = occurrenceOnOrAfter(
        rule.startDate,
        rule.frequency,
        new Date(dueDate.getTime() + 1),
      );
    }

    if (isDue()) {
      this.logger.warn(
        `Recurring rule ${ruleId} reached the limit of ${MAX_CATCH_UP} per run; still due from ${dueDate.toISOString().slice(0, 10)}`,
      );
    }
    const finished = !!rule.endDate && dueDate > rule.endDate;
    // Only if nobody moved the schedule while this ran
    const moved = await this.ruleModel
      .updateOne(
        { _id: rule._id, nextDueDate: startingAt },
        {
          $set: { nextDueDate: dueDate, ...(finished && { isActive: false }) },
        },
      )
      .exec();
    if (moved.modifiedCount > 0) changes.ruleIds.push(ruleId);
    return created;
  }
}
