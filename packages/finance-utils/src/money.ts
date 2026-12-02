/**
 * `amountMinor` is an integer in the currency's smallest ISO 4217 unit:
 * cents for GTQ and USD, whole yen for JPY, fils (thousandths) for KWD.
 */
export type Money = { amountMinor: number; currency: string };

/** Currency of new users and documents. */
export const DEFAULT_CURRENCY = 'GTQ';

/** Largest amount accepted from a client: 10^12 minor units. */
export const MAX_AMOUNT_MINOR = 1_000_000_000_000;
export const MAX_INSTALLMENTS = 600;
/** Annual rate as a fraction: 10 means 1000 %. */
export const MAX_INTEREST_RATE = 10;

/** ISO 4217 currencies whose minor unit exponent is not 2. */
const NON_DEFAULT_EXPONENTS: Readonly<Record<string, number>> = {
  BIF: 0, CLP: 0, DJF: 0, GNF: 0, ISK: 0, JPY: 0, KMF: 0, KRW: 0, PYG: 0,
  RWF: 0, UGX: 0, UYI: 0, VND: 0, VUV: 0, XAF: 0, XOF: 0, XPF: 0,
  BHD: 3, IQD: 3, JOD: 3, KWD: 3, LYD: 3, OMR: 3, TND: 3,
  CLF: 4, UYW: 4,
};

/** Decimal places of `currency`; codes not listed above use 2. */
export function currencyExponent(currency: string): number {
  return NON_DEFAULT_EXPONENTS[currency.toUpperCase()] ?? 2;
}

/** Rounds a fractional number of minor units, half away from zero. */
export function roundMinor(value: number): number {
  // Keep NaN and Infinity as they are, for assertMinor to reject
  if (!Number.isFinite(value)) return value;
  const abs = Math.abs(value);
  // toPrecision drops binary noise, so that 1.005 * 100 rounds as 100.5
  const rounded = Number.isInteger(abs) ? abs : Math.round(Number(abs.toPrecision(15)));
  // `|| 0` turns -0 into 0
  return Math.sign(value) * rounded || 0;
}

export function assertMinor(value: number): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Not an integer amount of minor units: ${value}`);
  }
}

/** Converts a decimal amount (12.34) to minor units (1234). */
export function toMinor(amount: number, currency: string): number {
  const minor = roundMinor(amount * 10 ** currencyExponent(currency));
  assertMinor(minor);
  return minor;
}

/** Converts minor units (1234) to a decimal amount (12.34). */
export function fromMinor(amountMinor: number, currency: string): number {
  assertMinor(amountMinor);
  return amountMinor / 10 ** currencyExponent(currency);
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(`Cannot add ${b.currency} to ${a.currency}`);
  }
  const amountMinor = a.amountMinor + b.amountMinor;
  assertMinor(a.amountMinor);
  assertMinor(b.amountMinor);
  assertMinor(amountMinor);
  return { amountMinor, currency: a.currency };
}

export function formatMoney(money: Money, locale = 'es-GT'): string {
  // Fixed to ISO 4217: Intl's own defaults differ for some currencies
  const digits = currencyExponent(money.currency);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: money.currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(fromMinor(money.amountMinor, money.currency));
}

/**
 * Splits a total into `parts` integer amounts that add up to it exactly.
 * All parts are equal except the last one, which takes the remainder.
 */
export function splitIntoInstallments(totalMinor: number, parts: number): number[] {
  assertMinor(totalMinor);
  if (!Number.isInteger(parts) || parts < 1) {
    throw new RangeError(`Number of installments must be a positive integer: ${parts}`);
  }
  const base = Math.trunc(totalMinor / parts);
  const amounts = new Array<number>(parts).fill(base);
  amounts[parts - 1] = totalMinor - base * (parts - 1);
  return amounts;
}
