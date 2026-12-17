import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  calendarDayEnd,
  occurrenceOnOrAfter,
} from '@finance-tracker/finance-utils';
import { Model } from 'mongoose';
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

/** Most transactions one rule creates in a run; the rest wait for the next. */
export const MAX_CATCH_UP = 100;

const isDuplicateKey = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === 11000;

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
    for (const rule of rules) {
      // One broken rule must not hold back everyone else's
      try {
        created += await this.processRule(rule);
      } catch (error) {
        this.logger.error(
          `Could not process recurring rule ${String(rule._id)}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
    if (created > 0) {
      this.logger.log(`Created ${created} recurring transaction(s)`);
    }
    return created;
  }

  /** Creates what one rule has due; also run when a rule is created or resumed. */
  async processRule(rule: RecurringRuleDocument): Promise<number> {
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
        await new this.transactionModel({
          ...entry,
          userId: rule.userId,
          currency,
          date: dueDate,
          dueDate,
          recurringRuleId: ruleId,
        }).save();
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
    await this.ruleModel
      .updateOne(
        { _id: rule._id, nextDueDate: startingAt },
        {
          $set: { nextDueDate: dueDate, ...(finished && { isActive: false }) },
        },
      )
      .exec();
    return created;
  }
}
