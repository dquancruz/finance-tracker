import type { IDebtInstallment } from '@finance-tracker/shared';
import { ACTION_PRIMARY } from '@/components/list-styles';
import { installmentStatus, scheduleDifference } from '@/lib/debt-view';
import { formatCurrency, formatDate } from '@/lib/format';

const CELL = 'whitespace-nowrap px-2 py-1.5';

export function ScheduleTable({
  label,
  rows,
  currency,
  today,
  busy,
  onUnmark,
}: {
  label: string;
  rows: IDebtInstallment[];
  currency: string;
  today: string;
  busy?: boolean;
  /** Offered on the rows paid outside the app. */
  onUnmark?: (installment: number) => void;
}) {
  return (
    // scrolls on its own, so that the page never does sideways
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="mt-3 max-h-80 overflow-auto rounded-lg border border-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-zinc-800"
    >
      <table className="w-full text-right text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
        <thead className="sticky top-0 bg-surface text-zinc-500 dark:text-zinc-400">
          <tr>
            {['#', 'Due', 'Principal', 'Interest', 'Total', 'Status'].map(
              (heading) => (
                <th key={heading} scope="col" className={`${CELL} font-medium`}>
                  {heading}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const difference = scheduleDifference(row, currency);
            return (
              <tr
                key={row.n}
                className="border-t border-zinc-100 dark:border-zinc-800"
              >
                <th scope="row" className={`${CELL} font-medium`}>
                  {row.n}
                </th>
                <td className={CELL}>{formatDate(row.dueDate)}</td>
                <td className={CELL}>
                  {formatCurrency(row.principalMinor, currency)}
                </td>
                <td className={CELL}>
                  {formatCurrency(row.interestMinor, currency)}
                </td>
                <td className={CELL}>
                  {formatCurrency(row.totalDueMinor, currency)}
                </td>
                <td className={`${CELL} text-left`}>
                  {installmentStatus(row, today)}
                  {difference && (
                    <span className="block text-amber-700 dark:text-amber-400">
                      {difference}
                    </span>
                  )}
                  {onUnmark && row.paidExternally && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUnmark(row.n)}
                      aria-label={`Unmark installment ${row.n}`}
                      className={`${ACTION_PRIMARY} block`}
                    >
                      Unmark
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
