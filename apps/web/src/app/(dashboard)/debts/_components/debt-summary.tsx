'use client';

import type { IDebtSummary } from '@finance-tracker/shared';
import { Progress } from '@/components/progress';
import { formatCurrency } from '@/lib/format';

export function DebtSummary({ summary }: { summary: IDebtSummary }) {
  const money = (minor: number) => formatCurrency(minor, summary.currency);
  const share = summary.committedIncomePercentage;
  return (
    <section
      aria-label="Debt summary"
      className="mt-6 rounded-2xl border border-border bg-surface p-4 sm:p-5"
    >
      <dl className="flex flex-wrap gap-x-8 gap-y-3 tabular-nums">
        <div>
          <dt className="text-xs text-muted-foreground">Outstanding principal</dt>
          <dd className="font-display text-2xl font-semibold tracking-tight text-foreground">
            {money(summary.outstandingPrincipalMinor)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Installments this month</dt>
          <dd className="font-display text-2xl font-semibold tracking-tight text-warning">
            {money(summary.monthInstallmentsMinor)}
          </dd>
        </div>
      </dl>
      {share === null ? (
        <p className="mt-3 text-xs text-muted-foreground">
          The share of your income appears after a full month with income.
        </p>
      ) : (
        <>
          <p id="income-share" className="mt-4 text-sm text-foreground">
            You commit <strong className="font-semibold">{share}%</strong> of your
            monthly income
          </p>
          <Progress
            className="mt-2"
            value={share}
            max={100}
            tone="warning"
            label={`${share}% of your monthly income`}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Compared with your average income of the last three full months.
          </p>
        </>
      )}
      {(summary.unconvertedDebts > 0 || summary.unconvertedIncome > 0) && (
        <p className="mt-1 text-xs text-warning">
          Not included for lack of an exchange rate: {summary.unconvertedDebts}{' '}
          debt amounts and {summary.unconvertedIncome} incomes.
        </p>
      )}
    </section>
  );
}
