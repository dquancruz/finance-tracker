import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { DEFAULT_CURRENCY } from '@finance-tracker/finance-utils';
import { GOAL_STATUSES, type GoalStatus } from '@finance-tracker/shared';
import { HydratedDocument } from 'mongoose';
import { MINOR_UNITS } from '../../common/minor-units';

export type GoalDocument = HydratedDocument<Goal>;

// status follows from the amounts: a save over a version that changed fails
// instead of storing a status computed from stale amounts
@Schema({ timestamps: true, optimisticConcurrency: true })
export class Goal {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name: string;

  @Prop({
    required: true,
    uppercase: true,
    trim: true,
    maxlength: 3,
    default: DEFAULT_CURRENCY,
  })
  currency: string;

  @Prop({ required: true, min: 1, validate: MINOR_UNITS })
  targetMinor: number;

  @Prop()
  targetDate?: Date;

  @Prop({ required: true, default: 0, min: 0, validate: MINOR_UNITS })
  currentMinor: number;

  @Prop({ required: true, default: 0, min: 0, validate: MINOR_UNITS })
  monthlyContributionMinor: number;

  @Prop()
  icon?: string;

  @Prop()
  color?: string;

  @Prop({
    type: String,
    required: true,
    enum: GOAL_STATUSES,
    default: 'active',
  })
  status: GoalStatus;

  @Prop()
  deletedAt?: Date;
}

export const GoalSchema = SchemaFactory.createForClass(Goal);

GoalSchema.index({ userId: 1, deletedAt: 1, _id: 1 });
