import { describe, expect, it } from 'vitest';
import {
  formatCurrency,
  formatDate,
  formatInstantDate,
  toDateInputValue,
  todayInputValue,
} from './format';

describe('formatCurrency', () => {
  // Intl may separate symbol and number with a non-breaking space
  const plain = (text: string) => text.replace(/\s/g, ' ');

  it('uses the decimals of each currency', () => {
    expect(formatCurrency(123450, 'USD')).toBe('$1,234.50');
    expect(formatCurrency(1500, 'JPY')).toBe('¥1,500');
    expect(plain(formatCurrency(1234, 'KWD'))).toBe('KWD 1.234');
  });

  it('formats quetzales by default', () => {
    expect(plain(formatCurrency(123450))).toBe('Q 1,234.50');
  });

  it('keeps the code of a currency Intl rejects', () => {
    expect(formatCurrency(1000, 'NOTREAL')).toBe('10 NOTREAL');
  });

  it('shows a dash, not zero, for what is not an amount', () => {
    expect(formatCurrency(undefined as unknown as number, 'GTQ')).toBe('—');
  });
});

describe('formatDate', () => {
  it('formats an ISO date string in UTC', () => {
    expect(formatDate('2026-01-15')).toBe('Jan 15, 2026');
  });

  it('formats a Date instance', () => {
    expect(formatDate(new Date('2026-12-01T00:00:00.000Z'))).toBe(
      'Dec 1, 2026',
    );
  });
});

describe('toDateInputValue', () => {
  it('returns a YYYY-MM-DD string', () => {
    expect(toDateInputValue('2026-03-05T12:00:00.000Z')).toBe('2026-03-05');
  });
});

describe('todayInputValue', () => {
  it('is the date on the clock of the person, not the UTC one', () => {
    // 20:00 on Nov 30 in Guatemala, already Dec 1 in UTC
    const evening = new Date('2026-12-01T02:00:00Z');

    expect(evening.getDate()).toBe(30);
    expect(todayInputValue(evening)).toBe('2026-11-30');
  });

  it('pads month and day', () => {
    expect(todayInputValue(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('formatInstantDate', () => {
  it('shows the day on the clock of the person', () => {
    // paid at 19:30 on Dec 1 in Guatemala
    expect(formatInstantDate('2026-12-02T01:30:00.000Z')).toBe('Dec 1, 2026');
  });
});
