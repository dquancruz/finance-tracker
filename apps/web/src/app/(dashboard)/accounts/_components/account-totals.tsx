import type { IAccountWithBalance } from '@finance-tracker/shared';
import { totalsByCurrency } from '@/lib/account-form';

export function AccountTotals({ accounts }: { accounts: IAccountWithBalance[] }) {
  const totals = totalsByCurrency(accounts);
  if (totals.length === 0) return null;
  return (
    <section
      aria-label="Total by currency"
      className="mt-6 rounded-2xl border border-border bg-surface p-4 sm:p-5"
    >
      <h2 className="text-sm font-semibold text-foreground">
        Total by currency
      </h2>
      <p className="text-xs text-muted-foreground">
        What your accounts hold, minus what you owe on your cards.
      </p>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 tabular-nums">
        {totals.map((total) => (
          <div key={total.currency}>
            <dt className="text-xs text-muted-foreground">
              {total.currency}
            </dt>
            <dd
              className={`font-display text-2xl font-semibold tracking-tight ${
                total.negative
                  ? 'text-negative'
                  : 'text-foreground'
              }`}
            >
              {total.amount}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
