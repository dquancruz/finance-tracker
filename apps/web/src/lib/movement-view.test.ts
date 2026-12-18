import type {
  IAccountWithBalance,
  ICategory,
  IRecurringRule,
} from '@finance-tracker/shared';
import { describe, expect, it } from 'vitest';
import { formatCurrency } from './format';
import {
  monthOptions,
  monthRange,
  movementView,
  ruleStatus,
} from './movement-view';

const accounts = [
  { _id: 'q', name: 'Cash', currency: 'GTQ' },
  { _id: 'd', name: 'Dollars', currency: 'USD' },
] as IAccountWithBalance[];
const categories = [{ _id: 'food', name: 'Food' }] as ICategory[];

describe('movementView', () => {
  it('signs an expense and names its category', () => {
    expect(
      movementView(
        { type: 'expense', accountId: 'q', amountMinor: 500, categoryId: 'food' },
        accounts,
        categories,
      ),
    ).toEqual({
      title: 'Food',
      accounts: 'Cash',
      amount: `-${formatCurrency(500, 'GTQ')}`,
      tone: 'expense',
    });
  });

  it('signs an income and says when it has no category', () => {
    expect(
      movementView(
        { type: 'income', accountId: 'q', amountMinor: 500 },
        accounts,
        categories,
      ),
    ).toMatchObject({
      title: 'Uncategorized',
      amount: `+${formatCurrency(500, 'GTQ')}`,
    });
  });

  it('shows both sides of a transfer between currencies', () => {
    expect(
      movementView(
        {
          type: 'transfer',
          accountId: 'q',
          toAccountId: 'd',
          amountMinor: 780,
          toAmountMinor: 100,
        },
        accounts,
        categories,
      ),
    ).toMatchObject({
      accounts: 'Cash → Dollars',
      amount: `${formatCurrency(780, 'GTQ')} → ${formatCurrency(100, 'USD')}`,
    });
  });
});

describe('ruleStatus', () => {
  const rule = (fields: object) =>
    ({
      isActive: true,
      nextDueDate: new Date('2027-01-01'),
      ...fields,
    }) as IRecurringRule;

  it('tells active, paused and finished apart', () => {
    expect(ruleStatus(rule({}))).toBe('active');
    expect(ruleStatus(rule({ endDate: new Date('2027-01-01') }))).toBe(
      'active',
    );
    expect(ruleStatus(rule({ isActive: false }))).toBe('paused');
    expect(
      ruleStatus(rule({ isActive: false, endDate: new Date('2026-12-31') })),
    ).toBe('finished');
  });
});

describe('month filter', () => {
  it('covers the whole month', () => {
    expect(monthRange('2028-02')).toEqual({
      dateFrom: '2028-02-01',
      dateTo: '2028-02-29',
    });
    expect(monthRange('')).toEqual({});
  });

  it('starts next month and goes back three years', () => {
    const options = monthOptions('2026-12-17');
    expect(options[0].value).toBe('2027-01');
    expect(options[1]).toEqual({ value: '2026-12', label: 'December 2026' });
    expect(options.at(-1)?.value).toBe('2023-12');
  });
});
