import type { IUpcomingItem } from '@finance-tracker/shared';
import { formatCurrency, formatDate } from '@/lib/format';

interface UpcomingPaymentsListProps {
  payments: IUpcomingItem[];
}

function dueLabel(daysUntilDue: number): string {
  if (daysUntilDue < 0) return 'Overdue';
  if (daysUntilDue === 0) return 'Due today';
  if (daysUntilDue === 1) return 'Due tomorrow';
  return `Due in ${daysUntilDue} days`;
}

function dueBadgeClasses(daysUntilDue: number): string {
  if (daysUntilDue < 0) return 'bg-negative-muted text-negative';
  if (daysUntilDue <= 3)
    return 'bg-warning-muted text-warning';
  return 'bg-surface-muted text-muted-foreground';
}

export function UpcomingPaymentsList({ payments }: UpcomingPaymentsListProps) {
  return (
    <article
      aria-label='Upcoming payments'
      className='rounded-2xl border border-border bg-surface p-4 sm:p-5'
    >
      <h2 className='text-base font-semibold text-foreground'>Upcoming payments</h2>
      <p className='mt-1 text-xs text-muted-foreground'>
        Overdue payments, plus recurring expenses and debt installments due in the next 30 days
      </p>

      {payments.length === 0 ? (
        <p className='mt-8 text-sm text-muted-foreground'>
          Nothing overdue or due in the next 30 days.
        </p>
      ) : (
        <ul role='list' className='mt-3 divide-y divide-border'>
          {payments.map((payment, index) => (
            <li key={`${payment.sourceId}-${index}`} className='flex items-center gap-3 py-3'>
              <span
                aria-hidden='true'
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-semibold tabular-nums ${dueBadgeClasses(payment.daysUntilDue)}`}
              >
                {payment.daysUntilDue < 0 ? '!' : `${payment.daysUntilDue}d`}
              </span>
              <div className='min-w-0 flex-1'>
                <p className='break-words text-sm font-medium text-foreground'>
                  {payment.description}
                </p>
                <p className='mt-0.5 text-xs text-muted-foreground'>
                  {payment.type === 'recurring' ? 'Recurring' : 'Installment'} ·{' '}
                  <span className={payment.daysUntilDue < 0 ? 'font-medium text-negative' : ''}>
                    {dueLabel(payment.daysUntilDue)}
                  </span>{' '}
                  · {formatDate(payment.dueDate)}
                </p>
              </div>
              <span className='min-w-20 shrink-0 text-right text-sm font-semibold tabular-nums text-foreground'>
                {payment.amountMinor === null ? (
                  <>
                    {formatCurrency(payment.originalAmountMinor, payment.originalCurrency)}
                    <span className='block text-xs font-normal text-warning'>
                      not converted
                    </span>
                  </>
                ) : (
                  formatCurrency(payment.amountMinor, payment.currency)
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
