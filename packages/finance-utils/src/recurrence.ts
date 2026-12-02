import type { RecurringFrequency } from '@finance-tracker/shared';

/**
 * Calendar dates ("2026-12-01") are stored as UTC midnight, so they are read and
 * moved with the UTC methods: the local ones give the previous day on a machine
 * behind UTC.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Today's date on the clock of this machine (set `TZ` to choose whose), in the
 * same UTC-midnight form as stored dates so they can be compared.
 */
export function calendarToday(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/**
 * Last instant of the day `daysAhead` from today. Due dates are compared with
 * this and not with midnight, so that one stored with a time of day still counts
 * on its own day.
 */
export function calendarDayEnd(daysAhead = 0): Date {
  return new Date(calendarToday().getTime() + (daysAhead + 1) * DAY_MS - 1);
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const originalDay = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  // Handle month-end overflow: Jan 31 + 1 month → Feb 28, not Mar 3
  if (d.getUTCDate() !== originalDay) {
    d.setUTCDate(0); // last day of the previous month
  }
  return d;
}

export function computeNextDueDate(current: Date, frequency: RecurringFrequency): Date {
  const d = new Date(current);
  switch (frequency) {
    case 'daily':
      d.setUTCDate(d.getUTCDate() + 1);
      return d;
    case 'weekly':
      d.setUTCDate(d.getUTCDate() + 7);
      return d;
    case 'monthly':
      return addMonths(d, 1);
    case 'yearly':
      return addMonths(d, 12);
    default: {
      const _exhaustive: never = frequency;
      throw new Error(`Unhandled frequency: ${_exhaustive}`);
    }
  }
}

export function isDueSoon(nextDueDate: Date, withinDays = 3): boolean {
  const days = daysUntilDue(nextDueDate);
  return days >= 0 && days <= withinDays;
}

/** Whole calendar days from today: 0 is today, negative is overdue. */
export function daysUntilDue(nextDueDate: Date): number {
  return Math.floor(nextDueDate.getTime() / DAY_MS) - calendarToday().getTime() / DAY_MS;
}
