import { describe, expect, it } from 'vitest';
import { parsePercent, toPercentInput } from './interest-input';

describe('parsePercent', () => {
  it.each([
    ['18', 0.18],
    ['5', 0.05],
    ['0.5', 0.005],
    ['7', 0.07],
    ['12.75', 0.1275],
    ['0', 0],
    ['1000', 10],
  ])('reads %s%% as %d', (text, rate) => {
    expect(parsePercent(text)).toEqual({ rate });
  });

  it('leaves an empty input without a rate', () => {
    expect(parsePercent('  ')).toEqual({ rate: undefined });
  });

  it.each([
    ['1000.01', 'cannot exceed 1000%'],
    ['-1', 'valid interest rate'],
    ['abc', 'valid interest rate'],
  ])('rejects %s', (text, message) => {
    expect(parsePercent(text)).toEqual({
      error: expect.stringContaining(message),
    });
  });

  it('returns the stored fraction when the input was not touched', () => {
    const stored = 0.123456789012;

    expect(parsePercent(toPercentInput(stored), stored)).toEqual({
      rate: stored,
    });
    expect(parsePercent('13', stored)).toEqual({ rate: 0.13 });
  });
});

describe('toPercentInput', () => {
  it.each([
    [0.18, '18'],
    [0.07, '7'],
    [0.1275, '12.75'],
    [0, '0'],
  ])('shows %d as %s', (rate, text) => {
    expect(toPercentInput(rate)).toBe(text);
  });

  it('is empty without a rate', () => {
    expect(toPercentInput(undefined)).toBe('');
  });
});
