import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { AnalyticsService } from './analytics.service';
import { CategoriesService } from '../categories/categories.service';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { Expense } from '../expenses/schemas/expense.schema';

function buildCategory(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => 'cat-1' },
    name: 'Food & Dining',
    color: '#EF4444',
    budgetLimitMinor: undefined,
    budgetPeriod: undefined,
    ...overrides,
  };
}

function mockExpenseFind(
  expenseModelMock: { find: jest.Mock },
  expenses: Array<{
    categoryId: string;
    amountMinor: number;
    currency?: string;
  }>,
) {
  expenseModelMock.find.mockReturnValue({
    select: jest.fn().mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(expenses),
      }),
    }),
    exec: jest.fn().mockResolvedValue([]),
  });
}

function mockEmptyExpenseQueries(expenseModelMock: { find: jest.Mock }) {
  mockExpenseFind(expenseModelMock, []);
}

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let expenseModelMock: {
    find: jest.Mock;
  };
  let categoriesServiceMock: { findAllForUser: jest.Mock };
  let exchangeRatesServiceMock: { getRates: jest.Mock };

  beforeEach(async () => {
    expenseModelMock = {
      find: jest.fn(),
    };
    categoriesServiceMock = {
      findAllForUser: jest.fn().mockResolvedValue([buildCategory()]),
    };
    exchangeRatesServiceMock = {
      getRates: jest.fn().mockResolvedValue({ USD: 1, GTQ: 7.63, EUR: 0.86 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: getModelToken(Expense.name), useValue: expenseModelMock },
        { provide: CategoriesService, useValue: categoriesServiceMock },
        { provide: ExchangeRatesService, useValue: exchangeRatesServiceMock },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);

    jest.useFakeTimers().setSystemTime(new Date('2026-01-15T18:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('getCategoryBreakdown', () => {
    it('maps category name/color and computes percentages of the total', async () => {
      mockExpenseFind(expenseModelMock, [
        { categoryId: 'cat-1', amountMinor: 75, currency: 'USD' },
        { categoryId: 'unknown-cat', amountMinor: 25, currency: 'USD' },
      ]);

      const result = await service.getCategoryBreakdown('user-1', {
        displayCurrency: 'USD',
      });

      expect(result.items).toEqual([
        {
          categoryId: 'cat-1',
          categoryName: 'Food & Dining',
          color: '#EF4444',
          amountMinor: 75,
          percentage: 75,
        },
        {
          categoryId: 'unknown-cat',
          categoryName: 'Uncategorized',
          color: '#6B7280',
          amountMinor: 25,
          percentage: 25,
        },
      ]);
    });

    it('converts foreign-currency expenses into the display currency', async () => {
      mockExpenseFind(expenseModelMock, [
        { categoryId: 'cat-1', amountMinor: 100, currency: 'USD' },
        { categoryId: 'cat-1', amountMinor: 763, currency: 'GTQ' },
      ]);

      const result = await service.getCategoryBreakdown('user-1', {
        displayCurrency: 'GTQ',
      });

      expect(result.items[0].amountMinor).toBe(1526);
      expect(result.items[0].percentage).toBe(100);
    });

    it('adds integers using the decimals of each currency', async () => {
      exchangeRatesServiceMock.getRates.mockResolvedValue({
        USD: 1,
        JPY: 149,
        KWD: 0.307,
      });
      mockExpenseFind(expenseModelMock, [
        { categoryId: 'cat-1', amountMinor: 1490, currency: 'JPY' },
        { categoryId: 'cat-1', amountMinor: 1, currency: 'KWD' },
      ]);

      const result = await service.getCategoryBreakdown('user-1', {
        displayCurrency: 'KWD',
      });

      expect(result.currency).toBe('KWD');
      expect(result.items[0]?.amountMinor).toBe(3071);
      expect(result.unconvertedCount).toBe(0);
    });

    it('leaves out and counts what cannot be converted', async () => {
      mockExpenseFind(expenseModelMock, [
        { categoryId: 'cat-1', amountMinor: 500, currency: 'XYZ' },
        { categoryId: 'cat-2', amountMinor: 700, currency: 'XYZ' },
        { categoryId: 'cat-1', amountMinor: 1000, currency: 'USD' },
        // not migrated: no amountMinor at all
        {
          categoryId: 'cat-1',
          amountMinor: undefined as unknown as number,
          currency: 'USD',
        },
      ]);

      const result = await service.getCategoryBreakdown('user-1', {
        displayCurrency: 'USD',
      });

      expect(result.items).toEqual([
        expect.objectContaining({ categoryId: 'cat-1', amountMinor: 1000 }),
      ]);
      expect(result.unconvertedCount).toBe(3);
    });

    it('returns an empty array when there is no spend', async () => {
      mockExpenseFind(expenseModelMock, []);

      const result = await service.getCategoryBreakdown('user-1', {
        year: 2026,
        month: 1,
      });

      expect(result.items).toEqual([]);
    });
  });

  describe('getBudgetStatus', () => {
    it('returns nothing when no category has a budget limit', async () => {
      const result = await service.getBudgetStatus('user-1');
      expect(result).toEqual([]);
      expect(expenseModelMock.find).not.toHaveBeenCalled();
    });

    it('computes spent/remaining/percentage for monthly-budgeted categories', async () => {
      categoriesServiceMock.findAllForUser.mockResolvedValue([
        buildCategory({
          budgetLimitMinor: 200,
          budgetCurrency: 'USD',
          budgetPeriod: 'monthly',
        }),
      ]);
      mockExpenseFind(expenseModelMock, [
        { categoryId: 'cat-1', amountMinor: 150, currency: 'USD' },
      ]);

      const result = await service.getBudgetStatus('user-1', undefined, 'USD');

      expect(result).toEqual([
        {
          categoryId: 'cat-1',
          categoryName: 'Food & Dining',
          currency: 'USD',
          budgetLimitMinor: 200,
          spentMinor: 150,
          remainingMinor: 50,
          percentage: 75,
          unconvertedCount: 0,
        },
      ]);
    });

    it('reads from the yearly aggregate when budgetPeriod is yearly', async () => {
      categoriesServiceMock.findAllForUser.mockResolvedValue([
        buildCategory({
          budgetLimitMinor: 1200,
          budgetCurrency: 'USD',
          budgetPeriod: 'yearly',
        }),
      ]);
      expenseModelMock.find
        .mockReturnValueOnce({
          select: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue([]),
            }),
          }),
        })
        .mockReturnValueOnce({
          select: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest
                .fn()
                .mockResolvedValue([
                  { categoryId: 'cat-1', amountMinor: 1300, currency: 'USD' },
                ]),
            }),
          }),
        });

      const result = await service.getBudgetStatus('user-1', undefined, 'USD');

      expect(result[0].spentMinor).toBe(1300);
      expect(result[0].remainingMinor).toBe(-100);
      expect(result[0].percentage).toBeCloseTo(108.33, 1);
    });

    it('converts budget limits into the display currency', async () => {
      categoriesServiceMock.findAllForUser.mockResolvedValue([
        buildCategory({
          budgetLimitMinor: 100,
          budgetPeriod: 'monthly',
          budgetCurrency: 'USD',
        }),
      ]);
      mockExpenseFind(expenseModelMock, [
        { categoryId: 'cat-1', amountMinor: 763, currency: 'GTQ' },
      ]);

      const result = await service.getBudgetStatus('user-1', undefined, 'GTQ');

      expect(result[0].budgetLimitMinor).toBe(763);
      expect(result[0].spentMinor).toBe(763);
      expect(result[0].remainingMinor).toBe(0);
      expect(result[0].percentage).toBe(100);
    });
  });

  describe('getUpcomingPayments', () => {
    it('combines recurring and unpaid installment rows, sorted by due date', async () => {
      expenseModelMock.find
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue([
            {
              _id: { toString: () => 'exp-recurring' },
              description: 'Netflix',
              amountMinor: 15,
              currency: 'USD',
              nextDueDate: new Date('2026-01-20'),
            },
          ]),
        })
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue([
            {
              _id: { toString: () => 'exp-installment' },
              description: 'Laptop',
              currency: 'USD',
              paymentSchedule: [
                {
                  installmentNumber: 1,
                  dueDate: new Date('2026-01-18'),
                  totalDueMinor: 100,
                  paidAt: undefined,
                },
                {
                  installmentNumber: 2,
                  dueDate: new Date('2026-02-18'),
                  totalDueMinor: 100,
                  paidAt: undefined,
                },
                {
                  installmentNumber: 3,
                  dueDate: new Date('2026-01-10'),
                  totalDueMinor: 100,
                  paidAt: new Date('2026-01-10'),
                },
              ],
            },
          ]),
        });

      const result = await service.getUpcomingPayments('user-1', 30, 'USD');

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        expenseId: 'exp-installment',
        description: 'Laptop (#1)',
        amountMinor: 100,
        currency: 'USD',
        type: 'installment',
      });
      expect(result[1]).toMatchObject({
        expenseId: 'exp-recurring',
        description: 'Netflix',
        amountMinor: 15,
        currency: 'USD',
        type: 'recurring',
      });
    });
  });

  describe('amounts that cannot be converted', () => {
    it('reports a budget it cannot compare as unknown, not zero', async () => {
      categoriesServiceMock.findAllForUser.mockResolvedValue([
        buildCategory({ budgetLimitMinor: 100, budgetCurrency: 'XYZ' }),
      ]);
      mockExpenseFind(expenseModelMock, [
        { categoryId: 'cat-1', amountMinor: 50, currency: 'XYZ' },
        { categoryId: 'cat-1', amountMinor: 70, currency: 'USD' },
      ]);

      const [status] = await service.getBudgetStatus(
        'user-1',
        undefined,
        'USD',
      );

      expect(status).toMatchObject({
        budgetLimitMinor: null,
        remainingMinor: null,
        percentage: null,
        spentMinor: 70,
        unconvertedCount: 1,
      });
    });

    it('keeps an upcoming payment with a null amount and its original', async () => {
      expenseModelMock.find
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue([
            {
              _id: { toString: () => 'exp-1' },
              amountMinor: 900,
              currency: 'XYZ',
              nextDueDate: new Date('2026-01-20'),
            },
          ]),
        })
        .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue([]) });

      const [item] = await service.getUpcomingPayments('user-1', 30, 'USD');

      expect(item).toMatchObject({
        amountMinor: null,
        originalAmountMinor: 900,
        originalCurrency: 'XYZ',
      });
    });

    it('counts them in the summary totals', async () => {
      mockExpenseFind(expenseModelMock, [
        { categoryId: 'cat-1', amountMinor: 900, currency: 'XYZ' },
      ]);

      const result = await service.getSummary('user-1', 'USD');

      expect(result.unconvertedThisMonth).toBe(1);
      expect(result.unconvertedLastMonth).toBe(1);
      expect(result.monthlyTrends[0]?.unconvertedCount).toBe(1);
      expect(result.totalThisMonthMinor).toBe(0);
    });
  });

  describe('upcoming payments in another currency', () => {
    it('converts recurring and installment amounts and keeps the originals', async () => {
      exchangeRatesServiceMock.getRates.mockResolvedValue({
        USD: 1,
        JPY: 150,
        KWD: 0.3,
      });
      const due = new Date('2026-01-20');
      const row = { dueDate: due, totalDueMinor: 300 };
      expenseModelMock.find
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue([
            {
              _id: { toString: () => 'jpy' },
              amountMinor: 1500,
              currency: 'JPY',
              nextDueDate: due,
            },
          ]),
        })
        .mockReturnValueOnce({
          exec: jest.fn().mockResolvedValue([
            {
              _id: { toString: () => 'kwd' },
              currency: 'KWD',
              paymentSchedule: [{ ...row, installmentNumber: 1 }],
            },
            {
              _id: { toString: () => 'xyz' },
              currency: 'XYZ',
              paymentSchedule: [{ ...row, installmentNumber: 1 }],
            },
          ]),
        });

      const result = await service.getUpcomingPayments('user-1', 30, 'USD');
      const byId = Object.fromEntries(result.map((i) => [i.expenseId, i]));

      // ¥1500 at 150 per dollar is $10.00
      expect(byId.jpy).toMatchObject({
        amountMinor: 1000,
        originalAmountMinor: 1500,
        originalCurrency: 'JPY',
      });
      // KWD 0.300 at 0.3 per dollar is $1.00
      expect(byId.kwd).toMatchObject({
        amountMinor: 100,
        originalAmountMinor: 300,
        originalCurrency: 'KWD',
      });
      expect(byId.xyz).toMatchObject({
        amountMinor: null,
        originalAmountMinor: 300,
      });
    });
  });

  describe('getSummary', () => {
    it('computes month-over-month change and assembles every widget', async () => {
      categoriesServiceMock.findAllForUser.mockResolvedValue([
        buildCategory({
          budgetLimitMinor: 200,
          budgetCurrency: 'USD',
          budgetPeriod: 'monthly',
        }),
      ]);
      mockEmptyExpenseQueries(expenseModelMock);

      const result = await service.getSummary('user-1', 'USD');

      expect(result.totalThisMonthMinor).toBe(0);
      expect(result.totalLastMonthMinor).toBe(0);
      expect(result.monthOverMonthChange).toBe(0);
      expect(result.monthlyTrends).toHaveLength(6);
      expect(result.upcomingPayments).toEqual([]);
      expect(result.budgetStatus).toHaveLength(1);
    });

    it('reports a 100% increase when last month had no spend at all', async () => {
      let selectCalls = 0;
      expenseModelMock.find.mockImplementation(() => ({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockImplementation(() => {
              selectCalls += 1;
              if (selectCalls === 1) {
                return Promise.resolve([
                  { categoryId: 'cat-1', amountMinor: 50, currency: 'USD' },
                ]);
              }
              return Promise.resolve([]);
            }),
          }),
        }),
        exec: jest.fn().mockResolvedValue([]),
      }));

      const result = await service.getSummary('user-1', 'USD');

      expect(result.totalThisMonthMinor).toBe(50);
      expect(result.totalLastMonthMinor).toBe(0);
      expect(result.monthOverMonthChange).toBe(100);
    });
  });
  describe('calendar months on a server behind UTC', () => {
    // Stored as UTC midnight, the way the API saves "2026-02-01"
    const expense = (date: string, amountMinor: number) => ({
      categoryId: 'cat-1',
      amountMinor,
      currency: 'USD',
      date: new Date(date),
    });
    const stored = [
      expense('2025-12-31', 1),
      expense('2026-01-01', 20),
      expense('2026-01-31', 300),
      expense('2026-02-01', 4000),
    ];

    beforeEach(() => {
      // Honour the date filter of the query
      expenseModelMock.find.mockImplementation(
        (filter: { date?: { $gte: Date; $lt: Date } }) => {
          const found = stored.filter(
            (e) =>
              filter.date &&
              e.date >= filter.date.$gte &&
              e.date < filter.date.$lt,
          );
          return {
            select: () => ({
              lean: () => ({ exec: () => Promise.resolve(found) }),
            }),
            exec: () => Promise.resolve([]),
          };
        },
      );
    });

    it('counts the 1st in its own month', async () => {
      const result = await service.getSummary('user-1', 'USD');

      expect(result.totalThisMonthMinor).toBe(320);
      expect(result.totalLastMonthMinor).toBe(1);
      expect(
        result.monthlyTrends.slice(-2).map((t) => [t.month, t.totalMinor]),
      ).toEqual([
        ['2025-12', 1],
        ['2026-01', 320],
      ]);
    });

    it('does the same for a requested month and for budgets', async () => {
      categoriesServiceMock.findAllForUser.mockResolvedValue([
        buildCategory({ budgetLimitMinor: 1000, budgetCurrency: 'USD' }),
      ]);

      const breakdown = await service.getCategoryBreakdown('user-1', {
        year: 2026,
        month: 2,
        displayCurrency: 'USD',
      });
      const [budget] = await service.getBudgetStatus(
        'user-1',
        undefined,
        'USD',
      );

      expect(breakdown.items[0]?.amountMinor).toBe(4000);
      expect(budget?.spentMinor).toBe(320);
    });

    it('bounds a yearly budget by the 1st of January', async () => {
      stored.push(expense('2027-01-01', 50000));
      categoriesServiceMock.findAllForUser.mockResolvedValue([
        buildCategory({
          budgetLimitMinor: 100000,
          budgetCurrency: 'USD',
          budgetPeriod: 'yearly',
        }),
      ]);

      const [budget] = await service.getBudgetStatus(
        'user-1',
        undefined,
        'USD',
      );
      stored.pop();

      // 2026 only: neither 2025-12-31 nor 2027-01-01
      expect(budget?.spentMinor).toBe(4320);
    });

    it('keeps the upcoming window to whole calendar days', async () => {
      // 20:00 on Nov 30 in Guatemala
      jest.setSystemTime(new Date('2026-12-01T02:00:00Z'));
      const row = (n: number, date: string) => ({
        installmentNumber: n,
        dueDate: new Date(date),
        totalDueMinor: 100,
      });
      expenseModelMock.find
        .mockReset()
        .mockReturnValueOnce({ exec: () => Promise.resolve([]) })
        .mockReturnValueOnce({
          exec: () =>
            Promise.resolve([
              {
                _id: { toString: () => 'plan' },
                currency: 'USD',
                paymentSchedule: [row(1, '2026-12-03'), row(2, '2026-12-04')],
              },
            ]),
        });

      const result = await service.getUpcomingPayments('user-1', 3, 'USD');

      expect(result.map((i) => i.daysUntilDue)).toEqual([3]);
      expect(expenseModelMock.find).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          nextDueDate: { $lte: new Date('2026-12-03T23:59:59.999Z') },
        }),
      );
    });

    it('stays in the month of the server clock on its last evening', async () => {
      // 20:00 on Jan 31 in Guatemala, already February in UTC
      jest.setSystemTime(new Date('2026-02-01T02:00:00Z'));

      categoriesServiceMock.findAllForUser.mockResolvedValue([
        buildCategory({ budgetLimitMinor: 1000, budgetCurrency: 'USD' }),
      ]);

      const result = await service.getSummary('user-1', 'USD');

      expect(result.totalThisMonthMinor).toBe(320);
      expect(result.monthlyTrends.at(-1)?.month).toBe('2026-01');
      expect(result.budgetStatus[0]?.spentMinor).toBe(320);
    });
  });
});
