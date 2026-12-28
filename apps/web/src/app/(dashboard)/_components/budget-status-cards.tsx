import type { IBudgetStatus } from '@finance-tracker/shared';
import { formatCurrency } from '@/lib/format';
import { budgetStatusTone, budgetToneBarClass, budgetToneTextClass } from '@/lib/analytics-format';

interface BudgetStatusCardsProps {
  budgetStatus: IBudgetStatus[];
}

export function BudgetStatusCards({ budgetStatus }: BudgetStatusCardsProps) {
  return (
    <article
      aria-label='Budget status'
      className='rounded-2xl border border-border bg-surface p-4 sm:p-5'
    >
      <h2 className='text-base font-semibold text-foreground'>Budget status</h2>
      <p className='mt-1 text-xs text-muted-foreground'>
        How you are tracking against your budget limits
      </p>

      {budgetStatus.length === 0 ? (
        <p className='mt-8 text-sm text-muted-foreground'>
          No categories have a budget limit set yet. Configure one from the Categories page.
        </p>
      ) : (
        <ul role='list' className='mt-4 space-y-4'>
          {budgetStatus.map((budget) => {
            const { currency, percentage, budgetLimitMinor, remainingMinor } = budget;
            const excluded =
              budget.unconvertedCount > 0
                ? ` · excludes ${budget.unconvertedCount} expense(s) that could not be converted`
                : '';
            if (percentage === null || budgetLimitMinor === null || remainingMinor === null) {
              return (
                <li key={budget.categoryId} className='text-sm'>
                  <span className='font-medium text-foreground'>
                    {budget.categoryName}
                  </span>
                  <p className='mt-1 text-xs text-warning'>
                    Budget cannot be converted to {currency}. Spent{' '}
                    {formatCurrency(budget.spentMinor, currency)}
                    {excluded}
                  </p>
                </li>
              );
            }
            const tone = budgetStatusTone(percentage);
            const barWidth = Math.min(100, percentage);
            return (
              <li key={budget.categoryId}>
                <div className='flex items-center justify-between text-sm'>
                  <span className='font-medium text-foreground'>
                    {budget.categoryName}
                  </span>
                  <span className={`tabular-nums ${budgetToneTextClass(tone)}`}>
                    {formatCurrency(budget.spentMinor, currency)} /{' '}
                    {formatCurrency(budgetLimitMinor, currency)}
                  </span>
                </div>
                <div
                  role='progressbar'
                  aria-label={`${budget.categoryName} budget usage`}
                  aria-valuenow={Math.round(percentage)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className='mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted'
                >
                  <div
                    className={`h-full rounded-full ${budgetToneBarClass(tone)}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
                <p className='mt-1 text-xs tabular-nums text-muted-foreground'>
                  {percentage.toFixed(0)}% used
                  {remainingMinor >= 0
                    ? ` — ${formatCurrency(remainingMinor, currency)} remaining`
                    : ` — ${formatCurrency(Math.abs(remainingMinor), currency)} over budget`}
                  {excluded}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
