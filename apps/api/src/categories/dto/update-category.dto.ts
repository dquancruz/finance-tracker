import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { MAX_AMOUNT_MINOR } from '@finance-tracker/finance-utils';
import type { BudgetPeriod } from '@finance-tracker/shared';

// Not using @nestjs/mapped-types PartialType here since it is not a
// dependency of this app — fields are declared explicitly instead.
export class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  icon?: string;

  @IsOptional()
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'color must be a hex color, e.g. #3B82F6',
  })
  color?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  budgetLimitMinor?: number;

  @IsOptional()
  @IsIn(['monthly', 'yearly'])
  budgetPeriod?: BudgetPeriod;

  // Not @IsOptional: an explicit null must be rejected
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^[A-Z]{3}$/, {
    message: 'budgetCurrency must be a 3-letter ISO code',
  })
  budgetCurrency?: string;
}
