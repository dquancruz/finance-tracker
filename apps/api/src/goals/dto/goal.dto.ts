import { MAX_AMOUNT_MINOR } from '@finance-tracker/finance-utils';
import {
  SETTABLE_GOAL_STATUSES,
  type SettableGoalStatus,
} from '@finance-tracker/shared';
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
} from 'class-validator';
import { IsCalendarDate } from '../../common/calendar-date';
import { IfSent } from '../../common/if-sent';

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const HEX_COLOR_MESSAGE = 'color must be a hex color, e.g. #3B82F6';

export class CreateGoalDto {
  @IsString()
  @MaxLength(100)
  @Matches(/\S/, { message: 'name must not be blank' })
  name: string;

  @IfSent()
  @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code' })
  currency?: string;

  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  targetMinor: number;

  @IfSent()
  @IsCalendarDate()
  targetDate?: string;

  @IfSent()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  currentMinor?: number;

  @IfSent()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  monthlyContributionMinor?: number;

  @IfSent()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  icon?: string;

  @IfSent()
  @Matches(HEX_COLOR, { message: HEX_COLOR_MESSAGE })
  color?: string;

  @IfSent()
  @IsIn(SETTABLE_GOAL_STATUSES)
  status?: SettableGoalStatus;
}

/**
 * `currency` is fixed: the amounts are integers of it. Fields marked
 * `@IsOptional` are cleared by sending `null`.
 */
export class UpdateGoalDto {
  @IfSent()
  @IsString()
  @MaxLength(100)
  @Matches(/\S/, { message: 'name must not be blank' })
  name?: string;

  @IfSent()
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_MINOR)
  targetMinor?: number;

  @IsOptional()
  @IsCalendarDate()
  targetDate?: string | null;

  @IfSent()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  currentMinor?: number;

  @IfSent()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_MINOR)
  monthlyContributionMinor?: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  icon?: string | null;

  @IsOptional()
  @Matches(HEX_COLOR, { message: HEX_COLOR_MESSAGE })
  color?: string | null;

  @IfSent()
  @IsIn(SETTABLE_GOAL_STATUSES)
  status?: SettableGoalStatus;
}
