import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  DEBT_KINDS,
  type DebtKind,
  type InterestType,
} from '@finance-tracker/shared';
import { HydratedDocument } from 'mongoose';
import { MINOR_UNITS } from '../../common/minor-units';

export type DebtDocument = HydratedDocument<Debt>;

@Schema({ _id: false })
export class DebtInstallment {
  @Prop({ required: true })
  n: number;

  @Prop({ required: true })
  dueDate: Date;

  @Prop({ required: true, validate: MINOR_UNITS })
  principalMinor: number;

  @Prop({ required: true, validate: MINOR_UNITS })
  interestMinor: number;

  @Prop({ required: true, validate: MINOR_UNITS })
  totalDueMinor: number;

  @Prop()
  paidAt?: Date;

  @Prop()
  transactionId?: string;

  @Prop()
  paidExternally?: boolean;

  @Prop({ validate: MINOR_UNITS })
  paidMinor?: number;
}
export const DebtInstallmentSchema =
  SchemaFactory.createForClass(DebtInstallment);

@Schema({ timestamps: true })
export class Debt {
  @Prop({ required: true })
  userId: string;

  @Prop({ type: String, required: true, enum: DEBT_KINDS })
  kind: DebtKind;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name: string;

  @Prop({ trim: true, maxlength: 60 })
  lender?: string;

  @Prop()
  accountId?: string;

  @Prop({ required: true, uppercase: true, trim: true, maxlength: 3 })
  currency: string;

  @Prop({ required: true, min: 1, validate: MINOR_UNITS })
  principalMinor: number;

  @Prop({ min: 0 })
  interestRate?: number;

  @Prop({
    type: String,
    required: true,
    enum: ['none', 'simple', 'compound'],
    default: 'none',
  })
  interestType: InterestType;

  @Prop({ required: true, min: 1 })
  numInstallments: number;

  @Prop({ required: true })
  startDate: Date;

  @Prop({ type: [DebtInstallmentSchema], default: [] })
  schedule: DebtInstallment[];

  @Prop()
  closedAt?: Date;

  @Prop()
  deletedAt?: Date;
}

export const DebtSchema = SchemaFactory.createForClass(Debt);

DebtSchema.index({ userId: 1, deletedAt: 1, _id: 1 });
