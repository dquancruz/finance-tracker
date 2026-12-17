'use client';

import type {
  IAccountWithBalance,
  ICategory,
  IDebt,
} from '@finance-tracker/shared';
import { useState } from 'react';
import {
  ACTION_DANGER,
  ACTION_PLAIN,
  ACTION_PRIMARY,
} from '@/components/list-styles';
import { KIND_LABELS } from '@/lib/debt-form';
import { debtProgress } from '@/lib/debt-view';
import { formatCurrency, formatDate, todayInputValue } from '@/lib/format';
import {
  useDeleteDebt,
  usePayDebt,
  useUnpayDebt,
} from '@/lib/hooks/use-debts';
import { useRow } from '@/lib/hooks/use-row';
import { DebtEditForm } from './debt-edit-form';
import { PayForm } from './pay-form';
import { ScheduleTable } from './schedule-table';

export function DebtCard({
  debt,
  accounts,
  categories,
  onDeleted,
}: {
  debt: IDebt;
  accounts: IAccountWithBalance[];
  categories: ICategory[];
  /** The card and its focused button are gone. */
  onDeleted: () => void;
}) {
  const markPaid = usePayDebt();
  const unmark = useUnpayDebt();
  const remove = useDeleteDebt();
  const {
    editing,
    setEditing,
    error: editError,
    editButton,
    run: runEdit,
  } = useRow();
  const {
    editing: paying,
    setEditing: setPaying,
    error: payError,
    editButton: payButton,
    run: runPayment,
  } = useRow();
  const [open, setOpen] = useState(false);
  const { paid, total, next, outstandingMinor } = debtProgress(debt);
  const card = accounts.find((account) => account._id === debt.accountId);
  const money = (minor: number) => formatCurrency(minor, debt.currency);
  const busy = markPaid.isPending || unmark.isPending || remove.isPending;
  const error = editError ?? payError;

  function handleDelete() {
    if (
      !window.confirm(
        `Delete "${debt.name}"? Payments already recorded stay in Movements.`,
      )
    ) {
      return;
    }
    void runEdit(async () => {
      await remove.mutateAsync(debt._id);
      onDeleted();
    });
  }

  if (editing) {
    return (
      <li>
        <DebtEditForm debt={debt} onClose={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-zinc-200 bg-surface px-4 py-3 dark:border-zinc-800">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-50">
            {debt.name}
          </p>
          <p className="break-words text-xs text-zinc-500 dark:text-zinc-400">
            {[
              KIND_LABELS[debt.kind],
              card?.name,
              debt.lender,
              `${paid} of ${total} paid`,
              next
                ? `Next: ${money(next.totalDueMinor)} on ${formatDate(next.dueDate)}`
                : 'Paid off',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <progress
            value={paid}
            max={total}
            aria-label={`${debt.name}: ${paid} of ${total} installments paid`}
            className="mt-2 h-1.5 w-full accent-teal-600"
          />
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Owed</p>
          <p className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
            {money(outstandingMinor)}
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        {next && !paying && (
          <button
            ref={payButton}
            type="button"
            disabled={busy}
            onClick={() => setPaying(true)}
            aria-label={`Pay ${debt.name}`}
            className={ACTION_PRIMARY}
          >
            Pay
          </button>
        )}
        {next && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runPayment(() =>
                markPaid.mutateAsync({
                  id: debt._id,
                  input: { installment: next.n, paidExternally: true },
                }),
              )
            }
            aria-label={`Mark installment ${next.n} of ${debt.name} paid without an expense`}
            className={ACTION_PLAIN}
          >
            Mark #{next.n} paid (no expense)
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={`Schedule of ${debt.name}`}
          className={ACTION_PLAIN}
        >
          {open ? 'Hide schedule' : 'Show schedule'}
        </button>
        <button
          ref={editButton}
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Edit ${debt.name}`}
          className={ACTION_PLAIN}
        >
          Edit
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleDelete}
          aria-label={`Delete ${debt.name}`}
          className={ACTION_DANGER}
        >
          Delete
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {next && paying && (
        <PayForm
          // another installment starts a clean form
          key={next.n}
          debt={debt}
          row={next}
          accounts={accounts}
          categories={categories}
          onClose={() => setPaying(false)}
        />
      )}

      {open && (
        <ScheduleTable
          label={`Installments of ${debt.name}`}
          rows={debt.schedule}
          currency={debt.currency}
          today={todayInputValue()}
          busy={busy}
          onUnmark={(installment) =>
            void runPayment(() =>
              unmark.mutateAsync({ id: debt._id, installment }),
            )
          }
        />
      )}
    </li>
  );
}
