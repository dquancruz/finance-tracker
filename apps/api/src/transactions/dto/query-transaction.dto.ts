import {
  TRANSACTION_TYPES,
  type TransactionType,
} from '@finance-tracker/shared';
import { IsIn, IsMongoId, IsOptional } from 'class-validator';
import { IsCalendarDate } from '../../common/calendar-date';
import { CursorQueryDto } from '../../common/cursor-pagination';

export class QueryTransactionDto extends CursorQueryDto {
  @IsOptional()
  @IsIn(TRANSACTION_TYPES)
  type?: TransactionType;

  /** Either side of a transfer. */
  @IsOptional()
  @IsMongoId()
  accountId?: string;

  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  /** Both ends included. */
  @IsOptional()
  @IsCalendarDate()
  dateFrom?: string;

  @IsOptional()
  @IsCalendarDate()
  dateTo?: string;
}
