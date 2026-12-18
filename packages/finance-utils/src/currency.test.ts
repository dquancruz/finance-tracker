import { convertCurrency, sumConvertedAmounts } from './currency';

const RATES = {
  USD: 1,
  GTQ: 7.63,
  EUR: 0.86,
};

describe('convertCurrency', () => {
  it('returns the same amount when currencies match', () => {
    expect(convertCurrency(100, 'USD', 'USD', RATES)).toBe(100);
  });

  it('converts USD to GTQ', () => {
    expect(convertCurrency(100, 'USD', 'GTQ', RATES)).toBe(763);
  });

  it('converts GTQ to USD', () => {
    expect(convertCurrency(763, 'GTQ', 'USD', RATES)).toBe(100);
  });

  it('converts between two non-USD currencies via USD', () => {
    const eur = convertCurrency(100, 'USD', 'EUR', RATES);
    const backToUsd = convertCurrency(eur!, 'EUR', 'USD', RATES);
    expect(backToUsd).toBe(100);
  });

  it('returns null when a rate is missing', () => {
    expect(convertCurrency(50, 'XYZ', 'GTQ', RATES)).toBeNull();
  });
});

describe('sumConvertedAmounts', () => {
  it('converts each item before summing', () => {
    const result = sumConvertedAmounts(
      [
        { amount: 100, currency: 'USD' },
        { amount: 763, currency: 'GTQ' },
      ],
      'GTQ',
      RATES,
    );
    expect(result).toEqual({ total: 1526, unconvertedCount: 0 });
  });

  it('skips items that cannot be converted', () => {
    const result = sumConvertedAmounts(
      [
        { amount: 100, currency: 'USD' },
        { amount: 50, currency: 'XYZ' },
      ],
      'GTQ',
      RATES,
    );
    expect(result).toEqual({ total: 763, unconvertedCount: 1 });
  });
});

describe('minor units', () => {
  const rates = { USD: 1, GTQ: 7.63, JPY: 149, KWD: 0.307 };

  it('rounds once to whole centavos', () => {
    // 1.23 USD = 9.3849 GTQ
    expect(convertCurrency(123, 'USD', 'GTQ', rates)).toBe(938);
  });

  it('accounts for JPY having no decimals', () => {
    expect(convertCurrency(1000, 'USD', 'JPY', rates)).toBe(1490); // 10.00 USD
    expect(convertCurrency(1490, 'JPY', 'USD', rates)).toBe(1000);
    expect(convertCurrency(100, 'JPY', 'GTQ', rates)).toBe(512); // 5.1208...
  });

  it('accounts for KWD having three decimals', () => {
    expect(convertCurrency(10000, 'USD', 'KWD', rates)).toBe(30700); // 100.00 USD
    expect(convertCurrency(30700, 'KWD', 'USD', rates)).toBe(10000);
    expect(convertCurrency(1, 'KWD', 'JPY', rates)).toBe(0);
  });

  it('sums the rounded integers, not the unrounded conversions', () => {
    // Each 0.01 USD is 7.63 centavos, rounded to 8
    const items = Array.from({ length: 3 }, () => ({ amount: 1, currency: 'USD' }));
    expect(sumConvertedAmounts(items, 'GTQ', rates).total).toBe(24);
  });
});

it('rounds a fractional input even without conversion', () => {
  expect(convertCurrency(100.6, 'USD', 'USD', {})).toBe(101);
});

it.each([
  ['a missing amount', undefined as unknown as number, 'USD'],
  ['not a number', Number.NaN, 'GTQ'],
  ['an amount that is not exact', Number.MAX_SAFE_INTEGER * 2, 'USD'],
  ['an overflowing conversion', Number.MAX_SAFE_INTEGER, 'GTQ'],
])('returns null, never zero, for %s', (_label, amount, to) => {
  expect(convertCurrency(amount, 'USD', to, { USD: 1, GTQ: 7.63 })).toBeNull();
});
