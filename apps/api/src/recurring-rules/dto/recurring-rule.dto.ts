import type { RecurringFrequency } from '@finance-tracker/shared';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { IsCalendarDate } from '../../common/calendar-date';
import { IfSent } from '../../common/if-sent';
import { TransactionFieldsDto } from '../../transactions/dto/create-transaction.dto';

const FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'];

export class CreateRecurringRuleDto {
  @IsString()
  @MaxLength(100)
  @Matches(/\S/, { message: 'description must not be blank' })
  description: string;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => TransactionFieldsDto)
  template: TransactionFieldsDto;

  @IsIn(FREQUENCIES)
  frequency: RecurringFrequency;

  /** In the past, every due date since then is created. */
  @IsCalendarDate()
  startDate: string;

  @IfSent()
  @IsCalendarDate()
  endDate?: string;
}

/** `template` replaces the whole template; `endDate` is cleared with `null`. */
export class UpdateRecurringRuleDto {
  @IfSent()
  @IsString()
  @MaxLength(100)
  @Matches(/\S/, { message: 'description must not be blank' })
  description?: string;

  @IfSent()
  @IsObject()
  @ValidateNested()
  @Type(() => TransactionFieldsDto)
  template?: TransactionFieldsDto;

  @IfSent()
  @IsIn(FREQUENCIES)
  frequency?: RecurringFrequency;

  @IsOptional()
  @IsCalendarDate()
  endDate?: string | null;

  @IfSent()
  @IsBoolean()
  isActive?: boolean;
}
