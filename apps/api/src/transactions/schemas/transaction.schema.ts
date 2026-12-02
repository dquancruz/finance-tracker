import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  TRANSACTION_TYPES,
  type TransactionType,
} from '@finance-tracker/shared';
import { HydratedDocument } from 'mongoose';
import { MINOR_UNITS } from '../../common/minor-units';

export type TransactionDocument = HydratedDocument<Transaction>;

@Schema({ timestamps: true })
export class Transaction {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  accountId: string;

  @Prop({ type: String, required: true, enum: TRANSACTION_TYPES })
  type: TransactionType;

  @Prop({ required: true, min: 1, validate: MINOR_UNITS })
  amountMinor: number;

  /** Always the currency of `accountId`. */
  @Prop({ required: true })
  currency: string;

  @Prop({ required: true })
  date: Date;

  @Prop()
  categoryId?: string;

  @Prop()
  toAccountId?: string;

  @Prop({ min: 1, validate: MINOR_UNITS })
  toAmountMinor?: number;

  @Prop()
  recurringRuleId?: string;

  @Prop()
  dueDate?: Date;

  @Prop()
  debtId?: string;

  @Prop({ trim: true, maxlength: 500 })
  notes?: string;

  @Prop()
  deletedAt?: Date;
}

export const TransactionSchema = SchemaFactory.createForClass(Transaction);

TransactionSchema.index({ userId: 1, deletedAt: 1, date: -1, _id: -1 });
TransactionSchema.index({ userId: 1, accountId: 1 });
TransactionSchema.index({ userId: 1, toAccountId: 1 });
// One transaction per due date of a rule, soft-deleted ones included: what
// someone deleted is not created again.
TransactionSchema.index(
  { recurringRuleId: 1, dueDate: 1 },
  {
    unique: true,
    partialFilterExpression: { recurringRuleId: { $exists: true } },
  },
);
