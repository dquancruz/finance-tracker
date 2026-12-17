import type {
  IAccountWithBalance,
  ICategory,
  IRecurringRule,
  ITransaction,
} from '@finance-tracker/shared';
import { describe, expect, it } from 'vitest';
import {
  backfill,
  backfillMessage,
  categoriesFor,
  emptyValues,
  isCrossCurrency,
  ruleValues,
  toRuleInput,
  toRuleUpdate,
  toTransactionInput,
  toTransactionUpdate,
  transactionValues,
  usableAccounts,
  withAccount,
} from './movement-form';

const account = (id: string, currency = 'GTQ', archived = false) =>
  ({
    _id: id,
    currency,
    name: id,
    ...(archived && { archivedAt: new Date() }),
  }) as IAccountWithBalance;
const accounts = [account('cash'), account('bank'), account('usd', 'USD')];
const values = {
  ...emptyValues('2026-12-17'),
  accountId: 'cash',
  amount: '12.50',
};
const transfer = {
  ...values,
  type: 'transfer' as const,
  toAccountId: 'usd',
  toAmount: '1.60',
  categoryId: 'food',
};

describe('toTransactionInput', () => {
  it('sends minor units and omits empty fields', () => {
    expect(toTransactionInput(values, accounts)).toEqual({
      input: {
        type: 'expense',
        accountId: 'cash',
        amountMinor: 1250,
        date: '2026-12-17',
      },
    });
  });

  it('asks a transfer for what arrives only across currencies', () => {
    expect(isCrossCurrency(transfer, accounts)).toBe(true);
    expect(toTransactionInput(transfer, accounts)).toMatchObject({
      input: { toAccountId: 'usd', toAmountMinor: 160 },
    });
    const same = toTransactionInput(
      { ...transfer, toAccountId: 'bank' },
      accounts,
    );
    expect(same).not.toHaveProperty('input.toAmountMinor');
    expect(same).not.toHaveProperty('input.categoryId');
  });

  it.each([
    { accountId: '' },
    { amount: '0' },
    { amount: '-1' },
    { date: '' },
    { type: 'transfer' as const },
    { type: 'transfer' as const, toAccountId: 'cash' },
    { type: 'transfer' as const, toAccountId: 'usd', toAmount: '' },
  ])('rejects %o', (change) => {
    expect(toTransactionInput({ ...values, ...change }, accounts)).toHaveProperty(
      'error',
    );
  });
});

describe('toTransactionUpdate', () => {
  it('clears an emptied category and note', () => {
    expect(toTransactionUpdate(values, accounts, false)).toMatchObject({
      input: { categoryId: null, notes: null, amountMinor: 1250 },
    });
  });

  it('keeps the account and amount of a debt payment', () => {
    expect(toTransactionUpdate(values, accounts, true)).toEqual({
      input: { date: '2026-12-17', categoryId: null, notes: null },
    });
  });

  it('reads back a stored transfer in each currency', () => {
    const stored = {
      type: 'transfer',
      accountId: 'cash',
      toAccountId: 'usd',
      amountMinor: 1250,
      toAmountMinor: 160,
      date: new Date('2026-12-01'),
    } as ITransaction;

    expect(transactionValues(stored, accounts)).toMatchObject({
      amount: '12.50',
      toAmount: '1.60',
      date: '2026-12-01',
    });
  });
});

describe('rules', () => {
  const rule = { ...values, repeat: true, description: ' Rent ' };

  it('starts on the chosen date', () => {
    expect(toRuleInput(rule, accounts)).toEqual({
      input: {
        description: 'Rent',
        frequency: 'monthly',
        startDate: '2026-12-17',
        template: { type: 'expense', accountId: 'cash', amountMinor: 1250 },
      },
    });
  });

  it('needs a description and an end after the start', () => {
    expect(toRuleInput({ ...rule, description: ' ' }, accounts)).toHaveProperty(
      'error',
    );
    expect(
      toRuleInput({ ...rule, endDate: '2026-12-16' }, accounts),
    ).toHaveProperty('error');
  });

  it('clears the end date on update', () => {
    expect(toRuleUpdate(rule, accounts)).toMatchObject({
      input: { endDate: null },
    });
  });
});

describe('backfill', () => {
  it('is nothing for a start today or later', () => {
    expect(backfill('2026-12-17', 'monthly', '', '2026-12-17')).toBeNull();
    expect(backfill('2027-01-01', 'monthly', '', '2026-12-17')).toBeNull();
  });

  it('counts every due date up to today, keeping the day of the month', () => {
    expect(backfill('2026-09-17', 'monthly', '', '2026-12-17')).toEqual({
      count: 4,
      more: false,
    });
    expect(backfill('2026-09-30', 'monthly', '', '2026-12-17')).toEqual({
      count: 3,
      more: false,
    });
  });

  it('stops at the end date and at one hundred', () => {
    expect(backfill('2026-09-17', 'monthly', '2026-10-17', '2026-12-17')).toEqual(
      { count: 2, more: false },
    );
    expect(backfill('2026-01-01', 'daily', '', '2026-12-17')).toEqual({
      count: 100,
      more: true,
    });
  });
});

describe('options', () => {
  it('offers archived accounts only where already used', () => {
    const list = [account('a'), account('old', 'GTQ', true)];
    expect(usableAccounts(list)).toHaveLength(1);
    expect(usableAccounts(list, ['old'])).toHaveLength(2);
  });

  it('offers categories of the chosen kind', () => {
    const categories = [
      { _id: '1' },
      { _id: '2', kind: 'income' },
    ] as ICategory[];
    expect(categoriesFor(categories, 'expense')).toEqual([categories[0]]);
    expect(categoriesFor(categories, 'income')).toEqual([categories[1]]);
  });
});

describe('saving an edit without changes keeps what was stored', () => {
  it('of an expense with category and note', () => {
    const stored = {
      type: 'expense',
      accountId: 'cash',
      amountMinor: 1250,
      categoryId: 'food',
      notes: 'Lunch',
      date: new Date('2026-12-01'),
    } as ITransaction;

    expect(
      toTransactionUpdate(transactionValues(stored, accounts), accounts, false),
    ).toEqual({
      input: {
        accountId: 'cash',
        amountMinor: 1250,
        categoryId: 'food',
        notes: 'Lunch',
        date: '2026-12-01',
      },
    });
  });

  it('of a transfer between currencies', () => {
    const stored = {
      type: 'transfer',
      accountId: 'cash',
      toAccountId: 'usd',
      amountMinor: 1250,
      toAmountMinor: 160,
      date: new Date('2026-12-01'),
    } as ITransaction;

    expect(
      toTransactionUpdate(transactionValues(stored, accounts), accounts, false),
    ).toEqual({
      input: {
        accountId: 'cash',
        toAccountId: 'usd',
        amountMinor: 1250,
        toAmountMinor: 160,
        notes: null,
        date: '2026-12-01',
      },
    });
  });

  it('of a rule with an end date', () => {
    const stored = {
      description: 'Gym',
      frequency: 'weekly',
      startDate: new Date('2026-12-01'),
      endDate: new Date('2027-03-01'),
      template: {
        type: 'expense',
        accountId: 'cash',
        amountMinor: 1250,
        categoryId: 'health',
        notes: 'Monthly fee',
      },
    } as IRecurringRule;

    expect(toRuleUpdate(ruleValues(stored, accounts), accounts)).toEqual({
      input: {
        description: 'Gym',
        frequency: 'weekly',
        endDate: '2027-03-01',
        template: stored.template,
      },
    });
  });
});

describe('backfillMessage', () => {
  it('says how many, and when some are left for later', () => {
    expect(backfillMessage({ count: 1, more: false })).toContain(
      'creates 1 movement now.',
    );
    expect(backfillMessage({ count: 100, more: true })).toContain(
      '100 movements now and the rest',
    );
  });
});

describe('withAccount', () => {
  it('drops the amount received when either account changes', () => {
    for (const field of ['accountId', 'toAccountId'] as const) {
      expect(withAccount(transfer, field, 'bank')).toMatchObject({
        [field]: 'bank',
        toAmount: '',
        amount: '12.50',
      });
    }
  });
});
