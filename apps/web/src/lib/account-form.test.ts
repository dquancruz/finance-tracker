import type { IAccountWithBalance } from '@finance-tracker/shared';
import { describe, expect, it } from 'vitest';
import {
  balanceView,
  toCreateInput,
  newAccountForm,
  toFormValues,
  totalsByCurrency,
  toUpdateInput,
  withType,
  type AccountFormValues,
} from './account-form';
import { formatCurrency } from './format';

const values: AccountFormValues = {
  name: ' Main ',
  type: 'checking',
  currency: 'GTQ',
  balance: '1500.50',
  creditLimit: '',
  institution: '',
};
const card: AccountFormValues = {
  ...values,
  type: 'credit_card',
  balance: '250',
  creditLimit: '10000',
};

const account = (
  fields: Partial<IAccountWithBalance>,
): IAccountWithBalance => ({
  _id: 'a1',
  userId: 'u1',
  name: 'Visa',
  type: 'credit_card',
  currency: 'GTQ',
  openingBalanceMinor: -25000,
  balanceMinor: -25000,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...fields,
});

describe('toCreateInput', () => {
  it('sends minor units of the account currency and omits empty fields', () => {
    expect(toCreateInput(values)).toEqual({
      input: {
        name: 'Main',
        type: 'checking',
        currency: 'GTQ',
        openingBalanceMinor: 150050,
      },
    });
    expect(
      toCreateInput({ ...values, currency: 'JPY', balance: '1500' }),
    ).toMatchObject({ input: { openingBalanceMinor: 1500 } });
  });

  it('stores what a card owes as negative', () => {
    expect(toCreateInput(card)).toMatchObject({
      input: { openingBalanceMinor: -25000, creditLimitMinor: 1000000 },
    });
    expect(toCreateInput({ ...card, balance: '-10' })).toMatchObject({
      input: { openingBalanceMinor: 1000 },
    });
  });

  it('accepts an overdraft and reads an empty balance as zero', () => {
    expect(toCreateInput({ ...values, balance: '-20.05' })).toMatchObject({
      input: { openingBalanceMinor: -2005 },
    });
    expect(toCreateInput({ ...card, balance: '' })).toMatchObject({
      input: { openingBalanceMinor: 0 },
    });
  });

  it.each([
    [{ name: '  ' }, /Name/],
    [{ balance: '1.005' }, /decimals/],
    [{ balance: '--5' }, /valid amount/],
    [{ type: 'credit_card' as const, creditLimit: '-1' }, /valid amount/],
  ])('rejects %j', (change, message) => {
    expect(toCreateInput({ ...values, ...change })).toEqual({
      error: expect.stringMatching(message),
    });
  });

  it('never sends a limit for something that is not a card', () => {
    const built = toCreateInput({ ...values, creditLimit: '500' });
    expect(built).not.toHaveProperty('input.creditLimitMinor');
  });
});

describe('toUpdateInput', () => {
  it('clears emptied fields and never sends the currency', () => {
    expect(toUpdateInput({ ...card, creditLimit: '' })).toEqual({
      input: {
        name: 'Main',
        type: 'credit_card',
        openingBalanceMinor: -25000,
        creditLimitMinor: null,
        institution: null,
      },
    });
    expect(toUpdateInput(values)).not.toHaveProperty('input.creditLimitMinor');
  });
});

describe('toUpdateInput errors and trimming', () => {
  it('reports a bad amount and trims the institution', () => {
    expect(toUpdateInput({ ...card, creditLimit: 'x' })).toEqual({
      error: expect.stringMatching(/valid amount/),
    });
    expect(toUpdateInput({ ...values, institution: ' BI ' })).toMatchObject({
      input: { institution: 'BI' },
    });
    expect(toCreateInput({ ...values, institution: ' BI ' })).toMatchObject({
      input: { institution: 'BI' },
    });
  });
});

describe('editing', () => {
  it('shows what a card owes as positive and round-trips', () => {
    const form = toFormValues(account({ creditLimitMinor: 500000 }));
    expect(form.balance).toBe('250.00');
    expect(toUpdateInput(form)).toMatchObject({
      input: { openingBalanceMinor: -25000, creditLimitMinor: 500000 },
    });
  });

  it('keeps the stored money when the type crosses to or from a card', () => {
    const asCash = withType(card, 'cash');
    expect(asCash.balance).toBe('-250');
    expect(withType(asCash, 'credit_card').balance).toBe('250');
    expect(withType(values, 'savings').balance).toBe('1500.50');
    expect(withType({ ...card, balance: '0.00' }, 'cash').balance).toBe('0.00');
    const spaced = withType({ ...values, balance: '- 5' }, 'credit_card');
    expect(spaced.balance).toBe('5');
    expect(toCreateInput(spaced)).toMatchObject({
      input: { openingBalanceMinor: -500 },
    });
  });
});

describe('balanceView', () => {
  it('words a card as owed or in favour, with what is left of the limit', () => {
    expect(balanceView(account({ creditLimitMinor: 100000 }))).toEqual({
      label: 'Owed',
      amount: formatCurrency(25000, 'GTQ'),
      negative: true,
      available: formatCurrency(75000, 'GTQ'),
    });
    expect(balanceView(account({ balanceMinor: 500 }))).toMatchObject({
      label: 'In your favor',
      negative: false,
    });
  });

  it('handles a card over its limit, at zero and without a limit', () => {
    expect(
      balanceView(account({ creditLimitMinor: 10000 })).available,
    ).toBe(formatCurrency(-15000, 'GTQ'));
    const zero = balanceView(account({ balanceMinor: 0 }));
    expect(zero).toMatchObject({ label: 'Owed', negative: false });
    expect(zero).not.toHaveProperty('available');
  });

  it('keeps the sign and the currency of other accounts', () => {
    expect(
      balanceView(
        account({ type: 'cash', currency: 'USD', balanceMinor: -1234 }),
      ),
    ).toEqual({ label: 'Balance', amount: '-$12.34', negative: true });
  });
});

describe('totalsByCurrency', () => {
  it('subtracts card debt and keeps currencies apart, without archived', () => {
    expect(
      totalsByCurrency([
        account({ type: 'cash', balanceMinor: 10000 }),
        account({ balanceMinor: -25000 }),
        account({ type: 'savings', currency: 'USD', balanceMinor: 500 }),
        account({ balanceMinor: 99999, archivedAt: new Date() }),
      ]),
    ).toEqual([
      { currency: 'GTQ', amount: formatCurrency(-15000, 'GTQ'), negative: true },
      { currency: 'USD', amount: formatCurrency(500, 'USD'), negative: false },
    ]);
  });

  it('is empty with no active accounts', () => {
    expect(totalsByCurrency([account({ archivedAt: new Date() })])).toEqual([]);
  });
});

describe('newAccountForm', () => {
  const active = account({});
  const archived = account({ archivedAt: new Date() });

  it('shows nothing until the accounts load', () => {
    expect(newAccountForm(undefined, true)).toMatchObject({
      show: false,
      button: false,
    });
  });

  it('stays open, without cancel, while there is no active account', () => {
    for (const accounts of [[], [archived]]) {
      expect(newAccountForm(accounts, false)).toEqual({
        show: true,
        button: false,
        cancellable: false,
      });
    }
  });

  it('collapses behind a button, and can be closed once opened', () => {
    expect(newAccountForm([active], false)).toMatchObject({
      show: false,
      button: true,
    });
    expect(newAccountForm([active], true)).toEqual({
      show: true,
      button: false,
      cancellable: true,
    });
  });
});
