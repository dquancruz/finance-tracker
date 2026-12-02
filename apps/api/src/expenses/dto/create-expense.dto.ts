import {
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  MAX_AMOUNT_MINOR,
  MAX_INSTALLMENTS,
  MAX_INTEREST_RATE,
} from '@finance-tracker/finance-utils';
import type {
  ExpenseType,
  InterestType,
  RecurringFrequency,
} from '@finance-tracker/shared';

export class BaseCreateExpenseDto {
  @IsIn(['simple', 'recurring', 'installment'])
  type: ExpenseType;

  @IsString()
  @MinLength(1)
  categoryId: string;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code' })
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class CreateSimpleExpenseDto extends BaseCreateExpenseDto {
  declare type: 'simple';

  @IsInt()
  @IsPositive()
  @Max(MAX_AMOUNT_MINOR)
  amountMinor: number;

  @IsDateString()
  date: string;
}

export class CreateRecurringExpenseDto extends BaseCreateExpenseDto {
  declare type: 'recurring';

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description: string;

  @IsInt()
  @IsPositive()
  @Max(MAX_AMOUNT_MINOR)
  amountMinor: number;

  @IsIn(['daily', 'weekly', 'monthly', 'yearly'])
  frequency: RecurringFrequency;

  @IsDateString()
  startDate: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class CreateInstallmentExpenseDto extends BaseCreateExpenseDto {
  declare type: 'installment';

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description: string;

  @IsInt()
  @IsPositive()
  @Max(MAX_AMOUNT_MINOR)
  totalAmountMinor: number;

  @IsInt()
  @Min(1)
  @Max(MAX_INSTALLMENTS)
  numInstallments: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(MAX_INTEREST_RATE)
  interestRate?: number;

  @IsOptional()
  @IsIn(['none', 'simple', 'compound'])
  interestType?: InterestType;

  @IsDateString()
  startDate: string;
}

export type CreateExpenseDto =
  | CreateSimpleExpenseDto
  | CreateRecurringExpenseDto
  | CreateInstallmentExpenseDto;
