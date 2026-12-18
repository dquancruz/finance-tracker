import { IsInt, IsOptional, IsPositive, Max } from 'class-validator';
import { MAX_AMOUNT_MINOR } from '@finance-tracker/finance-utils';

export class PayInstallmentDto {
  /** Defaults to the installment's `totalDueMinor` when omitted. */
  @IsOptional()
  @IsInt()
  @IsPositive()
  @Max(MAX_AMOUNT_MINOR)
  paidAmountMinor?: number;
}
