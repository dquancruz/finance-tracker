import type { IAccountWithBalance } from '@finance-tracker/shared';
import { totalsByCurrency } from '@/lib/account-form';

export function AccountTotals({ accounts }: { accounts: IAccountWithBalance[] }) {
  const totals = totalsByCurrency(accounts);
  if (totals.length === 0) return null;
  return (
    <section
      aria-label="Total by currency"
      className="mt-6 rounded-xl border border-zinc-200 bg-surface p-4 shadow-sm dark:border-zinc-800"
    >
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
        Total by currency
      </h2>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        What your accounts hold, minus what you owe on your cards.
      </p>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 tabular-nums">
        {totals.map((total) => (
          <div key={total.currency}>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">
              {total.currency}
            </dt>
            <dd
              className={`text-lg font-semibold ${
                total.negative
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-zinc-900 dark:text-zinc-50'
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
