import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  calendarToday,
  occurrenceOnOrAfter,
} from '@finance-tracker/finance-utils';
import type { ICursorPage } from '@finance-tracker/shared';
import { Model, QueryFilter } from 'mongoose';
import {
  CursorQueryDto,
  DEFAULT_PAGE_SIZE,
  toCursorPage,
} from '../common/cursor-pagination';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { EntryService } from '../transactions/entry.service';
import {
  CreateRecurringRuleDto,
  UpdateRecurringRuleDto,
} from './dto/recurring-rule.dto';
import { noChanges, RecurringRuleProcessor } from './recurring-rule.processor';
import {
  RecurringRule,
  RecurringRuleDocument,
} from './schemas/recurring-rule.schema';

const END_BEFORE_START = 'endDate cannot be before startDate';

@Injectable()
export class RecurringRulesService {
  private readonly logger = new Logger(RecurringRulesService.name);

  constructor(
    @InjectModel(RecurringRule.name)
    private readonly ruleModel: Model<RecurringRuleDocument>,
    private readonly entryService: EntryService,
    private readonly processor: RecurringRuleProcessor,
    private readonly realtime: RealtimeGateway,
  ) {}

  /**
   * Announces the write and then what charging it created. The rule's own event
   * already covers its dates moving.
   */
  private async chargeAndAnnounce(
    rule: RecurringRuleDocument,
    event: 'recurring-rule:created' | 'recurring-rule:updated',
  ): Promise<RecurringRuleDocument> {
    const changes = noChanges();
    try {
      return await this.chargeDue(rule, changes);
    } finally {
      this.realtime.emitChange(rule.userId, event, [String(rule._id)]);
      this.processor.announce(rule.userId, { ...changes, ruleIds: [] });
    }
  }

  /**
   * Creates what is already due, so that it does not wait for the daily job,
   * and returns the rule as that left it. If it fails the rule stays saved and
   * the job tries again.
   */
  private async chargeDue(
    rule: RecurringRuleDocument,
    changes: ReturnType<typeof noChanges>,
  ): Promise<RecurringRuleDocument> {
    try {
      await this.processor.processRule(rule, changes);
    } catch (error) {
      this.logger.error(
        `Could not process recurring rule ${String(rule._id)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return rule;
    }
    return this.findOwned(String(rule._id), rule.userId);
  }

  private async findOwned(
    id: string,
    userId: string,
  ): Promise<RecurringRuleDocument> {
    const rule = await this.ruleModel
      .findOne({ _id: id, userId, deletedAt: { $exists: false } })
      .exec();
    if (!rule) throw new NotFoundException('Recurring rule not found');
    return rule;
  }

  async create(
    userId: string,
    dto: CreateRecurringRuleDto,
  ): Promise<RecurringRuleDocument> {
    const { entry } = await this.entryService.resolve(userId, dto.template);
    const startDate = new Date(dto.startDate);
    const endDate = dto.endDate ? new Date(dto.endDate) : undefined;
    if (endDate && endDate < startDate) {
      throw new BadRequestException(END_BEFORE_START);
    }
    const rule = await new this.ruleModel({
      userId,
      description: dto.description,
      template: entry,
      frequency: dto.frequency,
      startDate,
      nextDueDate: startDate,
      endDate,
    }).save();
    return this.chargeAndAnnounce(rule, 'recurring-rule:created');
  }

  async findAllForUser(
    userId: string,
    query: CursorQueryDto,
  ): Promise<ICursorPage<RecurringRuleDocument>> {
    const filter: QueryFilter<RecurringRuleDocument> = {
      userId,
      deletedAt: { $exists: false },
    };
    if (query.cursor) filter._id = { $gt: query.cursor };
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const docs = await this.ruleModel
      .find(filter)
      .sort({ _id: 1 })
      .limit(limit + 1)
      .exec();
    return toCursorPage(docs, limit);
  }

  findOneForUser(id: string, userId: string): Promise<RecurringRuleDocument> {
    return this.findOwned(id, userId);
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateRecurringRuleDto,
  ): Promise<RecurringRuleDocument> {
    const rule = await this.findOwned(id, userId);

    if (dto.template) {
      const { entry } = await this.entryService.resolve(userId, dto.template, {
        keptAccountIds: [
          rule.template.accountId,
          ...(rule.template.toAccountId ? [rule.template.toAccountId] : []),
        ],
        // a category was only checked for the type the rule had
        keptCategoryId:
          dto.template.type === rule.template.type
            ? rule.template.categoryId
            : undefined,
      });
      rule.set('template', entry);
    }
    if (dto.description !== undefined) rule.description = dto.description;
    if (dto.endDate !== undefined) {
      const endDate = dto.endDate ? new Date(dto.endDate) : undefined;
      if (endDate && endDate < rule.startDate) {
        throw new BadRequestException(END_BEFORE_START);
      }
      rule.set('endDate', endDate);
    }

    const resuming = dto.isActive === true && !rule.isActive;
    if (dto.isActive !== undefined) rule.isActive = dto.isActive;
    const newFrequency =
      dto.frequency !== undefined && dto.frequency !== rule.frequency;
    if (newFrequency) rule.frequency = dto.frequency!;

    if (resuming || newFrequency) {
      // What fell due while the rule was paused is not owed
      const today = calendarToday();
      const from =
        resuming && rule.nextDueDate < today ? today : rule.nextDueDate;
      rule.nextDueDate = occurrenceOnOrAfter(
        rule.startDate,
        rule.frequency,
        from,
      );
    }
    const saved = await rule.save();
    if (resuming) {
      return this.chargeAndAnnounce(saved, 'recurring-rule:updated');
    }
    this.realtime.emitChange(userId, 'recurring-rule:updated', [id]);
    return saved;
  }

  async softDelete(id: string, userId: string): Promise<RecurringRuleDocument> {
    const rule = await this.findOwned(id, userId);
    rule.deletedAt = new Date();
    const deleted = await rule.save();
    this.realtime.emitChange(userId, 'recurring-rule:deleted', [id]);
    return deleted;
  }
}
