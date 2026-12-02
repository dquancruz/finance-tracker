import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

/** A day without a time, "2026-12-01", stored as UTC midnight. */
export const IsCalendarDate = () =>
  applyDecorators(
    Matches(/^\d{4}-\d{2}-\d{2}$/, {
      message: '$property must be a date like 2026-12-01',
    }),
    // rejects days that do not exist, like February 30
    IsISO8601({ strict: true }),
  );
