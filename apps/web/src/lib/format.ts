import { DEFAULT_CURRENCY, formatMoney, fromMinor } from '@finance-tracker/finance-utils';

/**
 * Formats an amount in minor units, with the decimals of its currency.
 * Anything that is not an exact amount shows as a dash, never as zero.
 */
export function formatCurrency(amountMinor: number, currency = DEFAULT_CURRENCY): string {
  if (!Number.isSafeInteger(amountMinor)) return '—';
  const code = currency.toUpperCase();
  try {
    // es-GT writes quetzales as "Q"
    return formatMoney({ amountMinor, currency: code }, code === 'GTQ' ? 'es-GT' : 'en-US');
  } catch {
    return `${fromMinor(amountMinor, code)} ${code}`;
  }
}

/** Formats an ISO date string/Date as a short, readable date (e.g. "Jan 15, 2026"). */
export function formatDate(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

/** Converts a Date (or date-only string) to a `YYYY-MM-DD` value for <input type="date">. */
export function toDateInputValue(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toISOString().slice(0, 10);
}

/**
 * The day of a moment in time (when something was paid), on the person's clock.
 * `formatDate` is for calendar dates and would show the UTC day.
 */
export function formatInstantDate(instant: string | Date): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(instant));
}

/**
 * Today for a date input, on the person's own clock. `toDateInputValue` reads
 * the UTC date, which is right for stored dates but is already tomorrow in the
 * evening behind UTC.
 */
export function todayInputValue(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
