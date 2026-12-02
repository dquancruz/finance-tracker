import {
  addMoney,
  currencyExponent,
  formatMoney,
  fromMinor,
  roundMinor,
  splitIntoInstallments,
  toMinor,
} from './money';

describe('currencyExponent', () => {
  it.each([
    ['GTQ', 2],
    ['USD', 2],
    ['JPY', 0],
    ['KWD', 3],
    ['CLF', 4],
    ['kwd', 3],
    ['XYZ', 2],
  ])('%s has %i decimals', (code, exponent) => {
    expect(currencyExponent(code)).toBe(exponent);
  });
});

describe('toMinor / fromMinor', () => {
  it('converts GTQ to centavos', () => {
    expect(toMinor(12.34, 'GTQ')).toBe(1234);
    expect(fromMinor(1234, 'GTQ')).toBe(12.34);
  });

  it('keeps JPY in whole units', () => {
    expect(toMinor(1500, 'JPY')).toBe(1500);
    expect(toMinor(1500.5, 'JPY')).toBe(1501);
    expect(fromMinor(1500, 'JPY')).toBe(1500);
  });

  it('converts KWD to thousandths', () => {
    expect(toMinor(1.234, 'KWD')).toBe(1234);
    expect(toMinor(1.2345, 'KWD')).toBe(1235);
    expect(fromMinor(1234, 'KWD')).toBe(1.234);
  });

  it('is not fooled by binary floating point', () => {
    expect(toMinor(1.005, 'GTQ')).toBe(101);
    expect(toMinor(0.1 + 0.2, 'GTQ')).toBe(30);
    expect(toMinor(19.99, 'GTQ')).toBe(1999);
  });

  it('rounds halves away from zero and never returns -0', () => {
    expect(toMinor(-1.005, 'GTQ')).toBe(-101);
    expect(Object.is(roundMinor(-0.4), 0)).toBe(true);
  });

  it('rejects values that are not amounts', () => {
    expect(() => toMinor(Number.NaN, 'GTQ')).toThrow(RangeError);
    expect(() => toMinor(Number.POSITIVE_INFINITY, 'GTQ')).toThrow(RangeError);
    expect(() => fromMinor(1.5, 'GTQ')).toThrow(RangeError);
  });
});

describe('addMoney', () => {
  it('adds without floating point error', () => {
    expect(addMoney({ amountMinor: 10, currency: 'GTQ' }, { amountMinor: 20, currency: 'GTQ' }))
      .toEqual({ amountMinor: 30, currency: 'GTQ' });
  });

  it('refuses to mix currencies', () => {
    expect(() =>
      addMoney({ amountMinor: 1, currency: 'GTQ' }, { amountMinor: 1, currency: 'USD' }),
    ).toThrow('Cannot add USD to GTQ');
  });

  it('refuses fractional operands', () => {
    expect(() =>
      addMoney({ amountMinor: 0.5, currency: 'GTQ' }, { amountMinor: 0.5, currency: 'GTQ' }),
    ).toThrow(RangeError);
  });
});

describe('formatMoney', () => {
  // Intl separates symbol and number with non-breaking spaces in some locales
  const plain = (s: string) => s.replace(/\s/g, ' ');

  it('formats quetzales with es-GT by default', () => {
    expect(plain(formatMoney({ amountMinor: 123456, currency: 'GTQ' }))).toBe('Q 1,234.56');
  });

  it('uses the ISO 4217 decimals of each currency', () => {
    expect(formatMoney({ amountMinor: 1500, currency: 'JPY' }, 'en-US')).toBe('¥1,500');
    expect(plain(formatMoney({ amountMinor: 1234, currency: 'KWD' }, 'en-US'))).toBe('KWD 1.234');
  });
});

describe('splitIntoInstallments', () => {
  it.each([
    [10000, 3, [3333, 3333, 3334]], // GTQ 100.00
    [1000, 3, [333, 333, 334]], // JPY 1000
    [10000, 7, [1428, 1428, 1428, 1428, 1428, 1428, 1432]], // KWD 10.000
    [1200, 4, [300, 300, 300, 300]],
    [2, 3, [0, 0, 2]],
    [-100, 3, [-33, -33, -34]],
  ])('splits %i in %i parts with the remainder last', (total, parts, expected) => {
    expect(splitIntoInstallments(total, parts)).toEqual(expected);
  });

  it.each([0, -1, 2.5])('rejects %p parts', (parts) => {
    expect(() => splitIntoInstallments(100, parts)).toThrow(RangeError);
  });
});

describe('limits and ISO overrides', () => {
  it('refuses a sum that is no longer exact', () => {
    const max = { amountMinor: Number.MAX_SAFE_INTEGER, currency: 'GTQ' };
    expect(() => addMoney(max, { amountMinor: 1, currency: 'GTQ' })).toThrow(RangeError);
  });

  it('keeps ISO decimals where Intl would show none', () => {
    const text = formatMoney({ amountMinor: 1234, currency: 'IQD' }, 'en-US');
    expect(text.replace(/\s/g, ' ')).toBe('IQD 1.234');
  });

  it.each([
    [0, 'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF'],
    [3, 'BHD IQD JOD KWD LYD OMR TND'],
    [4, 'CLF UYW'],
  ])('lists every currency with %i decimals', (exponent, codes) => {
    for (const code of codes.split(' ')) {
      expect([code, currencyExponent(code)]).toEqual([code, exponent]);
    }
  });
});
