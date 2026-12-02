import { describe, expect, it } from 'vitest';
import { amountStep, parseAmount, toAmountInput } from './money-input';

describe('parseAmount', () => {
  it.each([
    ['12.34', 'GTQ', 1234],
    ['1.005', 'KWD', 1005],
    ['1500', 'JPY', 1500],
    ['0', 'USD', 0],
    ['19.99', 'USD', 1999],
  ])('reads %s %s as %i minor units', (text, currency, amountMinor) => {
    expect(parseAmount(text, currency)).toEqual({ amountMinor });
  });

  it.each([
    ['1.005', 'GTQ', 'at most 2 decimals'],
    ['10.5', 'JPY', 'no decimals'],
    ['', 'GTQ', 'valid amount'],
    ['abc', 'GTQ', 'valid amount'],
    ['-1', 'GTQ', 'valid amount'],
    ['10000000000.01', 'GTQ', 'too large'],
  ])('rejects %j %s', (text, currency, message) => {
    expect(parseAmount(text, currency)).toEqual({ error: expect.stringContaining(message) });
  });
});

describe('toAmountInput / amountStep', () => {
  it('uses the decimals of each currency', () => {
    expect(toAmountInput(1250, 'GTQ')).toBe('12.50');
    expect(toAmountInput(1250, 'JPY')).toBe('1250');
    expect(toAmountInput(1250, 'KWD')).toBe('1.250');
    expect(toAmountInput(undefined, 'GTQ')).toBe('');
    expect([amountStep('GTQ'), amountStep('JPY'), amountStep('KWD')]).toEqual(['0.01', '1', '0.001']);
  });
});
