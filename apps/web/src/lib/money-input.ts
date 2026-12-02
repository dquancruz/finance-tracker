import {
  currencyExponent,
  fromMinor,
  MAX_AMOUNT_MINOR,
  roundMinor,
} from '@finance-tracker/finance-utils';

export type ParsedAmount = { amountMinor: number } | { error: string };

/** Reads what the user typed as minor units of `currency`, without rounding it away. */
export function parseAmount(text: string, currency: string): ParsedAmount {
  const value = Number(text);
  if (!text.trim() || !Number.isFinite(value) || value < 0) {
    return { error: 'Enter a valid amount.' };
  }
  const decimals = currencyExponent(currency);
  const amountMinor = roundMinor(value * 10 ** decimals);
  if (amountMinor > MAX_AMOUNT_MINOR) return { error: 'The amount is too large.' };
  if (fromMinor(amountMinor, currency) !== value) {
    return {
      error:
        decimals === 0
          ? `${currency} amounts have no decimals.`
          : `${currency} amounts have at most ${decimals} decimals.`,
    };
  }
  return { amountMinor };
}

/** The value of an amount input for a stored amount. */
export function toAmountInput(amountMinor: number | undefined, currency: string): string {
  if (amountMinor === undefined || !Number.isSafeInteger(amountMinor)) return '';
  return fromMinor(amountMinor, currency).toFixed(currencyExponent(currency));
}

/** The `step` attribute of an amount input. */
export function amountStep(currency: string): string {
  const decimals = currencyExponent(currency);
  return (1 / 10 ** decimals).toFixed(decimals);
}
