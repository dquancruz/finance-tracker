import { MAX_AMOUNT_MINOR } from '@finance-tracker/finance-utils';
import { ACCOUNT_TYPES, type AccountType } from '@finance-tracker/shared';
import {
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

/** Optional but not nullable (`@IsOptional` would also let `null` through). */
const IfSent = () => ValidateIf((_, value) => value !== undefined);

export class CreateAccountDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  @Matches(/\S/, { message: 'name must not be blank' })
  name: string;

  @IsIn(ACCOUNT_TYPES)
  type: AccountType;

  @IfSent()
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code' })
  currency?: string;

  @IfSent()
  @IsInt()
  @Min(-MAX_AMOUNT_MINOR)
  @Max(MAX_AMOUNT_MINOR)
  openingBalanceMinor?: number;

  @IfSent()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  creditLimitMinor?: number;

  @IfSent()
  @IsString()
  @MaxLength(60)
  institution?: string;

  @IfSent()
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'color must be a hex color, e.g. #3B82F6',
  })
  color?: string;

  @IfSent()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  icon?: string;
}
