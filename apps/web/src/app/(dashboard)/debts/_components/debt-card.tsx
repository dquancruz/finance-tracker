'use client';

import type {
  IAccountWithBalance,
  ICategory,
  IDebt,
} from '@finance-tracker/shared';
import { useRef, useState } from 'react';
import {
  ACTION_DANGER,
  ACTION_PLAIN,
  ACTION_PRIMARY,
} from '@/components/list-styles';
import { Progress } from '@/components/progress';
import { KIND_LABELS } from '@/lib/debt-form';
import { debtProgress, interestLabel, isDue } from '@/lib/debt-view';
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
    editButton,
  } = useRow();
  const {
    editing: paying,
    setEditing: setPaying,
    error: payError,
    editButton: payButton,
    run: runPayment,
  } = useRow();
  const [open, setOpen] = useState(false);
  // the installment being paid: it must not move to the next one while saving
  const [payingNumber, setPayingNumber] = useState<number>();
  const scheduleButton = useRef<HTMLButtonElement>(null);
  const { paid, total, next, outstandingMinor } = debtProgress(debt);
  const payingRow = debt.schedule.find((row) => row.n === payingNumber);
  const card = accounts.find((account) => account._id === debt.accountId);
  const money = (minor: number) => formatCurrency(minor, debt.currency);
  const busy = markPaid.isPending || unmark.isPending || remove.isPending;

  function mark(installment: number) {
    void runPayment(async () => {
      await markPaid.mutateAsync({
        id: debt._id,
        input: { installment, paidExternally: true },
      });
      // the button that was pressed goes away
      scheduleButton.current?.focus();
    });
  }

  function handleDelete() {
    if (
      !window.confirm(
        `Delete "${debt.name}"? Payments already recorded stay in Movements.`,
      )
    ) {
      return;
    }
    void runPayment(async () => {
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
    <li className="rounded-2xl border border-border bg-surface px-4 pt-4 pb-2">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-foreground">
            {debt.name}
          </p>
          <p className="break-words text-xs text-muted-foreground">
            {[KIND_LABELS[debt.kind], card?.name, debt.lender]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="text-xs text-muted-foreground">Owed</p>
          <p className="font-display text-lg font-semibold text-foreground">
            {money(outstandingMinor)}
          </p>
        </div>
      </div>
      <Progress
        className="mt-3"
        value={paid}
        max={total}
        label={`${debt.name}: ${paid} of ${total} installments paid`}
      />
      <div className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>
          {paid} of {total} paid · {interestLabel(debt)}
        </span>
        <span>
          {next
            ? `Next: ${money(next.totalDueMinor)} on ${formatDate(next.dueDate)}`
            : 'Paid off'}
        </span>
      </div>

      <div className="mt-3 -mx-1 flex flex-wrap border-t border-border pt-1">
        {next && !paying && (
          <button
            ref={payButton}
            type="button"
            disabled={busy}
            onClick={() => {
              setPayingNumber(next.n);
              setPaying(true);
            }}
            aria-label={`Pay ${debt.name}`}
            className={ACTION_PRIMARY}
          >
            Pay
          </button>
        )}
        {/* a later one only from the table, not to skip its expense */}
        {next && isDue(next, todayInputValue()) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => mark(next.n)}
            aria-label={`Mark #${next.n} paid (no expense), ${debt.name}`}
            className={ACTION_PLAIN}
          >
            Mark #{next.n} paid (no expense)
          </button>
        )}
        <button
          ref={scheduleButton}
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} schedule of ${debt.name}`}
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
      {payError && (
        <p role="alert" className="mt-1 text-xs text-negative">
          {payError}
        </p>
      )}

      {paying && payingRow && (
        <PayForm
          debt={debt}
          row={payingRow}
          accounts={accounts}
          categories={categories}
          onClose={() => setPaying(false)}
        />
      )}

      {open && next && (
        <p className="mt-2 text-xs text-muted-foreground">
          “Mark paid” records no expense.
        </p>
      )}
      {open && (
        <ScheduleTable
          label={`Installments of ${debt.name}`}
          rows={debt.schedule}
          currency={debt.currency}
          today={todayInputValue()}
          busy={busy}
          onMark={mark}
          onUnmark={(installment) =>
            void runPayment(async () => {
              await unmark.mutateAsync({ id: debt._id, installment });
              scheduleButton.current?.focus();
            })
          }
        />
      )}
    </li>
  );
}
