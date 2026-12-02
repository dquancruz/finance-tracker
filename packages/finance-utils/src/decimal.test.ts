import { convertDecimal, fitsMinor, sumConvertedDecimals } from './decimal';

const RATES = { USD: 1, GTQ: 7.63, JPY: 149, KWD: 0.307 };

describe('convertDecimal', () => {
  it('converts between currencies with different decimals', () => {
    expect(convertDecimal(1490, 'JPY', 'KWD', RATES)).toBe(3.07);
    expect(convertDecimal(3.07, 'KWD', 'JPY', RATES)).toBe(1490);
    expect(convertDecimal(1.23, 'USD', 'GTQ', RATES)).toBe(9.38);
  });

  it('rounds to the currency decimals when no conversion is needed', () => {
    expect(convertDecimal(1.005, 'GTQ', 'GTQ', RATES)).toBe(1.01);
    expect(convertDecimal(1.2345, 'KWD', 'KWD', RATES)).toBe(1.235);
  });

  it('returns null, not zero, when a rate is missing', () => {
    expect(convertDecimal(10, 'XYZ', 'GTQ', RATES)).toBeNull();
  });

  it('never throws on amounts too large for minor units', () => {
    expect(fitsMinor(1e14, 'USD')).toBe(false);
    expect(convertDecimal(1e14, 'USD', 'USD', RATES)).toBe(1e14);
    expect(convertDecimal(1e14, 'USD', 'GTQ', RATES)).toBeNull();
    // fits as USD, overflows once converted
    expect(convertDecimal(5e13, 'USD', 'JPY', { USD: 1, JPY: 1e6 })).toBeNull();
  });
});

describe('sumConvertedDecimals', () => {
  it('adds without floating point drift and counts what it skips', () => {
    const items = [
      { amount: 0.1, currency: 'USD' },
      { amount: 0.2, currency: 'USD' },
      { amount: 5, currency: 'XYZ' },
      { amount: 1e14, currency: 'GTQ' },
    ];
    expect(sumConvertedDecimals(items, 'USD', RATES)).toEqual({
      total: 0.3,
      unconvertedCount: 2,
    });
  });

  it('uses the decimals of the target currency', () => {
    const items = [
      { amount: 1490, currency: 'JPY' },
      { amount: 3.334, currency: 'KWD' },
    ];
    expect(sumConvertedDecimals(items, 'KWD', RATES)).toEqual({
      total: 6.404,
      unconvertedCount: 0,
    });
  });
});
