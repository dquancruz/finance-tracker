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

function typeBadgeClasses(type: IUpcomingItem['type']): string {
  return type === 'recurring'
    ? 'bg-primary-muted text-primary'
    : 'bg-warning-muted text-warning';
}

export function UpcomingPaymentsList({ payments }: UpcomingPaymentsListProps) {
  return (
    <article
      aria-label='Upcoming payments'
      className='rounded-xl border border-border bg-surface p-6 shadow-sm'
    >
      <p className='text-sm font-medium text-foreground'>Upcoming payments</p>
      <p className='mt-1 text-xs text-muted-foreground'>
        Overdue payments, plus recurring expenses and debt installments due in the next 30 days
      </p>

      {payments.length === 0 ? (
        <p className='mt-8 text-sm text-muted-foreground'>
          Nothing overdue or due in the next 30 days.
        </p>
      ) : (
        <ul role='list' className='mt-4 space-y-3'>
          {payments.map((payment, index) => (
            <li key={`${payment.sourceId}-${index}`} className='flex items-start gap-4'>
              <div className='min-w-0 flex-1'>
                <p className='break-words text-sm font-medium text-foreground'>
                  {payment.description}
                </p>
                <div className='mt-1 flex flex-wrap items-center gap-x-2 gap-y-1'>
                  <span className='text-xs text-muted-foreground'>
                    {formatDate(payment.dueDate)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${typeBadgeClasses(payment.type)}`}
                  >
                    {payment.type}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${dueBadgeClasses(payment.daysUntilDue)}`}
                  >
                    {dueLabel(payment.daysUntilDue)}
                  </span>
                </div>
              </div>
              <span className='min-w-20 shrink-0 text-right text-sm font-medium tabular-nums text-foreground'>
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
