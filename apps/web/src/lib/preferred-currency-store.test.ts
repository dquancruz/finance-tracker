import { describe, expect, it, vi } from 'vitest';
import {
  normalizePreferredCurrency,
  readPreferredCurrencyFromStorage,
  writePreferredCurrencyToStorage,
} from './preferred-currency-store';

describe('normalizePreferredCurrency', () => {
  it('returns GTQ for a supported code', () => {
    expect(normalizePreferredCurrency('GTQ')).toBe('GTQ');
  });

  it('falls back to GTQ for unknown codes', () => {
    expect(normalizePreferredCurrency('NOTREAL')).toBe('GTQ');
  });
});

describe('preferred currency storage', () => {
  it('normalizes lowercase supported codes on read', () => {
    const storage = {
      getItem: vi.fn().mockReturnValue('gtq'),
    };
    expect(readPreferredCurrencyFromStorage(storage)).toBe('GTQ');
  });

  it('normalizes invalid stored values to GTQ on read', () => {
    const storage = {
      getItem: vi.fn().mockReturnValue('INVALID'),
    };
    expect(readPreferredCurrencyFromStorage(storage)).toBe('GTQ');
  });

  it('normalizes values on write', () => {
    const storage = {
      setItem: vi.fn(),
    };
    expect(writePreferredCurrencyToStorage(storage, 'GTQ')).toBe('GTQ');
    expect(storage.setItem).toHaveBeenCalledWith(
      'finance-tracker:preferred-currency',
      'GTQ',
    );
  });

  it('writes GTQ when an unsupported code is provided', () => {
    const storage = {
      setItem: vi.fn(),
    };
    expect(writePreferredCurrencyToStorage(storage, 'XYZ')).toBe('GTQ');
    expect(storage.setItem).toHaveBeenCalledWith(
      'finance-tracker:preferred-currency',
      'GTQ',
    );
  });
});
