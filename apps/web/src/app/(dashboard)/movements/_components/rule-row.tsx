'use client';

import type {
  IAccountWithBalance,
  ICategory,
  IRecurringRule,
} from '@finance-tracker/shared';
import { formatDate } from '@/lib/format';
import {
  useDeleteRecurringRule,
  useUpdateRecurringRule,
} from '@/lib/hooks/use-movements';
import { FREQUENCY_LABELS } from '@/lib/movement-form';
import { movementView, ruleStatus } from '@/lib/movement-view';
import { MovementForm } from './movement-form';
import { ACTION_DANGER, ACTION_PLAIN, ACTION_PRIMARY } from '@/components/list-styles';
import { useRow } from '@/lib/hooks/use-row';

export function RuleRow({
  rule,
  accounts,
  categories,
  onDeleted,
}: {
  rule: IRecurringRule;
  accounts: IAccountWithBalance[];
  categories: ICategory[];
  /** The row and its focused button are gone. */
  onDeleted: () => void;
}) {
  const update = useUpdateRecurringRule();
  const remove = useDeleteRecurringRule();
  const { editing, setEditing, error, editButton, run } = useRow();
  const view = movementView(rule.template, accounts, categories);
  const status = ruleStatus(rule);
  const blocked = accounts.some(
    (account) =>
      account.archivedAt &&
      (account._id === rule.template.accountId ||
        account._id === rule.template.toAccountId),
  );

  function handleDelete() {
    if (
      !window.confirm(
        `Delete "${rule.description}"? The movements it already created stay.`,
      )
    ) {
      return;
    }
    void run(async () => {
      await remove.mutateAsync(rule._id);
      onDeleted();
    });
  }

  if (editing) {
    return (
      <li>
        <MovementForm
          accounts={accounts}
          categories={categories}
          rule={rule}
          onClose={() => setEditing(false)}
        />
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-zinc-200 bg-surface px-4 py-3 dark:border-zinc-800">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-50">
            {rule.description}
          </p>
          <p className="break-words text-xs text-zinc-500 dark:text-zinc-400">
            {[
              FREQUENCY_LABELS[rule.frequency],
              view.accounts,
              status === 'active' && `Next: ${formatDate(rule.nextDueDate)}`,
              status === 'paused' && 'Paused',
              status === 'finished' && 'Finished',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {blocked && status === 'active' && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Its account is archived, so nothing is created.
            </p>
          )}
        </div>
        <p className="max-w-[55%] shrink-0 text-right text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
          {view.amount}
        </p>
      </div>
      <div className="mt-1 flex flex-wrap gap-2">
        <button
          ref={editButton}
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Edit ${rule.description}`}
          className={ACTION_PRIMARY}
        >
          Edit
        </button>
        {status !== 'finished' && (
          <button
            type="button"
            disabled={update.isPending}
            onClick={() =>
              void run(() =>
                update.mutateAsync({
                  id: rule._id,
                  input: { isActive: status === 'paused' },
                }),
              )
            }
            aria-label={`${status === 'paused' ? 'Resume' : 'Pause'} ${rule.description}`}
            className={ACTION_PLAIN}
          >
            {status === 'paused' ? 'Resume' : 'Pause'}
          </button>
        )}
        <button
          type="button"
          disabled={remove.isPending}
          onClick={handleDelete}
          aria-label={`Delete ${rule.description}`}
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
    </li>
  );
}
