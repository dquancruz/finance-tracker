import type { IAccountWithBalance, IDebt } from '@finance-tracker/shared';
import { describe, expect, it } from 'vitest';
import {
  debtEditValues,
  emptyDebt,
  pastDue,
  previewSchedule,
  suggestedPayment,
  toDebtInput,
  toDebtUpdate,
  toPayInput,
  withKind,
} from './debt-form';

const loan = {
  ...emptyDebt('2026-01-15', 'GTQ'),
  name: ' Car ',
  principal: '100000',
  rate: '12',
  numInstallments: '12',
};
const card = {
  _id: 'visa',
  currency: 'USD',
  type: 'credit_card',
} as IAccountWithBalance;

describe('a new debt', () => {
  it('is a fixed-payment loan by default, without interest on a card', () => {
    expect(loan.interestType).toBe('compound');
    expect(withKind(loan, 'card_installment').interestType).toBe('none');
    expect(withKind(withKind(loan, 'card_installment'), 'loan')).toMatchObject({
      interestType: 'compound',
    });
  });

  it('previews level payments on the balance', () => {
    const rows = previewSchedule({ ...loan, name: '' })!;

    expect(rows).toHaveLength(12);
    expect(rows[0]).toMatchObject({
      n: 1,
      principalMinor: 788488,
      interestMinor: 100000,
      totalDueMinor: 888488,
    });
    expect(rows[1].totalDueMinor).toBe(888488);
    expect(pastDue(rows, '2026-04-15')).toBe(2);
    expect(previewSchedule({ ...loan, numInstallments: '' })).toBeNull();
  });

  it('sends the rate as a fraction and what was already paid', () => {
    expect(
      toDebtInput({ ...loan, paidInstallments: '3', lender: 'Bank' }, []),
    ).toEqual({
      input: {
        kind: 'loan',
        name: 'Car',
        lender: 'Bank',
        currency: 'GTQ',
        principalMinor: 10000000,
        interestType: 'compound',
        interestRate: 0.12,
        numInstallments: 12,
        startDate: '2026-01-15',
        paidInstallments: 3,
      },
    });
  });

  it('takes the currency of the card, which it does not send', () => {
    const built = toDebtInput(
      { ...withKind(loan, 'card_installment'), accountId: 'visa' },
      [card],
    );

    expect(built).toMatchObject({ input: { accountId: 'visa' } });
    expect(built).not.toHaveProperty('input.currency');
    expect(built).not.toHaveProperty('input.interestRate');
    expect(built).not.toHaveProperty('input.paidInstallments');
  });

  it('reads amounts in the currency of the card, not the one picked', () => {
    const yen = { ...card, currency: 'JPY' };
    const built = toDebtInput(
      {
        ...withKind(loan, 'card_installment'),
        accountId: 'visa',
        currency: 'GTQ',
      },
      [yen],
    );

    expect(built).toMatchObject({ input: { principalMinor: 100000 } });
  });

  it.each([
    { name: ' ' },
    { principal: '0' },
    { numInstallments: '0' },
    { numInstallments: '2.5' },
    { rate: '' },
    { startDate: '' },
    { paidInstallments: '13' },
    { kind: 'card_installment' as const },
  ])('rejects %o', (change) => {
    expect(toDebtInput({ ...loan, ...change }, [card])).toHaveProperty('error');
  });
});

describe('editing', () => {
  const debt = {
    name: 'Car',
    lender: 'Bank',
    interestType: 'compound',
    interestRate: 0.12,
  } as IDebt;

  it('rejects an empty name or rate, and sends no rate without interest', () => {
    const values = debtEditValues(debt);

    expect(toDebtUpdate({ ...values, name: ' ' }, debt)).toHaveProperty(
      'error',
    );
    expect(toDebtUpdate({ ...values, rate: '' }, debt)).toHaveProperty('error');
    expect(
      toDebtUpdate({ ...values, interestType: 'none' }, debt),
    ).not.toHaveProperty('input.interestRate');
  });

  it('keeps a stored rate with more digits than the input shows', () => {
    const precise = { ...debt, interestRate: 0.123456789012 };

    expect(toDebtUpdate(debtEditValues(precise), precise)).toMatchObject({
      input: { interestRate: 0.123456789012 },
    });
  });

  it('sends the stored rate untouched and clears an emptied lender', () => {
    expect(
      toDebtUpdate({ ...debtEditValues(debt), lender: '' }, debt),
    ).toEqual({
      input: {
        name: 'Car',
        lender: null,
        interestType: 'compound',
        interestRate: 0.12,
      },
    });
  });
});

describe('paying', () => {
  const debt = { currency: 'GTQ' } as IDebt;
  const row = {
    n: 2,
    totalDueMinor: 300000,
  } as IDebt['schedule'][number];
  const bank = { _id: 'bank', currency: 'GTQ' } as IAccountWithBalance;
  const values = {
    accountId: 'bank',
    amount: '3035',
    date: '2026-12-17',
    categoryId: '',
  };

  it('suggests the table amount only in the currency of the debt', () => {
    expect(suggestedPayment(debt, row, bank)).toBe('3000.00');
    expect(suggestedPayment(debt, row, card)).toBe('');
  });

  it('sends what really left the account', () => {
    expect(toPayInput(values, row, [bank])).toEqual({
      input: {
        installment: 2,
        accountId: 'bank',
        amountMinor: 303500,
        date: '2026-12-17',
      },
    });
  });

  it.each([{ accountId: '' }, { amount: '' }, { amount: '0' }, { date: '' }])(
    'rejects %o',
    (change) => {
      expect(toPayInput({ ...values, ...change }, row, [bank])).toHaveProperty(
        'error',
      );
    },
  );
});
