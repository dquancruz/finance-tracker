import { DebtSummaryService } from './debt-summary.service';

const day = (date: string) => new Date(date);
const row = (dueDate: string, amount: number, paid = false) => ({
  dueDate: day(dueDate),
  principalMinor: amount,
  totalDueMinor: amount + 10,
  ...(paid && { paidAt: new Date() }),
});

describe('DebtSummaryService', () => {
  const debts = { find: jest.fn() };
  const transactions = { find: jest.fn() };
  const rates = { getRates: jest.fn().mockResolvedValue({ GTQ: 8 }) };
  const service = new DebtSummaryService(
    debts as never,
    transactions as never,
    rates as never,
  );
  const data = (d: object[], t: object[]) => {
    debts.find.mockReturnValue({ exec: () => Promise.resolve(d) });
    transactions.find.mockReturnValue({ exec: () => Promise.resolve(t) });
  };

  beforeEach(() => {
    jest.useFakeTimers({ now: day('2026-01-15T18:00:00Z') });
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  it('reads live debts and the income of the three months before', async () => {
    data([], []);

    await service.summarize('user-1');

    const live = { userId: 'user-1', deletedAt: { $exists: false } };
    expect(debts.find).toHaveBeenCalledWith(live);
    expect(transactions.find).toHaveBeenCalledWith({
      ...live,
      type: 'income',
      date: { $gte: day('2025-10-01'), $lt: day('2026-01-01') },
    });
  });

  it('adds unpaid principal and this month, converting currencies', async () => {
    data(
      [
        {
          currency: 'GTQ',
          schedule: [
            row('2025-12-31', 100),
            row('2026-01-01', 200, true),
            row('2026-01-31', 300),
            row('2026-02-01', 400),
          ],
        },
        { currency: 'USD', schedule: [row('2026-01-10', 100)] },
      ],
      [
        { amountMinor: 3000, currency: 'GTQ' },
        { amountMinor: 750, currency: 'USD' },
      ],
    );

    await expect(service.summarize('user-1', 'GTQ')).resolves.toEqual({
      currency: 'GTQ',
      // 100 + 300 + 400 and US$1.00 at 8
      outstandingPrincipalMinor: 1600,
      // 210 paid + 310 and 110 at 8
      monthInstallmentsMinor: 1400,
      averageMonthlyIncomeMinor: 3000,
      committedIncomePercentage: 46.67,
      unconvertedDebts: 0,
      unconvertedIncome: 0,
    });
  });

  it('reports in the currency asked for, rounding the average', async () => {
    data(
      [{ currency: 'GTQ', schedule: [row('2026-01-10', 800)] }],
      [{ amountMinor: 200, currency: 'USD' }],
    );

    await expect(service.summarize('user-1', 'USD')).resolves.toMatchObject({
      currency: 'USD',
      outstandingPrincipalMinor: 100,
      // 200 / 3 rounds up
      averageMonthlyIncomeMinor: 67,
    });
  });

  it('counts what it cannot convert and has no share without income', async () => {
    data(
      [{ currency: 'XXX', schedule: [row('2026-01-10', 100)] }],
      [{ amountMinor: 10, currency: 'XXX' }],
    );

    await expect(service.summarize('user-1')).resolves.toMatchObject({
      outstandingPrincipalMinor: 0,
      committedIncomePercentage: null,
      unconvertedDebts: 1,
      unconvertedIncome: 1,
    });
  });
});
