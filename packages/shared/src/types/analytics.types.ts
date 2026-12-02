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
  /** Expenses of this category missing from `spentMinor`. */
  unconvertedCount: number;
}

export interface IMonthlyTrend {
  month: string;
  currency: string;
  totalMinor: number;
  breakdown: ICategorySpend[];
  unconvertedCount: number;
}

export interface IUpcomingItem {
  expenseId: string;
  description: string;
  /** In `currency`; `null` when it cannot be converted. */
  amountMinor: number | null;
  currency: string;
  originalAmountMinor: number;
  originalCurrency: string;
  dueDate: Date;
  daysUntilDue: number;
  type: 'recurring' | 'installment';
}

export interface IDashboardSummary {
  currency: string;
  totalThisMonthMinor: number;
  totalLastMonthMinor: number;
  monthOverMonthChange: number;
  /** Expenses missing from this month's and last month's totals. */
  unconvertedThisMonth: number;
  unconvertedLastMonth: number;
  categoryBreakdown: ICategorySpend[];
  budgetStatus: IBudgetStatus[];
  upcomingPayments: IUpcomingItem[];
  monthlyTrends: IMonthlyTrend[];
}
