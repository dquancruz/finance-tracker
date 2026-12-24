import { MAX_AMOUNT_MINOR } from './money';
import {
  MAX_PROJECTION_MONTHS,
  projectGoal,
  simulateNewInstallment,
  type InstallmentContext,
} from './projections';

const START = new Date('2026-01-31');
const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

describe('projectGoal', () => {
  const project = (
    currentMinor: number,
    targetMinor: number,
    monthlyContributionMinor: number,
    annualRate?: number,
  ) =>
    projectGoal({
      currentMinor,
      targetMinor,
      monthlyContributionMinor,
      annualRate,
      startDate: START,
    });

  it('saves the same amount every month with no rate', () => {
    const result = project(0, 1000, 300);
    expect(result.months).toBe(4);
    expect(result.series.map((p) => p.balanceMinor)).toEqual([0, 300, 600, 900, 1200]);
  });

  it('dates each month from the start, returning to the 31st after a short month', () => {
    const result = project(0, 300, 100);
    expect(result.series.map((p) => day(p.date))).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    expect(day(result.reachDate)).toBe('2026-04-30');
  });

  it.each([1000, 1500])('is already met with %i saved of 1000', (current) => {
    const result = project(current, 1000, 0);
    expect(result.months).toBe(0);
    expect(day(result.reachDate)).toBe('2026-01-31');
    expect(result.series).toHaveLength(1);
  });

  it('is never reached with no contribution and no rate', () => {
    const result = project(500, 1000, 0);
    expect(result).toMatchObject({ months: null, reachDate: null });
    expect(result.series).toHaveLength(1);
  });

  it('grows on interest alone with no contribution', () => {
    // 1 % a month
    const result = project(100000, 102010, 0, 0.12);
    expect(result.months).toBe(2);
    expect(result.series.map((p) => p.balanceMinor)).toEqual([100000, 101000, 102010]);
  });

  it('stops when the interest rounds to nothing', () => {
    const result = project(10, 1000, 0, 0.12);
    expect(result.months).toBeNull();
    expect(result.series).toHaveLength(1);
  });

  it('rounds the interest to whole minor units each month', () => {
    // 1005 * 1 % = 10.05, then 1015 * 1 % = 10.15
    expect(project(1005, 1025, 0, 0.12).series.map((p) => p.balanceMinor)).toEqual([
      1005, 1015, 1025,
    ]);
    // half a unit goes up
    expect(project(50, 51, 0, 0.12).series.map((p) => p.balanceMinor)).toEqual([50, 51]);
  });

  it('gives up after the longest projection', () => {
    const result = project(0, MAX_AMOUNT_MINOR, 1);
    expect(result.months).toBeNull();
    expect(result.series).toHaveLength(MAX_PROJECTION_MONTHS + 1);
  });

  it('starts today when no date is given', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-03-10T23:00:00-06:00'));
    const result = projectGoal({ currentMinor: 0, targetMinor: 1, monthlyContributionMinor: 1 });
    jest.useRealTimers();
    expect(day(result.reachDate)).toBe('2026-04-10');
  });

  it.each([
    [1.5, 1000, 100, 0],
    [-1, 1000, 100, 0],
    [0, -1, 100, 0],
    [0, 1000, -100, 0],
    [0, MAX_AMOUNT_MINOR + 1, 100, 0],
    [0, 1000, 100, -0.1],
    [0, 1000, 100, 11],
    [0, 1000, 100, NaN],
  ])('rejects %d, %d, %d at %d', (current, target, contribution, rate) => {
    expect(() => project(current, target, contribution, rate)).toThrow(RangeError);
  });
});

describe('simulateNewInstallment', () => {
  const goal = (id: string, monthlyContributionMinor: number, targetMinor = 6000) => ({
    id,
    currentMinor: 0,
    targetMinor,
    monthlyContributionMinor,
  });
  const context = (patch: Partial<InstallmentContext> = {}): InstallmentContext => ({
    monthlyIncomeMinor: 10000,
    currentInstallmentsMinor: 2000,
    goals: [],
    startDate: START,
    ...patch,
  });
  const plan = (amountMinor: number, numInstallments: number) => ({
    amountMinor,
    numInstallments,
    interestType: 'none' as const,
  });

  it('gives the installment and the share of income before and after', () => {
    expect(simulateNewInstallment(plan(10000, 3), context())).toEqual({
      installmentMinor: 3333,
      totalInterestMinor: 0,
      uncoveredMinor: 3333,
      committedBeforePercentage: 20,
      committedAfterPercentage: 53.33,
      goals: [],
    });
  });

  it('has no share of income with no income', () => {
    const result = simulateNewInstallment(plan(10000, 4), context({ monthlyIncomeMinor: 0 }));
    expect(result.committedBeforePercentage).toBeNull();
    expect(result.committedAfterPercentage).toBeNull();
    expect(result.installmentMinor).toBe(2500);
  });

  it.each([
    ['simple', 12000, 9333],
    ['compound', 6619, 8885],
  ] as const)('adds %s interest', (interestType, totalInterestMinor, installmentMinor) => {
    const result = simulateNewInstallment(
      { amountMinor: 100000, numInstallments: 12, interestRate: 0.12, interestType },
      context(),
    );
    expect(result).toMatchObject({ totalInterestMinor, installmentMinor });
  });

  it('delays a goal by the interest too', () => {
    // 4 installments of 700, not of 500: 300 saved a month, then 5 months more
    const result = simulateNewInstallment(
      { amountMinor: 2000, numInstallments: 4, interestRate: 1.2, interestType: 'simple' },
      context({ goals: [goal('a', 1000)] }),
    );
    expect(result.goals[0]).toMatchObject({ monthsAfter: 9, delayMonths: 3 });
  });

  it('takes nothing from a goal that is already met', () => {
    const met = { ...goal('met', 1000), currentMinor: 6000 };
    const result = simulateNewInstallment(
      plan(4000, 4),
      context({ goals: [met, goal('b', 1000)] }),
    );
    expect(result.goals.map((g) => g.delayMonths)).toEqual([0, 4]);
  });

  it('moves the whole installment to the goals still saving once one is reached', () => {
    // 500 each for 4 months reaches "short"; "long" then gives up 1000 a month
    const result = simulateNewInstallment(
      plan(12000, 12),
      context({ goals: [goal('short', 1000, 2000), goal('long', 1000, 24000)] }),
    );
    expect(result.goals).toEqual([
      { id: 'short', monthsBefore: 2, monthsAfter: 4, delayMonths: 2 },
      { id: 'long', monthsBefore: 24, monthsAfter: 34, delayMonths: 10 },
    ]);
  });

  it('counts a goal reached while the installments last', () => {
    const result = simulateNewInstallment(
      plan(2000, 4),
      context({ goals: [goal('a', 1000, 1000)] }),
    );
    expect(result.goals[0]).toMatchObject({ monthsBefore: 1, monthsAfter: 2 });
  });

  it('rejects an invalid start date', () => {
    const startDate = new Date('x');
    expect(() => simulateNewInstallment(plan(1000, 2), context({ startDate }))).toThrow(RangeError);
    expect(() =>
      projectGoal({ currentMinor: 0, targetMinor: 1, monthlyContributionMinor: 1, startDate }),
    ).toThrow(RangeError);
  });

  it.each([
    ['less than', 800, 0],
    ['equal to', 1000, 0],
    ['more than', 1300, 300],
  ])('leaves uncovered what an installment %s the savings lacks', (_, installment, uncovered) => {
    // the goal already met saves nothing that could cover it
    const goals = [goal('a', 600), goal('b', 400), { ...goal('met', 500), currentMinor: 6000 }];
    const result = simulateNewInstallment(plan(installment * 2, 2), context({ goals }));
    expect(result.uncoveredMinor).toBe(uncovered);
  });

  it('leaves the whole installment uncovered with no goals', () => {
    expect(simulateNewInstallment(plan(2000, 4), context()).uncoveredMinor).toBe(500);
  });

  it('delays a goal by what the installments take from it', () => {
    // 6 months before; 500 of 1000 is taken for 4 months
    const result = simulateNewInstallment(plan(2000, 4), context({ goals: [goal('a', 1000)] }));
    expect(result.goals).toEqual([
      { id: 'a', monthsBefore: 6, monthsAfter: 8, delayMonths: 2 },
    ]);
  });

  it('shares the installment among the goals by contribution', () => {
    // 300 from a and 100 from b, for 4 months
    const result = simulateNewInstallment(
      plan(1600, 4),
      context({ goals: [goal('a', 900), goal('b', 300, 1800)] }),
    );
    expect(result.goals).toEqual([
      { id: 'a', monthsBefore: 7, monthsAfter: 8, delayMonths: 1 },
      { id: 'b', monthsBefore: 6, monthsAfter: 8, delayMonths: 2 },
    ]);
  });

  it('takes no more than all the contributions', () => {
    // nothing is saved for 2 months, however large the installment
    const result = simulateNewInstallment(
      plan(1_000_000, 2),
      context({ goals: [goal('a', 1000)] }),
    );
    expect(result.goals[0]).toMatchObject({ monthsAfter: 8, delayMonths: 2 });
  });

  it('shares units that do not divide evenly without losing any', () => {
    // 100 among 3 equal goals: 33, 34 and 33 given up
    const goals = ['a', 'b', 'c'].map((id) => goal(id, 100, 67));
    const result = simulateNewInstallment(plan(100, 1), context({ goals }));
    expect(result.goals.map((g) => g.delayMonths)).toEqual([0, 1, 0]);
  });

  it('does not delay a goal that is met or gets no contribution', () => {
    const result = simulateNewInstallment(
      plan(2000, 4),
      context({
        goals: [{ ...goal('met', 500), currentMinor: 6000 }, goal('idle', 0)],
      }),
    );
    expect(result.goals).toEqual([
      { id: 'met', monthsBefore: 0, monthsAfter: 0, delayMonths: 0 },
      { id: 'idle', monthsBefore: null, monthsAfter: null, delayMonths: null },
    ]);
  });

  it('has no delay when the installments push a goal past the horizon', () => {
    const goals = [goal('far', 1, MAX_PROJECTION_MONTHS)];
    const result = simulateNewInstallment(plan(10, 10), context({ goals }));
    expect(result.goals[0]).toEqual({
      id: 'far',
      monthsBefore: MAX_PROJECTION_MONTHS,
      monthsAfter: null,
      delayMonths: null,
    });
  });

  it('stays exact with the largest amounts', () => {
    const goals = [goal('a', MAX_AMOUNT_MINOR, MAX_AMOUNT_MINOR), goal('b', 1, 1)];
    const result = simulateNewInstallment(plan(MAX_AMOUNT_MINOR, 1), context({ goals }));
    expect(result.goals.map((g) => g.delayMonths)).toEqual([1, 1]);
  });

  it.each([
    [0, 3],
    [-100, 3],
    [10.5, 3],
    [1000, 0],
    [1000, 2.5],
    [1000, 601],
  ])('rejects an amount of %d in %d installments', (amount, installments) => {
    expect(() => simulateNewInstallment(plan(amount, installments), context())).toThrow(
      RangeError,
    );
  });

  it('rejects a bad context', () => {
    for (const patch of [
      { monthlyIncomeMinor: -1 },
      { currentInstallmentsMinor: 0.5 },
      { goals: [goal('a', -1)] },
    ]) {
      expect(() => simulateNewInstallment(plan(1000, 2), context(patch))).toThrow(RangeError);
    }
  });
});
