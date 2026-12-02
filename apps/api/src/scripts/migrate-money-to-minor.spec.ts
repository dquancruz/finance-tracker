import type { mongo } from 'mongoose';
import {
  parseMode,
  planBudget,
  planExpense,
  runMigration,
} from './migrate-money-to-minor';

describe('planExpense', () => {
  it.each([
    ['GTQ', 12.34, 1234],
    ['JPY', 1500, 1500],
    ['KWD', 1.234, 1234],
    ['USD', 1.005, 101],
  ])('multiplies %s by its own exponent', (currency, amount, expected) => {
    const change = planExpense({ currency, amount })!;

    expect(change.set).toEqual({ amountMinor: expected });
    expect(change.unset).toEqual(['amount']);
    expect(change.errors).toEqual([]);
  });

  it('converts every field of an installment plan and keeps the rest', () => {
    const paidAt = new Date(2026, 0, 1);
    const change = planExpense({
      currency: 'GTQ',
      amount: 100,
      totalAmount: 100,
      installmentAmount: 50,
      paymentSchedule: [
        {
          installmentNumber: 1,
          principal: 50,
          interest: 0,
          totalDue: 50,
          paidAmount: 50,
          paidAt,
        },
        { installmentNumber: 2, principal: 50, interest: 0, totalDue: 50 },
      ],
    })!;

    expect(change.set).toEqual({
      amountMinor: 10000,
      totalAmountMinor: 10000,
      installmentAmountMinor: 5000,
      paymentSchedule: [
        {
          installmentNumber: 1,
          principalMinor: 5000,
          interestMinor: 0,
          totalDueMinor: 5000,
          paidAmountMinor: 5000,
          paidAt,
        },
        {
          installmentNumber: 2,
          principalMinor: 5000,
          interestMinor: 0,
          totalDueMinor: 5000,
        },
      ],
    });
    expect(change.warnings).toEqual([]);
  });

  it('has nothing to do on a migrated document', () => {
    expect(
      planExpense({
        currency: 'GTQ',
        amountMinor: 1234,
        paymentSchedule: [{ principalMinor: 1, totalDueMinor: 1 }],
      }),
    ).toBeNull();
  });

  it('writes the currency the app assumed when it was missing', () => {
    expect(planExpense({ amount: 5 })!.set).toEqual({
      currency: 'USD',
      amountMinor: 500,
    });
  });

  it('warns about lost decimals and a schedule that does not add up', () => {
    const change = planExpense({
      currency: 'JPY',
      totalAmount: 1000,
      paymentSchedule: [
        { installmentNumber: 1, principal: 500.5 },
        { installmentNumber: 2, principal: 500.5 },
      ],
    })!;

    expect(change.warnings).toEqual([
      expect.stringContaining('#1 principal: 500.5 has more decimals'),
      expect.stringContaining('#2 principal'),
      'schedule principal adds up to 1002, plan total is 1000',
    ]);
  });

  it.each([
    [{ amount: 'ten' }],
    [{ amount: Number.NaN }],
    [{ amount: 1e15 }],
    [{ amount: 10, amountMinor: 1000 }],
  ])('refuses to guess for %j', (doc) => {
    expect(planExpense({ currency: 'USD', ...doc })!.errors).toHaveLength(1);
  });
});

describe('planBudget', () => {
  it('converts with the budget currency, USD when it never had one', () => {
    expect(
      planBudget({ budgetLimit: 300, budgetCurrency: 'JPY' })!.set,
    ).toEqual({ budgetLimitMinor: 300 });
    expect(planBudget({ budgetLimit: 300 })!.set).toEqual({
      budgetCurrency: 'USD',
      budgetLimitMinor: 30000,
    });
  });

  it('only removes an empty legacy field', () => {
    const change = planBudget({ budgetLimit: null })!;

    expect(change.set).toEqual({});
    expect(change.unset).toEqual(['budgetLimit']);
  });

  it('ignores documents without a legacy budget', () => {
    expect(planBudget({ budgetLimitMinor: 1 })).toBeNull();
  });
});

describe('runMigration', () => {
  function fakeDb(expenses: Array<Record<string, unknown>>) {
    const updateOne = jest.fn().mockResolvedValue({ matchedCount: 1 });
    const db = {
      collection: (name: string) => {
        const docs = name === 'expenses' ? expenses : [];
        return {
          countDocuments: () => Promise.resolve(docs.length),
          find: () => docs,
          updateOne,
        };
      },
    } as unknown as mongo.Db;
    return { db, updateOne };
  }
  const docs = [
    { _id: '1', currency: 'GTQ', amount: 10 },
    { _id: '2', currency: 'GTQ', amount: 'broken' },
  ];

  it('writes nothing on a dry run', async () => {
    const { db, updateOne } = fakeDb(docs);

    const totals = await runMigration(db, { dryRun: true, log: () => {} });

    expect(updateOne).not.toHaveBeenCalled();
    expect(totals).toMatchObject({ migrated: 1, skipped: 1 });
  });

  it('renames the field in one update and leaves broken documents alone', async () => {
    const { db, updateOne } = fakeDb(docs);

    await runMigration(db, { dryRun: false, log: () => {} });

    expect(updateOne).toHaveBeenCalledTimes(1);
    expect(updateOne).toHaveBeenCalledWith(
      { _id: '1' },
      { $set: { amountMinor: 1000 }, $unset: { amount: '' } },
    );
  });
});

describe('parseMode', () => {
  it('requires an explicit, single mode', () => {
    expect(parseMode(['--dry-run'])).toEqual({ dryRun: true });
    expect(parseMode(['--apply'])).toEqual({ dryRun: false });
    for (const args of [[], ['--dryrun'], ['--apply', '--dry-run']]) {
      expect(() => parseMode(args)).toThrow('exactly one');
    }
  });
});
