import type { InterestType } from '@finance-tracker/shared';
import { buildAmortizationSchedule } from './amortization';
import {
  assertMinor,
  MAX_AMOUNT_MINOR,
  MAX_INSTALLMENTS,
  MAX_INTEREST_RATE,
  roundMinor,
} from './money';
import { addMonths, calendarToday } from './recurrence';

/** Furthest a goal is projected: a goal that takes longer counts as never reached. */
export const MAX_PROJECTION_MONTHS = 1200;

export interface GoalInput {
  currentMinor: number;
  targetMinor: number;
  monthlyContributionMinor: number;
  /** Annual fraction (0.05 = 5 %), compounded monthly. */
  annualRate?: number | undefined;
}

export interface GoalPoint {
  /** 0 is `startDate`. */
  month: number;
  date: Date;
  balanceMinor: number;
}

export interface GoalProjection {
  /** `null` when the goal is not reached within `MAX_PROJECTION_MONTHS`. */
  months: number | null;
  reachDate: Date | null;
  /** Month 0 to the month the goal is reached, or until the balance stops moving. */
  series: GoalPoint[];
}

export interface NewInstallment {
  amountMinor: number;
  numInstallments: number;
  /** Annual fraction (0.18 = 18 %). */
  interestRate?: number | undefined;
  interestType: InterestType;
}

/** Every amount is in the same currency: the caller converts first. */
export interface InstallmentContext {
  monthlyIncomeMinor: number;
  /** What this month's installments already add up to. */
  currentInstallmentsMinor: number;
  /** Active goals only. */
  goals: ReadonlyArray<GoalInput & { id: string }>;
  startDate?: Date;
}

export interface GoalDelay {
  id: string;
  monthsBefore: number | null;
  monthsAfter: number | null;
  /** `null` when the goal is not reached, before or after. */
  delayMonths: number | null;
}

export interface InstallmentSimulation {
  /**
   * The first installment, the regular one. The last one also settles what
   * rounding left over, which only shows with very long plans.
   */
  installmentMinor: number;
  totalInterestMinor: number;
  /**
   * The part of `installmentMinor` that what is saved today for the goals not
   * yet reached does not cover; 0 when it is enough.
   */
  uncoveredMinor: number;
  /** Percentage of income; `null` with no income to compare with. */
  committedBeforePercentage: number | null;
  committedAfterPercentage: number | null;
  goals: GoalDelay[];
}

function assertAmount(value: number, name: string): void {
  assertMinor(value);
  if (value < 0 || value > MAX_AMOUNT_MINOR) {
    throw new RangeError(`${name} out of range: ${value}`);
  }
}

function assertRate(rate: number): void {
  if (!(rate >= 0 && rate <= MAX_INTEREST_RATE)) {
    throw new RangeError(`Annual rate out of range: ${rate}`);
  }
}

function assertDate(date: Date): void {
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid startDate');
}

function assertGoal(goal: GoalInput): void {
  assertAmount(goal.currentMinor, 'currentMinor');
  assertAmount(goal.targetMinor, 'targetMinor');
  assertAmount(goal.monthlyContributionMinor, 'monthlyContributionMinor');
  assertRate(goal.annualRate ?? 0);
}

/** One month: interest on the opening balance, whole minor units, plus what is saved. */
function nextBalance(balance: number, annualRate: number, savedMinor: number): number {
  return balance + roundMinor((balance * annualRate) / 12) + savedMinor;
}

/** When a goal is reached saving the same amount every month. */
export function projectGoal(
  input: GoalInput & { startDate?: Date | undefined },
): GoalProjection {
  assertGoal(input);
  const startDate = input.startDate ?? calendarToday();
  assertDate(startDate);
  const rate = input.annualRate ?? 0;
  let balance = input.currentMinor;
  let month = 0;
  const series: GoalPoint[] = [{ month, date: addMonths(startDate, 0), balanceMinor: balance }];

  while (balance < input.targetMinor && month < MAX_PROJECTION_MONTHS) {
    const next = nextBalance(balance, rate, input.monthlyContributionMinor);
    // nothing saved and interest that rounds to nothing: it never moves again
    if (next === balance) break;
    balance = next;
    month += 1;
    series.push({ month, date: addMonths(startDate, month), balanceMinor: balance });
  }

  const reached = balance >= input.targetMinor;
  return {
    months: reached ? month : null,
    reachDate: reached ? addMonths(startDate, month) : null,
    series,
  };
}

/**
 * How much of `amount` each contribution gives up, in proportion to its size.
 * The shares are whole, add up to `min(amount, total)` and none exceeds its
 * contribution. BigInt: the product of two amounts does not fit in a number.
 */
function shareAmong(amount: number, contributions: readonly number[]): number[] {
  const total = contributions.reduce((sum, value) => sum + value, 0);
  if (total === 0) return contributions.map(() => 0);
  const taken = BigInt(Math.min(amount, total));
  const whole = BigInt(total);
  const half = whole / BigInt(2);

  let seen = 0;
  let given = 0;
  return contributions.map((value) => {
    seen += value;
    const upTo = Number((taken * BigInt(seen) + half) / whole);
    const share = upTo - given;
    given = upTo;
    return share;
  });
}

/**
 * Months to reach each goal while `dues[i]` is taken from the savings of month
 * `i + 1`. Only the goals still short of their target save, so only they give up.
 */
function monthsWithInstallments(
  goals: ReadonlyArray<GoalInput>,
  dues: readonly number[],
  startDate: Date,
): Array<number | null> {
  const balances = goals.map((goal) => goal.currentMinor);
  const months = goals.map((goal): number | null =>
    goal.currentMinor >= goal.targetMinor ? 0 : null,
  );

  dues.forEach((due, index) => {
    const saving = goals.map((goal, g) =>
      months[g] === null ? goal.monthlyContributionMinor : 0,
    );
    const shares = shareAmong(due, saving);
    goals.forEach((goal, g) => {
      if (months[g] !== null) return;
      balances[g] = nextBalance(balances[g]!, goal.annualRate ?? 0, saving[g]! - shares[g]!);
      if (balances[g]! >= goal.targetMinor) months[g] = index + 1;
    });
  });

  // after the last installment each goal saves in full again
  return goals.map((goal, g) => {
    if (months[g] !== null) return months[g]!;
    const rest = projectGoal({ ...goal, currentMinor: balances[g]!, startDate }).months;
    if (rest === null || dues.length + rest > MAX_PROJECTION_MONTHS) return null;
    return dues.length + rest;
  });
}

function percentageOf(amountMinor: number, incomeMinor: number): number | null {
  return incomeMinor > 0 ? Math.round((amountMinor / incomeMinor) * 10000) / 100 : null;
}

/**
 * What a new installment plan would change. Assumption: while it lasts, its
 * installments come out of what is being saved for the goals not yet reached,
 * each one giving up in proportion to its contribution. No other money is taken
 * to be free, and what exceeds all those contributions delays nothing further.
 */
export function simulateNewInstallment(
  installment: NewInstallment,
  context: InstallmentContext,
): InstallmentSimulation {
  const { amountMinor, numInstallments, interestType } = installment;
  const interestRate = installment.interestRate ?? 0;
  assertAmount(amountMinor, 'amountMinor');
  assertRate(interestRate);
  if (amountMinor === 0) throw new RangeError('amountMinor must be positive');
  if (numInstallments > MAX_INSTALLMENTS) {
    throw new RangeError(`Too many installments: ${numInstallments}`);
  }
  assertAmount(context.monthlyIncomeMinor, 'monthlyIncomeMinor');
  assertAmount(context.currentInstallmentsMinor, 'currentInstallmentsMinor');
  context.goals.forEach(assertGoal);

  const startDate = context.startDate ?? calendarToday();
  assertDate(startDate);
  // also rejects a number of installments that is not a positive integer
  const schedule = buildAmortizationSchedule(
    amountMinor,
    numInstallments,
    interestRate,
    interestType,
    startDate,
  );
  const installmentMinor = schedule[0]!.totalDueMinor;
  const monthsAfterAll = monthsWithInstallments(
    context.goals,
    schedule.map((row) => row.totalDueMinor),
    startDate,
  );

  const saved = context.goals.reduce(
    (sum, goal) =>
      goal.currentMinor < goal.targetMinor ? sum + goal.monthlyContributionMinor : sum,
    0,
  );

  const goals = context.goals.map((goal, index): GoalDelay => {
    const before = projectGoal({ ...goal, startDate }).months;
    const after = monthsAfterAll[index]!;
    return {
      id: goal.id,
      monthsBefore: before,
      monthsAfter: after,
      delayMonths: before === null || after === null ? null : after - before,
    };
  });

  return {
    installmentMinor,
    totalInterestMinor: schedule.reduce((sum, row) => sum + row.interestMinor, 0),
    uncoveredMinor: Math.max(0, installmentMinor - saved),
    committedBeforePercentage: percentageOf(
      context.currentInstallmentsMinor,
      context.monthlyIncomeMinor,
    ),
    committedAfterPercentage: percentageOf(
      context.currentInstallmentsMinor + installmentMinor,
      context.monthlyIncomeMinor,
    ),
    goals,
  };
}
