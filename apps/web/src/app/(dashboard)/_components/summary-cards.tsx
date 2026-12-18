'use client';

import type { IDashboardSummary } from '@finance-tracker/shared';
import { formatCurrency } from '@/lib/format';
import { formatDayRange, formatPercentageChange } from '@/lib/analytics-format';

interface SummaryCardsProps {
  summary: IDashboardSummary;
}

function SummaryCard({
  title,
  description,
  value,
  valueClassName = 'text-zinc-900 dark:text-zinc-50',
}: {
  title: string;
  description: string;
  value: React.ReactNode;
  valueClassName?: string;
}) {
  return (
    <article
      aria-label={title}
      className='rounded-xl border border-zinc-200 bg-surface p-6 shadow-sm dark:border-zinc-800'
    >
      <p className='text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400'>
        {title}
      </p>
      <p className={`mt-3 text-2xl font-semibold tabular-nums ${valueClassName}`}>{value}</p>
      <p className='mt-2 text-xs text-zinc-500 dark:text-zinc-400'>{description}</p>
    </article>
  );
}

export function SummaryCards({ summary }: SummaryCardsProps) {
  // A budget that cannot be converted is neither over nor on track
  const comparable = summary.budgetStatus.filter((b) => b.percentage !== null);
  const overBudgetCount = comparable.filter((b) => (b.percentage ?? 0) >= 100).length;
  const notComparable = summary.budgetStatus.length - comparable.length;
  const partial = comparable.filter((b) => b.unconvertedCount > 0).length;
  const { month, netWorth, currency } = summary;
  const previous = formatDayRange(month.previousStart, month.previousEnd);
  const excluded =
    month.unconvertedCount > 0
      ? ` · excludes ${month.unconvertedCount} that could not be converted`
      : '';

  return (
    <section aria-label='Financial summary'>
      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <SummaryCard
          title='Net Worth'
          description={
            netWorth.unconvertedCount > 0
              ? `Excludes ${netWorth.unconvertedCount} account(s) or debt(s) that could not be converted`
              : `${formatCurrency(netWorth.accountsMinor, currency)} in accounts − ${formatCurrency(netWorth.debtsMinor, currency)} owed on debts`
          }
          value={formatCurrency(netWorth.totalMinor, currency)}
          valueClassName={
            netWorth.totalMinor < 0
              ? 'text-red-600 dark:text-red-400'
              : 'text-zinc-900 dark:text-zinc-50'
          }
        />
        <SummaryCard
          title='Income This Month'
          description={`${month.incomeChange === null ? `Nothing to compare with ${previous}` : `${formatPercentageChange(month.incomeChange)} vs. ${previous}`}${excluded}`}
          value={formatCurrency(month.incomeMinor, currency)}
          valueClassName='text-emerald-600 dark:text-emerald-400'
        />
        <SummaryCard
          title='Expenses This Month'
          description={`${month.expenseChange === null ? `Nothing to compare with ${previous}` : `${formatPercentageChange(month.expenseChange)} vs. ${previous}`}${excluded}`}
          value={formatCurrency(month.expenseMinor, currency)}
          valueClassName={
            (month.expenseChange ?? 0) > 0
              ? 'text-red-600 dark:text-red-400'
              : 'text-zinc-900 dark:text-zinc-50'
          }
        />
        <SummaryCard
          title='Budget Status'
          description={
            summary.budgetStatus.length === 0
              ? 'No budgets configured yet'
              : overBudgetCount > 0
                ? `${overBudgetCount} categor${overBudgetCount === 1 ? 'y' : 'ies'} over budget`
                : notComparable > 0
                  ? `${notComparable} budget(s) could not be converted`
                  : partial > 0
                    ? `${partial} budget(s) exclude movements that could not be converted`
                    : 'All budgeted categories on track'
          }
          value={
            summary.budgetStatus.length === 0
              ? '—'
              : `${comparable.length - overBudgetCount}/${summary.budgetStatus.length}`
          }
          valueClassName={
            overBudgetCount > 0
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-zinc-900 dark:text-zinc-50'
          }
        />
      </div>
    </section>
  );
}
