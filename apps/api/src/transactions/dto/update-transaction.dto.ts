import { MAX_AMOUNT_MINOR } from '@finance-tracker/finance-utils';
import {
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsCalendarDate } from '../../common/calendar-date';
import { IfSent } from '../../common/if-sent';

/** The type cannot change. `categoryId` and `notes` are cleared with `null`. */
export class UpdateTransactionDto {
  @IfSent()
  @IsMongoId()
  accountId?: string;

  @IfSent()
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  amountMinor?: number;

  @IfSent()
  @IsCalendarDate()
  date?: string;

  @IsOptional()
  @IsMongoId()
  categoryId?: string | null;

  @IfSent()
  @IsMongoId()
  toAccountId?: string;

  @IfSent()
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  toAmountMinor?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}
