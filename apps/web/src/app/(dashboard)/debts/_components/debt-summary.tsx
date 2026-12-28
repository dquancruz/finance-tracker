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
      className="mt-6 rounded-xl border border-border bg-surface p-4 shadow-sm"
    >
      <dl className="grid gap-3 tabular-nums sm:grid-cols-3">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">
              {label}
            </dt>
            <dd className="text-lg font-semibold text-foreground">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">
        The share compares with your average income of the last three full
        months{summary.committedIncomePercentage === null && ', and there is none yet'}.
      </p>
      {(summary.unconvertedDebts > 0 || summary.unconvertedIncome > 0) && (
        <p className="mt-1 text-xs text-warning">
          Not included for lack of an exchange rate: {summary.unconvertedDebts}{' '}
          debt amounts and {summary.unconvertedIncome} incomes.
        </p>
      )}
    </section>
  );
}
