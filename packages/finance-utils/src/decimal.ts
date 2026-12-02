/**
 * Transitional helpers for amounts still stored as decimals. Delete them with
 * PR-1.2 of docs/PLAN.md, when consumers hold minor units themselves.
 *
 * Nothing here throws: stored amounts have no upper bound, and one huge value
 * must not break a dashboard or a job that walks every user.
 */
import { convertCurrency, type ConvertedSum, type ExchangeRates } from './currency';
import { currencyExponent, fromMinor, roundMinor, toMinor } from './money';

/** Whether a decimal amount can be held exactly as integer minor units. */
export function fitsMinor(amount: number, currency: string): boolean {
  return Number.isSafeInteger(roundMinor(amount * 10 ** currencyExponent(currency)));
}

/**
 * convertCurrency for decimal amounts. Returns `null` when a rate is missing or
 * the conversion is out of range. Without conversion, the amount is only rounded.
 */
export function convertDecimal(
  amount: number,
  from: string,
  to: string,
  rates: ExchangeRates,
): number | null {
  if (!fitsMinor(amount, from)) return from === to ? amount : null;
  const converted = convertCurrency(toMinor(amount, from), from, to, rates);
  return converted === null || !Number.isSafeInteger(converted)
    ? null
    : fromMinor(converted, to);
}

/** sumConvertedAmounts for decimal amounts: adds integers, returns a decimal. */
export function sumConvertedDecimals(
  items: Array<{ amount: number; currency: string }>,
  targetCurrency: string,
  rates: ExchangeRates,
): ConvertedSum {
  const scale = 10 ** currencyExponent(targetCurrency);
  let totalMinor = 0;
  let unconvertedCount = 0;

  for (const item of items) {
    const converted = convertDecimal(item.amount, item.currency, targetCurrency, rates);
    if (converted === null) unconvertedCount += 1;
    else totalMinor += roundMinor(converted * scale);
  }

  return { total: totalMinor / scale, unconvertedCount };
}
