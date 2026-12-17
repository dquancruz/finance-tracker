'use client';

import type { IAccountWithBalance } from '@finance-tracker/shared';
import { useEffect, useRef, useState } from 'react';
import { ACCOUNT_TYPE_LABELS, balanceView } from '@/lib/account-form';
import { ApiError } from '@/lib/api-client';
import { useDeleteAccount, useUpdateAccount } from '@/lib/hooks/use-accounts';
import { AccountForm } from './account-form';

const ACTION =
  'min-h-11 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-60';

export function AccountList({ accounts }: { accounts: IAccountWithBalance[] }) {
  if (accounts.length === 0) {
    return (
      <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
        No accounts yet. Add the ones you use, cash included.
      </p>
    );
  }
  return (
    <ul role="list" aria-label="Your accounts" className="mt-4 space-y-2">
      {accounts.map((account) => (
        <AccountRow key={account._id} account={account} />
      ))}
    </ul>
  );
}

function AccountRow({ account }: { account: IAccountWithBalance }) {
  const updateAccount = useUpdateAccount();
  const deleteAccount = useDeleteAccount();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const archived = Boolean(account.archivedAt);

  // closing the editor unmounts the focused control: go back to where it started
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);
  const balance = balanceView(account);
  const busy = updateAccount.isPending || deleteAccount.isPending;

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Something went wrong. Please try again.',
      );
    }
  }

  function handleDelete() {
    if (!window.confirm(`Delete "${account.name}"?`)) return;
    void run(() => deleteAccount.mutateAsync(account._id));
  }

  if (editing) {
    return (
      <li>
        <AccountForm
          account={account}
          autoFocus
          onDone={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-zinc-200 bg-surface px-4 py-3 dark:border-zinc-800">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-50">
            {account.name}
          </p>
          <p className="break-words text-xs text-zinc-500 dark:text-zinc-400">
            {[
              ACCOUNT_TYPE_LABELS[account.type],
              account.institution,
              account.currency,
              archived && 'Archived',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{balance.label}</p>
          <p
            className={`text-base font-semibold ${
              balance.negative
                ? 'text-red-600 dark:text-red-400'
                : 'text-zinc-900 dark:text-zinc-50'
            }`}
          >
            {balance.amount}
          </p>
          {balance.available && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {balance.available} available
            </p>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          ref={editButton}
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Edit ${account.name}`}
          className={`${ACTION} text-teal-600 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-500/10`}
        >
          Edit
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(() =>
              updateAccount.mutateAsync({
                id: account._id,
                input: { archived: !archived },
              }),
            )
          }
          aria-label={`${archived ? 'Restore' : 'Archive'} ${account.name}`}
          className={`${ACTION} text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800`}
        >
          {archived ? 'Restore' : 'Archive'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleDelete}
          aria-label={`Delete ${account.name}`}
          className={`${ACTION} text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10`}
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
