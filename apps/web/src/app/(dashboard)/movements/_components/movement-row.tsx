'use client';

import type {
  IAccountWithBalance,
  ICategory,
  ITransaction,
} from '@finance-tracker/shared';
import { formatDate } from '@/lib/format';
import { useDeleteTransaction } from '@/lib/hooks/use-movements';
import { movementView } from '@/lib/movement-view';
import { MovementForm } from './movement-form';
import { ACTION_DANGER, ACTION_PRIMARY } from '@/components/list-styles';
import { useRow } from '@/lib/hooks/use-row';

const TONES = {
  income: 'text-primary',
  expense: 'text-foreground',
  transfer: 'text-muted-foreground',
};

export function MovementRow({
  transaction,
  accounts,
  categories,
  onDeleted,
}: {
  transaction: ITransaction;
  accounts: IAccountWithBalance[];
  categories: ICategory[];
  /** The row and its focused button are gone. */
  onDeleted: () => void;
}) {
  const remove = useDeleteTransaction();
  const { editing, setEditing, error, editButton, run } = useRow();
  const view = movementView(transaction, accounts, categories);
  const date = formatDate(transaction.date);
  const name = `${view.title}, ${view.amount}, ${date}`;

  function handleDelete() {
    const question = transaction.debtId
      ? 'Delete this payment? The installment becomes unpaid again.'
      : `Delete "${name}"?`;
    if (!window.confirm(question)) return;
    void run(async () => {
      await remove.mutateAsync(transaction._id);
      onDeleted();
    });
  }

  if (editing) {
    return (
      <li>
        <MovementForm
          accounts={accounts}
          categories={categories}
          transaction={transaction}
          onClose={() => setEditing(false)}
        />
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-border bg-surface px-4 py-3">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {view.title}
          </p>
          <p className="break-words text-xs text-muted-foreground">
            {[
              date,
              view.accounts,
              transaction.recurringRuleId && 'Recurring',
              transaction.debtId && 'Debt payment',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {transaction.notes && (
            <p className="break-words text-xs text-muted-foreground">
              {transaction.notes}
            </p>
          )}
        </div>
        <p
          className={`max-w-[55%] shrink-0 text-right text-base font-semibold tabular-nums ${TONES[view.tone]}`}
        >
          {view.amount}
        </p>
      </div>
      <div className="mt-1 flex gap-2">
        <button
          ref={editButton}
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Edit ${name}`}
          className={ACTION_PRIMARY}
        >
          Edit
        </button>
        <button
          type="button"
          disabled={remove.isPending}
          onClick={handleDelete}
          aria-label={`Delete ${name}`}
          className={ACTION_DANGER}
        >
          Delete
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-negative">
          {error}
        </p>
      )}
    </li>
  );
}
