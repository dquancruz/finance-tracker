import { describe, expect, it } from 'vitest';
import { DEFAULT_CURRENCY, getCurrencyOption, SUPPORTED_CURRENCIES } from './currencies';

describe('currencies', () => {
  it('includes Guatemalan quetzales', () => {
    expect(getCurrencyOption('GTQ')).toEqual({
      code: 'GTQ',
      label: 'Guatemalan Quetzal',
      symbol: 'Q',
    });
  });

  it('matches currency codes case-insensitively', () => {
    expect(getCurrencyOption('gtq')?.code).toBe('GTQ');
  });

  it('falls back to undefined for unknown codes', () => {
    expect(getCurrencyOption('XYZ')).toBeUndefined();
  });

  it('defaults to GTQ, which is a supported currency', () => {
    expect(DEFAULT_CURRENCY).toBe('GTQ');
    expect(SUPPORTED_CURRENCIES.map((c) => c.code)).toContain(DEFAULT_CURRENCY);
  });
});
