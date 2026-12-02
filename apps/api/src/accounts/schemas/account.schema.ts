import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { DEFAULT_CURRENCY } from '@finance-tracker/finance-utils';
import { ACCOUNT_TYPES, type AccountType } from '@finance-tracker/shared';
import { HydratedDocument } from 'mongoose';
import { MINOR_UNITS } from '../../common/minor-units';

export type AccountDocument = HydratedDocument<Account>;

@Schema({ timestamps: true })
export class Account {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 60 })
  name: string;

  @Prop({ type: String, required: true, enum: ACCOUNT_TYPES })
  type: AccountType;

  @Prop({
    required: true,
    uppercase: true,
    trim: true,
    maxlength: 3,
    default: DEFAULT_CURRENCY,
  })
  currency: string;

  @Prop({ required: true, default: 0, validate: MINOR_UNITS })
  openingBalanceMinor: number;

  @Prop({ min: 0, validate: MINOR_UNITS })
  creditLimitMinor?: number;

  @Prop({ trim: true, maxlength: 60 })
  institution?: string;

  @Prop()
  color?: string;

  @Prop()
  icon?: string;

  @Prop()
  archivedAt?: Date;

  @Prop()
  deletedAt?: Date;
}

export const AccountSchema = SchemaFactory.createForClass(Account);

AccountSchema.index({ userId: 1, deletedAt: 1, _id: 1 });
