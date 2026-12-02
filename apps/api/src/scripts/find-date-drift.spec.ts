import type { mongo } from 'mongoose';
import { findDayDrift, reportDateDrift } from './find-date-drift';

const day = (date: string) => new Date(date);
const recurring = (start: string, next: string, extra: object = {}) => ({
  type: 'recurring',
  frequency: 'monthly',
  startDate: day(start),
  nextDueDate: day(next),
  ...extra,
});
const plan = (start: string, ...due: string[]) => ({
  type: 'installment',
  startDate: day(start),
  paymentSchedule: due.map((date, i) => ({
    installmentNumber: i + 1,
    dueDate: day(date),
  })),
});

describe('findDayDrift', () => {
  it('flags a charge on the 1st that moved to the 31st', () => {
    expect(
      findDayDrift(
        recurring('2026-10-01', '2026-12-31', {
          lastPaidDate: day('2026-12-01'),
        }),
      ),
    ).toEqual({
      anchor: 'start 2026-10-01',
      changed: ['next 2026-12-31'],
      monthEnd: false,
    });
  });

  it('flags the installments of a plan that moved', () => {
    expect(
      findDayDrift(
        plan('2026-02-01', '2026-03-01', '2026-03-29', '2026-05-01'),
      ),
    ).toMatchObject({ changed: ['#2 2026-03-29'], monthEnd: false });
  });

  it.each([
    ['a plan on the 31st', plan('2026-01-31', '2026-02-28', '2026-03-31')],
    ['a charge clamped to the 28th', recurring('2026-01-31', '2026-04-28')],
  ])('marks %s as probably month end', (_, doc) => {
    expect(findDayDrift(doc)).toMatchObject({ monthEnd: true });
  });

  it('does not excuse a plan on the 31st that lands before the month ends', () => {
    expect(findDayDrift(plan('2026-01-31', '2026-03-29'))).toMatchObject({
      monthEnd: false,
    });
  });

  it.each([
    ['a stable charge', recurring('2026-01-15', '2026-12-15')],
    ['a stable plan', plan('2026-01-15', '2026-02-15', '2026-03-15')],
    [
      'a weekly charge',
      recurring('2026-01-01', '2026-01-08', { frequency: 'weekly' }),
    ],
    ['a simple expense', { type: 'simple', date: day('2026-01-01') }],
    ['a document without dates', { type: 'installment' }],
  ])('ignores %s', (_, doc) => {
    expect(findDayDrift(doc)).toBeNull();
  });
});

describe('reportDateDrift', () => {
  it('lists affected documents using only find', async () => {
    const docs = [
      {
        _id: 'a',
        ...recurring('2026-10-01', '2026-10-31'),
        deletedAt: new Date(),
      },
      { _id: 'b', ...recurring('2026-10-15', '2026-11-15') },
    ];
    // any other operation would fail: the fake collection has only find
    const find = jest.fn().mockReturnValue(docs);
    const db = { collection: () => ({ find }) } as unknown as mongo.Db;
    const lines: string[] = [];

    const totals = await reportDateDrift(db, (line) => lines.push(line));

    expect(find).toHaveBeenCalledWith({
      type: { $in: ['recurring', 'installment'] },
    });
    expect(totals).toEqual({ drifted: 1, monthEnd: 0 });
    expect(lines).toContain(
      '  DATE a recurring (deleted): start 2026-10-01, but next 2026-10-31',
    );
  });
});
