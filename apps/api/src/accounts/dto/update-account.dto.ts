import { MAX_AMOUNT_MINOR } from '@finance-tracker/finance-utils';
import { ACCOUNT_TYPES, type AccountType } from '@finance-tracker/shared';
import {
  IsBoolean,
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

const IfSent = () => ValidateIf((_, value) => value !== undefined);

/**
 * `currency` is not here on purpose: an account's amounts are integers of its
 * currency, so changing it would silently change what they are worth. Fields
 * marked `@IsOptional` are cleared by sending `null`.
 */
export class UpdateAccountDto {
  @IfSent()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  @Matches(/\S/, { message: 'name must not be blank' })
  name?: string;

  @IfSent()
  @IsIn(ACCOUNT_TYPES)
  type?: AccountType;

  @IfSent()
  @IsInt()
  @Min(-MAX_AMOUNT_MINOR)
  @Max(MAX_AMOUNT_MINOR)
  openingBalanceMinor?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  creditLimitMinor?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  institution?: string | null;

  @IsOptional()
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'color must be a hex color, e.g. #3B82F6',
  })
  color?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  icon?: string | null;

  @IfSent()
  @IsBoolean()
  archived?: boolean;
}
