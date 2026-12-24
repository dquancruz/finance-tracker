import { AnalyticsService } from './analytics.service';

const day = (date: string) => new Date(`${date}T00:00:00Z`);
const far = day('2031-01-01');

interface Row {
  type: 'income' | 'expense' | 'transfer';
  amountMinor: number;
  currency: string;
  date: Date;
  categoryId?: string;
  debtId?: string;
  deletedAt?: Date;
}

const tx = (
  type: Row['type'],
  date: string,
  amountMinor: number,
  extra: Partial<Row> = {},
): Row => ({ type, amountMinor, currency: 'GTQ', date: day(date), ...extra });

function category(id: string, extra: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => id },
    name: `Category ${id}`,
    color: '#EF4444',
    ...extra,
  };
}

interface Filter {
  type: { $in: string[] };
  date: { $gte: Date; $lt: Date };
}

/** Applies the filter the service sends: the dates and types are what matter here. */
function transactionModel(rows: Row[]) {
  return {
    find: jest.fn((filter: Filter) => ({
      select: () => ({
        lean: () => ({
          exec: () =>
            Promise.resolve(
              rows.filter(
                (r) =>
                  !r.deletedAt &&
                  filter.type.$in.includes(r.type) &&
                  r.date >= filter.date.$gte &&
                  r.date < filter.date.$lt,
              ),
            ),
        }),
      }),
    })),
  };
}

const execOf = (value: unknown) => ({ exec: () => Promise.resolve(value) });

describe('AnalyticsService', () => {
  let rows: Row[];
  let debts: unknown[];
  let rules: unknown[];
  let accountRows: unknown[];
  let balances: unknown[];
  let categories: unknown[];
  const debtModel = { find: jest.fn() };
  const ruleModel = { find: jest.fn() };
  const accountModel = { find: jest.fn() };
  const accountsService = { findAllWithBalances: jest.fn() };
  const categoriesService = { findAllForUser: jest.fn() };
  const snapshot = {
    rates: { USD: 1, GTQ: 8, EUR: 0.5 } as Record<string, number>,
    source: 'open.er-api.com',
    asOf: new Date('2026-12-17T00:02:31Z'),
    status: 'live' as const,
  };
  const exchangeRates = { getSnapshot: jest.fn() };

  function build() {
    debtModel.find.mockReturnValue(execOf(debts));
    ruleModel.find.mockReturnValue(execOf(rules));
    accountModel.find.mockReturnValue({
      select: () => ({ lean: () => execOf(accountRows) }),
    });
    accountsService.findAllWithBalances.mockResolvedValue(balances);
    categoriesService.findAllForUser.mockResolvedValue(categories);
    exchangeRates.getSnapshot.mockResolvedValue(snapshot);
    return new AnalyticsService(
      transactionModel(rows) as never,
      debtModel as never,
      ruleModel as never,
      accountModel as never,
      accountsService as never,
      categoriesService as never,
      exchangeRates as never,
    );
  }

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-17T18:00:00Z') });
    jest.clearAllMocks();
    rows = [];
    debts = [];
    rules = [];
    accountRows = [];
    balances = [];
    categories = [category('food'), category('rent')];
  });
  afterEach(() => jest.useRealTimers());

  describe('the month so far', () => {
    it('reads only the live movements of the user', async () => {
      const model = transactionModel([]);
      build();
      const service = new AnalyticsService(
        model as never,
        debtModel as never,
        ruleModel as never,
        accountModel as never,
        accountsService as never,
        categoriesService as never,
        exchangeRates as never,
      );

      await service.getSummary('user-1', 'GTQ');

      expect(model.find).toHaveBeenCalled();
      for (const [filter] of model.find.mock.calls) {
        expect(filter).toMatchObject({
          userId: 'user-1',
          deletedAt: { $exists: false },
        });
      }
      for (const [filter] of debtModel.find.mock.calls) {
        expect(filter).toEqual({
          userId: 'user-1',
          deletedAt: { $exists: false },
        });
      }
    });

    it('compares January with December of the year before', async () => {
      jest.setSystemTime(new Date('2027-01-10T18:00:00Z'));
      rows = [
        tx('expense', '2026-12-10', 200),
        tx('expense', '2027-01-05', 300),
      ];

      const { month, monthlyTrends } = await build().getSummary(
        'user-1',
        'GTQ',
      );

      expect(month).toMatchObject({
        previousStart: '2026-12-01',
        previousEnd: '2026-12-10',
        previousExpenseMinor: 200,
        expenseMinor: 300,
      });
      expect(monthlyTrends.map((t) => t.month)).toEqual([
        '2026-08',
        '2026-09',
        '2026-10',
        '2026-11',
        '2026-12',
        '2027-01',
      ]);
    });

    it('compares the 1st to today with the same days of the month before', async () => {
      rows = [
        tx('income', '2026-12-01', 10000),
        tx('expense', '2026-12-10', 3000, { categoryId: 'food' }),
        tx('expense', '2026-12-17', 1000, { categoryId: 'food' }),
        // not yet
        tx('expense', '2026-12-18', 9999, { categoryId: 'food' }),
        tx('income', '2026-12-31', 9999),
        // the same days of November
        tx('income', '2026-11-01', 8000),
        tx('expense', '2026-11-17', 2000, { categoryId: 'food' }),
        // the rest of November does not count
        tx('expense', '2026-11-18', 7000, { categoryId: 'food' }),
        tx('expense', '2026-11-30', 7000, { categoryId: 'food' }),
        // a transfer is neither
        tx('transfer', '2026-12-05', 5000),
        tx('expense', '2026-12-06', 500, { deletedAt: day('2026-12-07') }),
      ];

      const { month } = await build().getSummary('user-1', 'GTQ');

      expect(month).toMatchObject({
        start: '2026-12-01',
        end: '2026-12-17',
        previousStart: '2026-11-01',
        previousEnd: '2026-11-17',
        incomeMinor: 10000,
        expenseMinor: 4000,
        previousIncomeMinor: 8000,
        previousExpenseMinor: 2000,
        expenseChange: 100,
        incomeChange: 25,
      });
    });

    it('stops at the end of a shorter month before', async () => {
      jest.setSystemTime(new Date('2026-03-30T18:00:00Z'));
      rows = [
        tx('expense', '2026-02-28', 100),
        tx('expense', '2026-03-01', 300),
        // March has no day to match this one with
        tx('expense', '2026-03-31', 999),
      ];

      const { month } = await build().getSummary('user-1', 'GTQ');

      expect(month).toMatchObject({
        previousStart: '2026-02-01',
        previousEnd: '2026-02-28',
        previousExpenseMinor: 100,
        expenseMinor: 300,
      });
    });

    it('has no change to report without anything before', async () => {
      rows = [tx('expense', '2026-12-02', 100)];

      const { month } = await build().getSummary('user-1', 'GTQ');

      expect(month.expenseChange).toBeNull();
      expect(month.incomeChange).toBeNull();
    });

    it('converts, and leaves out what has no rate, counting it', async () => {
      rows = [
        tx('expense', '2026-12-02', 100, { currency: 'USD' }),
        tx('expense', '2026-12-03', 500, { currency: 'XYZ' }),
        tx('income', '2026-12-04', 700, { currency: 'XYZ' }),
      ];

      const { month, rates } = await build().getSummary('user-1', 'GTQ');

      // US$1.00 at 8
      expect(month.expenseMinor).toBe(800);
      expect(month.incomeMinor).toBe(0);
      expect(month.unconvertedCount).toBe(2);
      expect(rates.used).toEqual([{ from: 'USD', to: 'GTQ', rate: 8 }]);
    });
  });

  describe('spend by category', () => {
    it('groups debt payments apart, unless they have a category', async () => {
      rows = [
        tx('expense', '2026-12-02', 1000, { categoryId: 'food' }),
        tx('expense', '2026-12-03', 5000, { debtId: 'd1' }),
        tx('expense', '2026-12-04', 2000, { debtId: 'd1', categoryId: 'rent' }),
        tx('expense', '2026-12-05', 300),
      ];

      const { categoryBreakdown } = await build().getSummary('user-1', 'GTQ');

      expect(
        categoryBreakdown.map((c) => [c.categoryName, c.amountMinor]),
      ).toEqual([
        ['Debt payments', 5000],
        ['Category rent', 2000],
        ['Category food', 1000],
        ['Uncategorized', 300],
      ]);
      expect(categoryBreakdown[0].percentage).toBe(60.24);
    });

    it('reads a month or a year, never past today', async () => {
      rows = [
        tx('expense', '2026-05-10', 100, { categoryId: 'food' }),
        tx('expense', '2026-12-10', 200, { categoryId: 'food' }),
        tx('expense', '2026-12-25', 400, { categoryId: 'food' }),
        tx('income', '2026-05-11', 900),
      ];
      const service = build();

      const year = await service.getCategoryBreakdown('user-1', {
        displayCurrency: 'GTQ',
      });
      const may = await service.getCategoryBreakdown('user-1', {
        year: 2026,
        month: 5,
        displayCurrency: 'GTQ',
      });

      expect(year.items.map((i) => i.amountMinor)).toEqual([300]);
      expect(may.items.map((i) => i.amountMinor)).toEqual([100]);
    });
  });

  describe('net worth', () => {
    it('is the accounts, archived ones too, minus the principal still owed', async () => {
      balances = [
        { balanceMinor: 100000, currency: 'GTQ' },
        { balanceMinor: -20000, currency: 'GTQ' },
        { balanceMinor: 1000, currency: 'USD' },
        { balanceMinor: 55, currency: 'XYZ' },
      ];
      debts = [
        {
          _id: { toString: () => 'd1' },
          name: 'Loan',
          currency: 'GTQ',
          schedule: [
            { principalMinor: 30000, dueDate: far, paidAt: new Date() },
            { principalMinor: 30000, dueDate: far },
            { principalMinor: 30000, dueDate: far },
          ],
        },
        {
          _id: { toString: () => 'd2' },
          name: 'Paid',
          currency: 'GTQ',
          schedule: [{ principalMinor: 99, dueDate: far, paidAt: new Date() }],
        },
      ];

      const { netWorth } = await build().getSummary('user-1', 'GTQ');

      // 100000 - 20000 + US$10.00 at 8 = 88000, owing 60000
      expect(netWorth).toEqual({
        currency: 'GTQ',
        totalMinor: 28000,
        accountsMinor: 88000,
        debtsMinor: 60000,
        unconvertedCount: 1,
      });
    });
  });

  describe('trends', () => {
    it('gives income and expenses for each of the last six months', async () => {
      rows = [
        tx('income', '2026-07-05', 500),
        tx('expense', '2026-07-06', 200, { categoryId: 'food' }),
        tx('expense', '2026-12-06', 300, { debtId: 'd1' }),
        tx('income', '2026-06-30', 999),
      ];

      const trends = await build().getMonthlyTrends(
        'user-1',
        6,
        undefined,
        'GTQ',
      );

      expect(trends.map((t) => t.month)).toEqual([
        '2026-07',
        '2026-08',
        '2026-09',
        '2026-10',
        '2026-11',
        '2026-12',
      ]);
      expect(trends[0]).toMatchObject({ incomeMinor: 500, expenseMinor: 200 });
      expect(trends[5]).toMatchObject({ incomeMinor: 0, expenseMinor: 300 });
      expect(trends[5].breakdown[0].categoryName).toBe('Debt payments');
    });
  });

  describe('budgets', () => {
    it('says what it could not convert, in the limit and the spend', async () => {
      categories = [
        category('food', { budgetLimitMinor: 1000, budgetCurrency: 'XYZ' }),
      ];
      rows = [
        tx('expense', '2026-12-02', 500, {
          categoryId: 'food',
          currency: 'XYZ',
        }),
      ];

      const [status] = await build().getBudgetStatus(
        'user-1',
        undefined,
        'GTQ',
      );

      expect(status).toMatchObject({
        budgetLimitMinor: null,
        percentage: null,
        spentMinor: 0,
        unconvertedCount: 1,
      });
    });

    it('puts a deleted category with the uncategorized, once', async () => {
      rows = [
        tx('expense', '2026-12-02', 100, { categoryId: 'gone' }),
        tx('expense', '2026-12-03', 200),
      ];

      const { items } = await build().getCategoryBreakdown('user-1', {
        month: 12,
      });

      expect(items).toMatchObject([
        { categoryName: 'Uncategorized', amountMinor: 300 },
      ]);
    });

    it('counts the month so far or the year, by the budget period', async () => {
      categories = [
        category('food', { budgetLimitMinor: 1000, budgetCurrency: 'GTQ' }),
        category('rent', {
          budgetLimitMinor: 10000,
          budgetCurrency: 'GTQ',
          budgetPeriod: 'yearly',
        }),
      ];
      rows = [
        tx('expense', '2026-12-02', 500, { categoryId: 'food' }),
        tx('expense', '2026-11-02', 800, { categoryId: 'food' }),
        tx('expense', '2026-12-20', 800, { categoryId: 'food' }),
        tx('expense', '2026-03-02', 4000, { categoryId: 'rent' }),
        tx('expense', '2026-12-02', 1000, { categoryId: 'rent' }),
        tx('income', '2026-12-02', 9000, { categoryId: 'food' }),
      ];

      const status = await build().getBudgetStatus('user-1', undefined, 'GTQ');

      expect(status).toMatchObject([
        { categoryId: 'food', spentMinor: 500, percentage: 50 },
        { categoryId: 'rent', spentMinor: 5000, percentage: 50 },
      ]);
    });
  });

  describe('upcoming payments', () => {
    it('leaves out rules on archived accounts', async () => {
      await build().getUpcomingPayments('user-1');

      expect(accountModel.find).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-1', archivedAt: null }),
      );
    });

    it('lists unpaid installments and recurring expenses, soonest first', async () => {
      debts = [
        {
          _id: { toString: () => 'debt-1' },
          name: 'Car',
          currency: 'GTQ',
          schedule: [
            {
              n: 1,
              dueDate: day('2026-11-17'),
              totalDueMinor: 100,
              paidAt: day('2026-11-17'),
            },
            {
              n: 5,
              dueDate: day('2026-10-17'),
              totalDueMinor: 100,
              paidAt: day('2026-10-17'),
              paidExternally: true,
            },
            { n: 2, dueDate: day('2026-12-20'), totalDueMinor: 100 },
            { n: 3, dueDate: day('2027-01-20'), totalDueMinor: 100 },
            { n: 4, dueDate: day('2027-02-20'), totalDueMinor: 100 },
          ],
        },
      ];
      rules = [
        {
          _id: { toString: () => 'rule-1' },
          description: 'Netflix',
          nextDueDate: day('2026-12-18'),
          template: { accountId: 'acc-usd', amountMinor: 1500 },
        },
        {
          _id: { toString: () => 'rule-2' },
          description: 'Ended',
          nextDueDate: day('2026-12-19'),
          endDate: day('2026-12-01'),
          template: { accountId: 'acc-usd', amountMinor: 1 },
        },
      ];
      accountRows = [{ _id: 'acc-usd', currency: 'USD' }];

      const items = await build().getUpcomingPayments('user-1', 30, 'GTQ');

      expect(
        items.map((i) => [i.sourceId, i.description, i.amountMinor, i.type]),
      ).toEqual([
        ['rule-1', 'Netflix', 12000, 'recurring'],
        ['debt-1', 'Car (#2)', 100, 'installment'],
      ]);
      expect(items[1].debtName).toBe('Car');
      expect(items[0]).toMatchObject({
        originalAmountMinor: 1500,
        originalCurrency: 'USD',
      });
    });

    it('keeps overdue installments and drops the ones paid outside', async () => {
      debts = [
        {
          _id: { toString: () => 'debt-1' },
          name: 'Car',
          currency: 'GTQ',
          schedule: [
            { n: 1, dueDate: day('2026-09-17'), totalDueMinor: 100 },
            {
              n: 2,
              dueDate: day('2026-10-17'),
              totalDueMinor: 100,
              paidAt: day('2026-12-01'),
              paidExternally: true,
            },
            { n: 3, dueDate: day('2026-11-17'), totalDueMinor: 100 },
          ],
        },
      ];

      const items = await build().getUpcomingPayments('user-1', 3, 'GTQ');

      expect(items.map((i) => [i.description, i.daysUntilDue])).toEqual([
        ['Car (#1)', -91],
        ['Car (#3)', -30],
      ]);
    });

    it('asks only for active expense rules of the user', async () => {
      await build().getUpcomingPayments('user-1', 30, 'GTQ');

      expect(ruleModel.find).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          isActive: true,
          'template.type': 'expense',
        }),
      );
      expect(debtModel.find).toHaveBeenCalledWith({
        userId: 'user-1',
        deletedAt: { $exists: false },
      });
    });

    it('sends an amount with no rate as null, with its own', async () => {
      debts = [
        {
          _id: { toString: () => 'd' },
          name: 'Loan',
          currency: 'XYZ',
          schedule: [{ n: 1, dueDate: day('2026-12-20'), totalDueMinor: 70 }],
        },
      ];

      const [item] = await build().getUpcomingPayments('user-1', 30, 'GTQ');

      expect(item).toMatchObject({
        amountMinor: null,
        originalAmountMinor: 70,
        originalCurrency: 'XYZ',
      });
    });
  });

  describe('exchange rates', () => {
    it('reports where the rates come from and how old they are', async () => {
      snapshot.status = 'live';
      rows = [tx('expense', '2026-12-02', 100, { currency: 'EUR' })];

      const { rates } = await build().getSummary('user-1', 'GTQ');

      expect(rates).toEqual({
        source: 'open.er-api.com',
        asOf: '2026-12-17',
        status: 'live',
        used: [{ from: 'EUR', to: 'GTQ', rate: 16 }],
      });
    });

    it('falls back to GTQ for an invalid display currency', async () => {
      const summary = await build().getSummary('user-1', 'not-a-code');

      expect(summary.currency).toBe('GTQ');
    });
  });
});
