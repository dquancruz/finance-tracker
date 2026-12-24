export interface ISimulatedGoal {
  id: string;
  name: string;
  monthsBefore: number | null;
  monthsAfter: number | null;
  /** `null` when the goal is not reached, before or after. */
  delayMonths: number | null;
}

/**
 * What a new installment plan would change. Every amount is in the minor units
 * of `currency`. What cannot be converted is left out and counted.
 */
export interface IInstallmentSimulation {
  currency: string;
  installmentMinor: number;
  totalInterestMinor: number;
  /** The part of the installment that the goals' contributions do not cover. */
  uncoveredMinor: number;
  /** As in the debt summary. */
  averageMonthlyIncomeMinor: number;
  /** Installments of the current debts due this calendar month. */
  currentInstallmentsMinor: number;
  /** Percentages of the average income; `null` without income. */
  committedBeforePercentage: number | null;
  committedAfterPercentage: number | null;
  /** Active goals only. */
  goals: ISimulatedGoal[];
  unconvertedDebts: number;
  unconvertedIncome: number;
  unconvertedGoals: number;
}
