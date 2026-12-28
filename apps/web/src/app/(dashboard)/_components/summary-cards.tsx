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
  valueClassName = 'text-foreground',
  valueSize = 'text-xl sm:text-2xl',
  className = '',
}: {
  title: string;
  description: string;
  value: React.ReactNode;
  valueClassName?: string;
  valueSize?: string;
  className?: string;
}) {
  return (
    <article
      aria-label={title}
      className={`rounded-2xl border border-border bg-surface p-4 sm:p-5 ${className}`}
    >
      <p className='text-sm text-muted-foreground'>{title}</p>
      <p
        className={`mt-1 font-display font-semibold tracking-tight tabular-nums ${valueSize} ${valueClassName}`}
      >
        {value}
      </p>
      <p className='mt-2 text-xs text-muted-foreground'>{description}</p>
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
      <div className='grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[1.6fr_1fr_1fr_1fr]'>
        <SummaryCard
          title='Net worth'
          className='col-span-2 lg:col-span-1'
          valueSize='text-4xl'
          description={
            netWorth.unconvertedCount > 0
              ? `Excludes ${netWorth.unconvertedCount} account(s) or debt(s) that could not be converted`
              : `${formatCurrency(netWorth.accountsMinor, currency)} in accounts − ${formatCurrency(netWorth.debtsMinor, currency)} owed on debts`
          }
          value={formatCurrency(netWorth.totalMinor, currency)}
          valueClassName={
            netWorth.totalMinor < 0
              ? 'text-negative'
              : 'text-foreground'
          }
        />
        <SummaryCard
          title='Income this month'
          description={`${month.incomeChange === null ? `Nothing to compare with ${previous}` : `${formatPercentageChange(month.incomeChange)} vs. ${previous}`}${excluded}`}
          value={formatCurrency(month.incomeMinor, currency)}
          valueClassName='text-positive'
        />
        <SummaryCard
          title='Expenses this month'
          description={`${month.expenseChange === null ? `Nothing to compare with ${previous}` : `${formatPercentageChange(month.expenseChange)} vs. ${previous}`}${excluded}`}
          value={formatCurrency(month.expenseMinor, currency)}
          valueClassName='text-negative'
        />
        <SummaryCard
          title='Budgets on track'
          className='col-span-2 lg:col-span-1'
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
              ? 'text-warning'
              : 'text-foreground'
          }
        />
      </div>
    </section>
  );
}
