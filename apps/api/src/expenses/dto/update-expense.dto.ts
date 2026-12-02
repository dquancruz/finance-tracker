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
  ValidateIf,
} from 'class-validator';
import {
  MAX_AMOUNT_MINOR,
  MAX_INTEREST_RATE,
} from '@finance-tracker/finance-utils';
import type { InterestType, RecurringFrequency } from '@finance-tracker/shared';

// The `type` discriminator is immutable once an expense is created — updates
// only touch fields belonging to the expense's existing type.

export class UpdateCommonExpenseDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  categoryId?: string;

  // Not @IsOptional: an explicit null must be rejected
  @ValidateIf((_, value) => value !== undefined)
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code' })
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateSimpleExpenseDto extends UpdateCommonExpenseDto {
  @IsOptional()
  @IsInt()
  @IsPositive()
  @Max(MAX_AMOUNT_MINOR)
  amountMinor?: number;

  @IsOptional()
  @IsDateString()
  date?: string;
}

export class UpdateRecurringExpenseDto extends UpdateCommonExpenseDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description?: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  @Max(MAX_AMOUNT_MINOR)
  amountMinor?: number;

  @IsOptional()
  @IsIn(['daily', 'weekly', 'monthly', 'yearly'])
  frequency?: RecurringFrequency;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  isActive?: boolean;
}

export class UpdateInstallmentExpenseDto extends UpdateCommonExpenseDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(MAX_INTEREST_RATE)
  interestRate?: number;

  @IsOptional()
  @IsIn(['none', 'simple', 'compound'])
  interestType?: InterestType;
}

export type UpdateExpenseDto =
  | UpdateSimpleExpenseDto
  | UpdateRecurringExpenseDto
  | UpdateInstallmentExpenseDto;
