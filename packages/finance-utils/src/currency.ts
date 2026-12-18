import { currencyExponent, roundMinor } from './money';

/** USD-relative rates: 1 USD = rates[code] units of `code`. */
export type ExchangeRates = Record<string, number>;

export interface ConvertedSum {
  total: number;
  unconvertedCount: number;
}

/**
 * Converts an amount in minor units of `from` into minor units of `to`, using
 * USD-relative exchange rates (open.er-api.com: 1 USD = rates[GTQ] quetzales).
 * Rates are decimals; the result is rounded to an integer once, at the end.
 * Returns `null` when the amount cannot be converted (missing rate, or not an
 * exact integer): callers must surface that, never count it as zero.
 */
export function convertCurrency(
  amountMinor: number,
  from: string,
  to: string,
  rates: ExchangeRates,
): number | null {
  if (from === to) return exact(roundMinor(amountMinor));

  const fromRate = from === 'USD' ? 1 : rates[from];
  const toRate = to === 'USD' ? 1 : rates[to];

  if (!fromRate || !toRate) {
    return null;
  }

  // The two currencies may not have the same number of decimals
  const scale = 10 ** (currencyExponent(to) - currencyExponent(from));
  return exact(roundMinor((amountMinor / fromRate) * toRate * scale));
}

function exact(value: number): number | null {
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Sums amounts in minor units after converting each to the target currency.
 * `amount` and `total` are minor units.
 */
export function sumConvertedAmounts(
  items: Array<{ amount: number; currency: string }>,
  targetCurrency: string,
  rates: ExchangeRates,
): ConvertedSum {
  let unconvertedCount = 0;

  const total = items.reduce((sum, item) => {
    const converted = convertCurrency(
      item.amount,
      item.currency,
      targetCurrency,
      rates,
    );
    if (converted === null) {
      unconvertedCount += 1;
      return sum;
    }
    return sum + converted;
  }, 0);

  return { total, unconvertedCount };
}
