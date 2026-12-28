'use client';

import type { ICategorySpend } from '@finance-tracker/shared';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatCurrency } from '@/lib/format';

interface CategoryBreakdownChartProps {
  breakdown: ICategorySpend[];
  currency: string;
  unconvertedCount: number;
}

export function CategoryBreakdownChart({
  breakdown,
  currency,
  unconvertedCount,
}: CategoryBreakdownChartProps) {
  return (
    <article
      aria-label='Spending by category'
      className='rounded-2xl border border-border bg-surface p-4 sm:p-5'
    >
      <h2 className='text-base font-semibold text-foreground'>Category breakdown</h2>
      <p className='mt-1 text-xs text-muted-foreground'>
        Expenses by category, this month so far
        {unconvertedCount > 0 &&
          ` · excludes ${unconvertedCount} movement(s) that could not be converted`}
      </p>

      {breakdown.length === 0 ? (
        <p className='mt-8 text-sm text-muted-foreground'>
          {unconvertedCount > 0
            ? 'None of this month’s movements could be converted.'
            : 'No expenses recorded this month yet.'}
        </p>
      ) : (
        <div className='mt-2 flex flex-col gap-4 sm:flex-row sm:items-center lg:flex-col lg:items-stretch 2xl:flex-row 2xl:items-center'>
          <div className='h-56 w-full sm:w-56 sm:shrink-0 lg:w-full 2xl:w-56'>
            <ResponsiveContainer width='100%' height='100%'>
              <PieChart>
                <Pie
                  data={breakdown}
                  dataKey='amountMinor'
                  nameKey='categoryName'
                  cx='50%'
                  cy='50%'
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={2}
                  stroke='var(--surface)'
                >
                  {breakdown.map((entry) => (
                    <Cell key={entry.categoryId} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) => formatCurrency(value, currency)}
                  contentStyle={{
                    background: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 8,
                    fontSize: 13,
                  }}
                  labelStyle={{ color: 'var(--foreground)' }}
                  itemStyle={{ color: 'var(--foreground)' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul role='list' className='min-w-0 flex-1 space-y-2'>
            {breakdown.map((category) => (
              <li
                key={category.categoryId}
                className='flex items-center justify-between gap-2 text-sm'
              >
                <span className='flex min-w-0 items-center gap-2'>
                  <span
                    aria-hidden='true'
                    className='h-2.5 w-2.5 shrink-0 rounded-full'
                    style={{ backgroundColor: category.color }}
                  />
                  <span className='truncate text-foreground'>
                    {category.categoryName}
                  </span>
                </span>
                <span className='shrink-0 tabular-nums text-muted-foreground'>
                  {formatCurrency(category.amountMinor, currency)} ({category.percentage.toFixed(0)}
                  %)
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
