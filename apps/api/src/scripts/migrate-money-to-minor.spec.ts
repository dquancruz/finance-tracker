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
    const paidAt = new Date('2026-01-01');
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
    [{ amount: null }],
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

type Row = Record<string, unknown>;

/** Enough of MongoDB for the script: $exists (dotted), $or, $set and $unset. */
function fakeDb(data: Record<string, Row[]>) {
  const exists = (doc: unknown, path: string[]): boolean => {
    if (Array.isArray(doc)) return doc.some((item) => exists(item, path));
    if (typeof doc !== 'object' || doc === null) return false;
    const [head, ...rest] = path;
    if (!(head in doc)) return false;
    return rest.length === 0 || exists((doc as Row)[head], rest);
  };
  const matches = (doc: Row, filter: Row): boolean =>
    Object.entries(filter).every(([key, value]) => {
      if (key === '$or') {
        return (value as Row[]).some((option) => matches(doc, option));
      }
      if (typeof value === 'object' && value && '$exists' in value) {
        return exists(doc, key.split('.'));
      }
      return doc[key] === value;
    });
  const updateOne = jest.fn();
  const db = {
    collection: (name: string) => {
      const docs = data[name] ?? [];
      const select = (filter: Row = {}) =>
        docs.filter((doc) => matches(doc, filter));
      return {
        countDocuments: (filter?: Row) =>
          Promise.resolve(select(filter).length),
        // copies, like a real read
        find: (filter: Row) => select(filter).map((doc) => ({ ...doc })),
        updateOne: (filter: Row, update: { $set?: Row; $unset?: Row }) => {
          updateOne(filter, update);
          const doc = select(filter)[0];
          if (doc) {
            Object.assign(doc, update.$set);
            for (const key of Object.keys(update.$unset ?? {})) delete doc[key];
          }
          return Promise.resolve({ matchedCount: doc ? 1 : 0 });
        },
      };
    },
  } as unknown as mongo.Db;
  return { db, updateOne };
}

describe('runMigration', () => {
  const log = () => {};
  const seed = () => ({
    expenses: [
      { _id: '1', currency: 'GTQ', amount: 10 },
      // only the schedule is still legacy
      {
        _id: '2',
        currency: 'GTQ',
        paymentSchedule: [{ principal: 5, totalDue: 5 }],
      },
      { _id: '3', currency: 'GTQ', amount: 'broken' },
    ] as Row[],
    categories: [{ _id: '4', budgetLimit: 3 }] as Row[],
    category_budget_overrides: [
      { _id: '5', budgetLimit: 1.5, budgetCurrency: 'KWD' },
    ] as Row[],
  });

  it('writes nothing on a dry run', async () => {
    const data = seed();
    const { db, updateOne } = fakeDb(data);

    const totals = await runMigration(db, { dryRun: true, log });

    expect(updateOne).not.toHaveBeenCalled();
    expect(data).toEqual(seed());
    expect(totals).toMatchObject({ migrated: 4, skipped: 1 });
  });

  it('migrates all three collections once, however often it runs', async () => {
    const data = seed();
    const { db } = fakeDb(data);

    await runMigration(db, { dryRun: false, log });

    expect(data.expenses).toEqual([
      { _id: '1', currency: 'GTQ', amountMinor: 1000 },
      {
        _id: '2',
        currency: 'GTQ',
        paymentSchedule: [{ principalMinor: 500, totalDueMinor: 500 }],
      },
      { _id: '3', currency: 'GTQ', amount: 'broken' },
    ]);
    expect(data.categories).toEqual([
      { _id: '4', budgetCurrency: 'USD', budgetLimitMinor: 300 },
    ]);
    expect(data.category_budget_overrides).toEqual([
      { _id: '5', budgetCurrency: 'KWD', budgetLimitMinor: 1500 },
    ]);

    const after = structuredClone(data);
    const rerun = await runMigration(db, { dryRun: false, log });

    expect(rerun).toMatchObject({ migrated: 0, skipped: 1 });
    expect(data).toEqual(after);
  });

  it('applies the chosen currency where it is missing and counts them all', async () => {
    const data = seed();
    const lines: string[] = [];
    const { db } = fakeDb(data);

    await runMigration(db, {
      dryRun: false,
      missingCurrency: 'JPY',
      log: (line) => lines.push(line),
    });

    expect(data.categories).toEqual([
      { _id: '4', budgetCurrency: 'JPY', budgetLimitMinor: 3 },
    ]);
    // stored currencies are never replaced
    expect(data.expenses[0]).toMatchObject({ currency: 'GTQ' });
    expect(lines).toContain('  currencies of expenses: GTQ: 3');
    expect(lines).toContain('  currencies of categories: (missing): 1');
  });

  it('skips a document that changed while it was migrating', async () => {
    const updatedAt = new Date('2026-01-01');
    const doc: Row = { _id: '1', currency: 'GTQ', amount: 10, updatedAt };
    const { db, updateOne } = fakeDb({ expenses: [doc] });

    const totals = await runMigration(db, {
      dryRun: false,
      // someone saves the document between the read and the write
      log: (line) => {
        if (line.startsWith('  1 ')) doc.updatedAt = new Date('2026-01-02');
      },
    });

    expect(updateOne).toHaveBeenCalledWith(
      { _id: '1', updatedAt },
      expect.anything(),
    );
    expect(totals).toMatchObject({ migrated: 0, skipped: 1 });
    expect(doc.amount).toBe(10);
  });
});

describe('parseMode', () => {
  it('requires an explicit, single mode', () => {
    expect(parseMode(['--dry-run'])).toEqual({
      dryRun: true,
      missingCurrency: 'USD',
    });
    expect(parseMode(['--missing-currency=GTQ', '--apply'])).toEqual({
      dryRun: false,
      missingCurrency: 'GTQ',
    });
    for (const args of [
      [],
      ['--dryrun'],
      ['--apply', '--dry-run'],
      ['--missing-currency=GTQ'],
      ['--apply', '--missing-currency=gtq'],
      ['--apply', '--missing-currency', 'GTQ'],
    ]) {
      expect(() => parseMode(args)).toThrow('exactly one');
    }
  });
});
