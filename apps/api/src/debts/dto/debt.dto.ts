import {
  MAX_AMOUNT_MINOR,
  MAX_INSTALLMENTS,
  MAX_INTEREST_RATE,
} from '@finance-tracker/finance-utils';
import {
  DEBT_KINDS,
  type DebtKind,
  type InterestType,
} from '@finance-tracker/shared';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsCalendarDate } from '../../common/calendar-date';
import { IfSent } from '../../common/if-sent';
import { IsObjectIdField } from '../../common/object-id-field';

const INTEREST_TYPES = ['none', 'simple', 'compound'];

export class CreateDebtDto {
  @IsIn(DEBT_KINDS)
  kind: DebtKind;

  @IsString()
  @MaxLength(100)
  @Matches(/\S/, { message: 'name must not be blank' })
  name: string;

  @IfSent()
  @IsString()
  @MaxLength(60)
  lender?: string;

  @IfSent()
  @IsObjectIdField()
  accountId?: string;

  /** The card's when there is one; otherwise the default currency. */
  @IfSent()
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code' })
  currency?: string;

  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  principalMinor: number;

  @IfSent()
  @IsNumber()
  @Min(0)
  @Max(MAX_INTEREST_RATE)
  interestRate?: number;

  @IfSent()
  @IsIn(INTEREST_TYPES)
  interestType?: InterestType;

  @IsInt()
  @Min(1)
  @Max(MAX_INSTALLMENTS)
  numInstallments: number;

  /** The first installment is due one month later. */
  @IsCalendarDate()
  startDate: string;

  /** The first ones, paid before the app: no expense is created for them. */
  @IfSent()
  @IsInt()
  @Min(0)
  @Max(MAX_INSTALLMENTS)
  paidInstallments?: number;
}

/** Amounts, dates and currency are fixed: delete and create again. */
export class UpdateDebtDto {
  @IfSent()
  @IsString()
  @MaxLength(100)
  @Matches(/\S/, { message: 'name must not be blank' })
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  lender?: string | null;

  @IfSent()
  @IsNumber()
  @Min(0)
  @Max(MAX_INTEREST_RATE)
  interestRate?: number;

  @IfSent()
  @IsIn(INTEREST_TYPES)
  interestType?: InterestType;
}

export class PayDebtDto {
  /** Which installment; the first unpaid one when not sent. */
  @IfSent()
  @IsInt()
  @Min(1)
  @Max(MAX_INSTALLMENTS)
  installment?: number;

  /** Only marks it paid: nothing leaves any account. */
  @IfSent()
  @IsBoolean()
  paidExternally?: boolean;

  /** The account that pays; the debt's card when not sent. */
  @IfSent()
  @IsObjectIdField()
  accountId?: string;

  /**
   * What leaves the account; the installment's total when not sent. Required
   * when the account has another currency.
   */
  @IfSent()
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  amountMinor?: number;

  @IfSent()
  @IsCalendarDate()
  date?: string;

  @IfSent()
  @IsObjectIdField()
  categoryId?: string;
}

export class UnpayDebtDto {
  @IsInt()
  @Min(1)
  @Max(MAX_INSTALLMENTS)
  installment: number;
}
