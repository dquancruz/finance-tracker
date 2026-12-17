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

/** Longest a period of each frequency can be, in days. */
const MAX_PERIOD_DAYS: Record<RecurringFrequency, number> = {
  daily: 1,
  weekly: 7,
  monthly: 31,
  yearly: 366,
};

/** The `n`th date (from 0) of a schedule that begins on `start`. */
function nthOccurrence(start: Date, frequency: RecurringFrequency, n: number): Date {
  if (frequency === 'monthly') return addMonths(start, n);
  if (frequency === 'yearly') return addMonths(start, 12 * n);
  const d = new Date(start);
  d.setUTCDate(d.getUTCDate() + n * (frequency === 'weekly' ? 7 : 1));
  return d;
}

/**
 * First date of the schedule on or after `from`. Counted from `start` and not
 * from the previous date, so a charge on the 31st returns to the 31st after a
 * shorter month.
 */
export function occurrenceOnOrAfter(
  start: Date,
  frequency: RecurringFrequency,
  from: Date,
): Date {
  const elapsedDays = (from.getTime() - start.getTime()) / DAY_MS;
  // never more than the real index, so counting up from here finds it
  let n = Math.max(0, Math.floor(elapsedDays / MAX_PERIOD_DAYS[frequency]));
  let date = nthOccurrence(start, frequency, n);
  while (date.getTime() < from.getTime()) {
    n += 1;
    date = nthOccurrence(start, frequency, n);
  }
  return date;
}

/** Most transactions one recurring rule creates at a time. */
export const MAX_CATCH_UP = 100;
