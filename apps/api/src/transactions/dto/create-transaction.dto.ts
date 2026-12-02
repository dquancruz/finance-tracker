import { MAX_AMOUNT_MINOR } from '@finance-tracker/finance-utils';
import {
  TRANSACTION_TYPES,
  type TransactionType,
} from '@finance-tracker/shared';
import {
  IsIn,
  IsInt,
  IsMongoId,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsCalendarDate } from '../../common/calendar-date';
import { IfSent } from '../../common/if-sent';

/**
 * What describes a movement, shared with recurring rules. There is no
 * `currency`: it is always the account's.
 */
export class TransactionFieldsDto {
  @IsIn(TRANSACTION_TYPES)
  type: TransactionType;

  @IsMongoId()
  accountId: string;

  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  amountMinor: number;

  @IfSent()
  @IsMongoId()
  categoryId?: string;

  @IfSent()
  @IsMongoId()
  toAccountId?: string;

  @IfSent()
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  toAmountMinor?: number;

  @IfSent()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateTransactionDto extends TransactionFieldsDto {
  @IsCalendarDate()
  date: string;
}
