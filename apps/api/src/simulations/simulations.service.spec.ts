import { BadRequestException } from '@nestjs/common';
import { DebtSummaryService } from '../debts/debt-summary.service';
import { SimulationsService } from './simulations.service';

const day = (date: string) => new Date(date);

describe('SimulationsService', () => {
  // only `find`: any write would fail the test
  const goals = { find: jest.fn() };
  const debts = { find: jest.fn() };
  const transactions = { find: jest.fn() };
  const rates = { getRates: jest.fn().mockResolvedValue({ GTQ: 8 }) };
  const service = new SimulationsService(
    goals as never,
    new DebtSummaryService(
      debts as never,
      transactions as never,
      rates as never,
    ),
    rates as never,
  );
  const query = (result: object[]) => ({
    exec: () => Promise.resolve(result),
  });
  const data = (g: object[] = [], d: object[] = [], t: object[] = []) => {
    goals.find.mockReturnValue({ sort: () => query(g) });
    debts.find.mockReturnValue(query(d));
    transactions.find.mockReturnValue(query(t));
  };
  const goal = (id: string, fields: object = {}) => ({
    _id: id,
    name: `Goal ${id}`,
    currency: 'GTQ',
    currentMinor: 0,
    targetMinor: 1200,
    monthlyContributionMinor: 200,
    ...fields,
  });
  // 100 a month for 12 months
  const dto = { amountMinor: 1200, numInstallments: 12 };

  beforeEach(() => {
    jest.useFakeTimers({ now: day('2026-01-15T18:00:00Z') });
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  it('compares with the income and installments of the debt summary', async () => {
    data(
      [goal('a')],
      [
        {
          currency: 'GTQ',
          schedule: [
            {
              dueDate: day('2026-01-20'),
              principalMinor: 300,
              totalDueMinor: 300,
            },
          ],
        },
      ],
      [{ amountMinor: 3000, currency: 'GTQ' }],
    );

    await expect(service.installment('ana', dto)).resolves.toEqual({
      currency: 'GTQ',
      installmentMinor: 100,
      totalInterestMinor: 0,
      uncoveredMinor: 0,
      averageMonthlyIncomeMinor: 1000,
      currentInstallmentsMinor: 300,
      committedBeforePercentage: 30,
      committedAfterPercentage: 40,
      goals: [
        {
          id: 'a',
          name: 'Goal a',
          monthsBefore: 6,
          monthsAfter: 12,
          delayMonths: 6,
        },
      ],
      unconvertedDebts: 0,
      unconvertedIncome: 0,
      unconvertedGoals: 0,
    });
    expect(goals.find).toHaveBeenCalledWith({
      userId: 'ana',
      deletedAt: { $exists: false },
      status: 'active',
    });
  });

  it('has no percentages without income', async () => {
    data();

    await expect(service.installment('ana', dto)).resolves.toMatchObject({
      averageMonthlyIncomeMinor: 0,
      committedBeforePercentage: null,
      committedAfterPercentage: null,
      goals: [],
    });
  });

  it('leaves a goal that saves nothing as never reached', async () => {
    data([goal('a', { monthlyContributionMinor: 0 })]);

    await expect(service.installment('ana', dto)).resolves.toMatchObject({
      uncoveredMinor: 100,
      goals: [{ monthsBefore: null, monthsAfter: null, delayMonths: null }],
    });
  });

  it('converts to the currency of the simulation and counts what it cannot', async () => {
    data(
      [
        goal('usd', {
          currency: 'USD',
          targetMinor: 150,
          monthlyContributionMinor: 25,
        }),
        goal('unknown', { currency: 'XXX' }),
        // eight times this is more than can be projected
        goal('huge', { currency: 'USD', targetMinor: 1_000_000_000_000 }),
      ],
      [{ currency: 'XXX', schedule: [] }],
      [
        { amountMinor: 750, currency: 'USD' },
        { amountMinor: 10, currency: 'XXX' },
      ],
    );

    const result = await service.installment('ana', dto);

    expect(result).toMatchObject({
      averageMonthlyIncomeMinor: 2000,
      unconvertedDebts: 1,
      unconvertedIncome: 1,
      unconvertedGoals: 2,
    });
    // US$1.50 and US$0.25 are Q12.00 and Q2.00
    expect(result.goals).toEqual([
      expect.objectContaining({ id: 'usd', monthsBefore: 6, monthsAfter: 12 }),
    ]);
  });

  it.each([
    ['interest without a rate', { interestType: 'simple' as const }],
    ['a rate without interest', { interestRate: 0.18 }],
    ['installments of nothing', { amountMinor: 1 }],
  ])('rejects %s', async (_, extra) => {
    data();

    await expect(
      service.installment('ana', { ...dto, ...extra }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects an income past what can be projected', async () => {
    data([], [], [{ amountMinor: 4_000_000_000_000, currency: 'GTQ' }]);

    await expect(service.installment('ana', dto)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('needs no rate for what is already in the currency asked for', async () => {
    data([goal('hnl', { currency: 'HNL' }), goal('gtq')]);

    await expect(
      service.installment('ana', { ...dto, currency: 'HNL' }),
    ).resolves.toMatchObject({
      goals: [{ id: 'hnl', monthsBefore: 6, monthsAfter: 12 }],
      unconvertedGoals: 1,
    });
  });

  it('counts the months of a foreign goal as its own projection does', async () => {
    rates.getRates.mockResolvedValueOnce({ GTQ: 7.63 });
    rates.getRates.mockResolvedValueOnce({ GTQ: 7.63 });
    data([
      goal('usd', {
        currency: 'USD',
        targetMinor: 120024,
        monthlyContributionMinor: 10002,
      }),
    ]);

    const { goals: result } = await service.installment('ana', dto);

    expect(result[0].monthsBefore).toBe(12);
    expect(result[0].monthsAfter).toBe(12 + result[0].delayMonths!);
  });

  it('leaves out a goal whose amounts round away when converted', async () => {
    rates.getRates.mockResolvedValueOnce({ GTQ: 8, VND: 25000 });
    rates.getRates.mockResolvedValueOnce({ GTQ: 8, VND: 25000 });
    data([goal('vnd', { currency: 'VND', targetMinor: 1 })]);

    await expect(service.installment('ana', dto)).resolves.toMatchObject({
      goals: [],
      unconvertedGoals: 1,
    });
  });
});
