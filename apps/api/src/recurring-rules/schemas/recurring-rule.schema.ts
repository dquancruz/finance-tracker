import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  TRANSACTION_TYPES,
  type RecurringFrequency,
  type TransactionType,
} from '@finance-tracker/shared';
import { HydratedDocument } from 'mongoose';
import { MINOR_UNITS } from '../../common/minor-units';

export type RecurringRuleDocument = HydratedDocument<RecurringRule>;

@Schema({ _id: false })
export class TransactionTemplate {
  @Prop({ type: String, required: true, enum: TRANSACTION_TYPES })
  type: TransactionType;

  @Prop({ required: true })
  accountId: string;

  @Prop({ required: true, min: 1, validate: MINOR_UNITS })
  amountMinor: number;

  @Prop()
  categoryId?: string;

  @Prop()
  toAccountId?: string;

  @Prop({ min: 1, validate: MINOR_UNITS })
  toAmountMinor?: number;

  @Prop({ trim: true, maxlength: 500 })
  notes?: string;
}
export const TransactionTemplateSchema =
  SchemaFactory.createForClass(TransactionTemplate);

@Schema({ timestamps: true, collection: 'recurring_rules' })
export class RecurringRule {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  description: string;

  @Prop({ type: TransactionTemplateSchema, required: true })
  template: TransactionTemplate;

  @Prop({
    type: String,
    required: true,
    enum: ['daily', 'weekly', 'monthly', 'yearly'],
  })
  frequency: RecurringFrequency;

  @Prop({ required: true })
  startDate: Date;

  /** The first due date without a transaction. */
  @Prop({ required: true })
  nextDueDate: Date;

  /** Last day a transaction can be due. */
  @Prop()
  endDate?: Date;

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  deletedAt?: Date;
}

export const RecurringRuleSchema = SchemaFactory.createForClass(RecurringRule);

RecurringRuleSchema.index({ userId: 1, deletedAt: 1, _id: 1 });
RecurringRuleSchema.index({ isActive: 1, nextDueDate: 1 });
