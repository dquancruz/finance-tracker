import { MAX_AMOUNT_MINOR } from '@finance-tracker/finance-utils';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsObjectIdField } from '../../common/object-id-field';
import { IsCalendarDate } from '../../common/calendar-date';
import { IfSent } from '../../common/if-sent';

/** The type cannot change. `categoryId` and `notes` are cleared with `null`. */
export class UpdateTransactionDto {
  @IfSent()
  @IsObjectIdField()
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
  @IsObjectIdField()
  categoryId?: string | null;

  @IfSent()
  @IsObjectIdField()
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
