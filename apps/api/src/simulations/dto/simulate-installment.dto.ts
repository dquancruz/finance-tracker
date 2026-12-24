import {
  MAX_AMOUNT_MINOR,
  MAX_INSTALLMENTS,
  MAX_INTEREST_RATE,
} from '@finance-tracker/finance-utils';
import type { InterestType } from '@finance-tracker/shared';
import { IsIn, IsInt, IsNumber, Matches, Max, Min } from 'class-validator';
import { IfSent } from '../../common/if-sent';

export class SimulateInstallmentDto {
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  amountMinor: number;

  @IsInt()
  @Min(1)
  @Max(MAX_INSTALLMENTS)
  numInstallments: number;

  @IfSent()
  @IsIn(['none', 'simple', 'compound'])
  interestType?: InterestType;

  /** Annual rate as a fraction: 0.18 is 18%. */
  @IfSent()
  @IsNumber()
  @Min(0)
  @Max(MAX_INTEREST_RATE)
  interestRate?: number;

  /** Of `amountMinor` and of the answer; the default currency when not sent. */
  @IfSent()
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code' })
  currency?: string;
}
