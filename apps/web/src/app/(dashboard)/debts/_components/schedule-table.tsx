import type { IDebtInstallment } from '@finance-tracker/shared';
import { installmentStatus, scheduleDifference } from '@/lib/debt-view';
import { formatCurrency, formatDate } from '@/lib/format';

const CELL = 'whitespace-nowrap px-1 py-1.5 sm:px-2';
// principal and interest need the room a phone does not have
const WIDE = 'hidden sm:table-cell';
// small enough not to make its row taller, and still 24px to touch
const INLINE =
  '-my-1 ml-1.5 inline-block rounded py-1 font-medium text-teal-600 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-60 dark:text-teal-400';

export function ScheduleTable({
  label,
  rows,
  currency,
  today,
  busy,
  onMark,
  onUnmark,
}: {
  label: string;
  rows: IDebtInstallment[];
  currency: string;
  today: string;
  busy?: boolean;
  /** Offered on the unpaid rows. */
  onMark?: (installment: number) => void;
  /** Offered on the rows paid outside the app. */
  onUnmark?: (installment: number) => void;
}) {
  return (
    // scrolls on its own, so that the page never does sideways
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="-mx-3 mt-3 max-h-80 overflow-auto rounded-lg sm:mx-0 border border-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-zinc-800"
    >
      <table className="w-full text-right text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
        <thead className="sticky top-0 bg-surface text-zinc-500 dark:text-zinc-400">
          <tr>
            {['#', 'Due', 'Principal', 'Interest', 'Total', 'Status'].map(
              (heading) => (
                <th
                  key={heading}
                  scope="col"
                  className={`${CELL} font-medium ${
                    heading === 'Principal' || heading === 'Interest' ? WIDE : ''
                  } ${heading === 'Status' ? 'text-left' : ''}`}
                >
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
                <td className={`${CELL} ${WIDE}`}>
                  {formatCurrency(row.principalMinor, currency)}
                </td>
                <td className={`${CELL} ${WIDE}`}>
                  {formatCurrency(row.interestMinor, currency)}
                </td>
                <td className={CELL}>
                  {formatCurrency(row.totalDueMinor, currency)}
                </td>
                <td className={`${CELL} text-left`}>
                  {row.paidExternally ? (
                    <>
                      <span className="sm:hidden">Outside app</span>
                      <span className="hidden sm:inline">
                        {installmentStatus(row, today)}
                      </span>
                    </>
                  ) : (
                    installmentStatus(row, today)
                  )}
                  {onUnmark && row.paidExternally && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUnmark(row.n)}
                      aria-label={`Unmark installment ${row.n}`}
                      className={INLINE}
                    >
                      Unmark
                    </button>
                  )}
                  {onMark && !row.paidAt && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onMark(row.n)}
                      aria-label={`Mark paid, installment ${row.n}, no expense`}
                      className={INLINE}
                    >
                      Mark paid
                    </button>
                  )}
                  {difference && (
                    <span className="block whitespace-normal text-amber-700 dark:text-amber-400">
                      {difference}
                    </span>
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
