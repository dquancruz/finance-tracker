import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { projectGoal } from '@finance-tracker/finance-utils';
import type { ICursorPage, IGoalProjection } from '@finance-tracker/shared';
import { Error as MongooseError, Model, QueryFilter } from 'mongoose';
import {
  CursorQueryDto,
  DEFAULT_PAGE_SIZE,
  toCursorPage,
} from '../common/cursor-pagination';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateGoalDto, UpdateGoalDto } from './dto/goal.dto';
import { goalStatus } from './goal-status';
import { Goal, GoalDocument } from './schemas/goal.schema';

@Injectable()
export class GoalsService {
  constructor(
    @InjectModel(Goal.name)
    private readonly goalModel: Model<GoalDocument>,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** The only way a goal is read: never another user's or a deleted one. */
  private async findOwned(id: string, userId: string): Promise<GoalDocument> {
    const goal = await this.goalModel
      .findOne({ _id: id, userId, deletedAt: { $exists: false } })
      .exec();
    if (!goal) throw new NotFoundException('Goal not found');
    return goal;
  }

  private async save(goal: GoalDocument): Promise<GoalDocument> {
    try {
      return await goal.save();
    } catch (error) {
      if (
        error instanceof MongooseError.VersionError ||
        error instanceof MongooseError.DocumentNotFoundError
      ) {
        throw new ConflictException('The goal changed: load it and try again');
      }
      throw error;
    }
  }

  async create(userId: string, dto: CreateGoalDto): Promise<GoalDocument> {
    const goal = new this.goalModel({ ...dto, userId });
    goal.status = goalStatus(goal);
    const saved = await this.save(goal);
    this.realtime.emitChange(userId, 'goal:created', [String(saved._id)]);
    return saved;
  }

  /** Oldest first. */
  async findAllForUser(
    userId: string,
    query: CursorQueryDto,
  ): Promise<ICursorPage<GoalDocument>> {
    const filter: QueryFilter<GoalDocument> = {
      userId,
      deletedAt: { $exists: false },
    };
    if (query.cursor) filter._id = { $gt: query.cursor };
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const docs = await this.goalModel
      .find(filter)
      .sort({ _id: 1 })
      .limit(limit + 1)
      .exec();
    return toCursorPage(docs, limit);
  }

  findOneForUser(id: string, userId: string): Promise<GoalDocument> {
    return this.findOwned(id, userId);
  }

  async update(
    id: string,
    userId: string,
    dto: UpdateGoalDto,
  ): Promise<GoalDocument> {
    const goal = await this.findOwned(id, userId);
    // A transformed DTO has every declared field, undefined when not sent
    for (const [key, value] of Object.entries(dto)) {
      // setting a field to undefined removes it
      if (value !== undefined) goal.set(key, value ?? undefined);
    }
    goal.status = goalStatus(goal);
    const saved = await this.save(goal);
    this.realtime.emitChange(userId, 'goal:updated', [id]);
    return saved;
  }

  async softDelete(id: string, userId: string): Promise<GoalDocument> {
    const goal = await this.findOwned(id, userId);
    goal.deletedAt = new Date();
    const deleted = await this.save(goal);
    this.realtime.emitChange(userId, 'goal:deleted', [id]);
    return deleted;
  }

  /** From today, saving the monthly contribution; a paused goal as if resumed. */
  async project(id: string, userId: string): Promise<IGoalProjection> {
    const goal = await this.findOwned(id, userId);
    const { months, reachDate, series } = projectGoal({
      currentMinor: goal.currentMinor,
      targetMinor: goal.targetMinor,
      monthlyContributionMinor: goal.monthlyContributionMinor,
    });
    return {
      goalId: String(goal._id),
      currency: goal.currency,
      months,
      reachDate,
      series,
    };
  }
}
