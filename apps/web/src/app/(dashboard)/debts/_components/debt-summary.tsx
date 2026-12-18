'use client';

import type { IDebtSummary } from '@finance-tracker/shared';
import { formatCurrency } from '@/lib/format';

export function DebtSummary({ summary }: { summary: IDebtSummary }) {
  const money = (minor: number) => formatCurrency(minor, summary.currency);
  const items = [
    ['Outstanding principal', money(summary.outstandingPrincipalMinor)],
    ['Installments this month', money(summary.monthInstallmentsMinor)],
    [
      'Share of your income',
      summary.committedIncomePercentage === null
        ? '—'
        : `${summary.committedIncomePercentage}%`,
    ],
  ];
  return (
    <section
      aria-label="Debt summary"
      className="mt-6 rounded-xl border border-zinc-200 bg-surface p-4 shadow-sm dark:border-zinc-800"
    >
      <dl className="grid gap-3 tabular-nums sm:grid-cols-3">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">
              {label}
            </dt>
            <dd className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
        The share compares with your average income of the last three full
        months{summary.committedIncomePercentage === null && ', and there is none yet'}.
      </p>
      {(summary.unconvertedDebts > 0 || summary.unconvertedIncome > 0) && (
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
          Not included for lack of an exchange rate: {summary.unconvertedDebts}{' '}
          debt amounts and {summary.unconvertedIncome} incomes.
        </p>
      )}
    </section>
  );
}
