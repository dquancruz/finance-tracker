/**
 * Amounts are integers in minor units of the report's display currency.
 * An amount that cannot be converted is left out and counted in
 * `unconvertedCount` (or sent as `null`): it never counts as zero.
 */
export interface ICategorySpend {
  categoryId: string;
  categoryName: string;
  color: string;
  amountMinor: number;
  percentage: number;
}

export interface ICategoryBreakdown {
  currency: string;
  items: ICategorySpend[];
  unconvertedCount: number;
}

export interface IBudgetStatus {
  categoryId: string;
  categoryName: string;
  currency: string;
  /** `null` when the budget itself cannot be converted. */
  budgetLimitMinor: number | null;
  spentMinor: number;
  remainingMinor: number | null;
  percentage: number | null;
  /** Movements of this category missing from `spentMinor`. */
  unconvertedCount: number;
}

export interface IMonthlyTrend {
  /** `YYYY-MM`. */
  month: string;
  currency: string;
  incomeMinor: number;
  expenseMinor: number;
  /** Expense breakdown. */
  breakdown: ICategorySpend[];
  /** Movements missing from the month's income and expense. */
  unconvertedCount: number;
}

export interface IUpcomingItem {
  /** The debt or recurring rule it comes from. */
  sourceId: string;
  description: string;
  /** Name of the debt, only on installments. */
  debtName?: string;
  /** In `currency`; `null` when it cannot be converted. */
  amountMinor: number | null;
  currency: string;
  originalAmountMinor: number;
  originalCurrency: string;
  dueDate: Date;
  daysUntilDue: number;
  type: 'recurring' | 'installment';
}

/** `live`: from the source now; `stale`: its last answer, the source is failing; `fallback`: a fixed table. */
export type RatesStatus = 'live' | 'stale' | 'fallback';

export interface IRateUsed {
  from: string;
  to: string;
  /** Units of `to` for one unit of `from`. */
  rate: number;
}

export interface IRatesInfo {
  source: string;
  /** `YYYY-MM-DD`, when the source published them; `null` for the fixed table. */
  asOf: string | null;
  status: RatesStatus;
  /** One entry per foreign currency the figures needed. */
  used: IRateUsed[];
}

export interface INetWorth {
  currency: string;
  /** Accounts minus what is owed on debts. */
  totalMinor: number;
  accountsMinor: number;
  /** Principal of the unpaid installments. */
  debtsMinor: number;
  /** Accounts and debts left out for lack of a rate. */
  unconvertedCount: number;
}

/** The calendar month so far against the same days of the one before. */
export interface IMonthComparison {
  /** `YYYY-MM-DD`. */
  start: string;
  end: string;
  previousStart: string;
  previousEnd: string;
  incomeMinor: number;
  expenseMinor: number;
  previousIncomeMinor: number;
  previousExpenseMinor: number;
  /** Percentage; `null` when there was no expense before. */
  expenseChange: number | null;
  incomeChange: number | null;
  /** Movements missing from the figures of the month so far. */
  unconvertedCount: number;
  previousUnconvertedCount: number;
}

export interface IDashboardSummary {
  currency: string;
  rates: IRatesInfo;
  netWorth: INetWorth;
  month: IMonthComparison;
  categoryBreakdown: ICategorySpend[];
  budgetStatus: IBudgetStatus[];
  upcomingPayments: IUpcomingItem[];
  monthlyTrends: IMonthlyTrend[];
}
