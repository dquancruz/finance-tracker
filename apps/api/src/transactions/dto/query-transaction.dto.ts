import {
  TRANSACTION_TYPES,
  type TransactionType,
} from '@finance-tracker/shared';
import { IsIn, IsOptional } from 'class-validator';
import { IsObjectIdField } from '../../common/object-id-field';
import { IsCalendarDate } from '../../common/calendar-date';
import { CursorQueryDto } from '../../common/cursor-pagination';

export class QueryTransactionDto extends CursorQueryDto {
  @IsOptional()
  @IsIn(TRANSACTION_TYPES)
  type?: TransactionType;

  /** Either side of a transfer. */
  @IsOptional()
  @IsObjectIdField()
  accountId?: string;

  @IsOptional()
  @IsObjectIdField()
  categoryId?: string;

  /** Both ends included. */
  @IsOptional()
  @IsCalendarDate()
  dateFrom?: string;

  @IsOptional()
  @IsCalendarDate()
  dateTo?: string;
}
