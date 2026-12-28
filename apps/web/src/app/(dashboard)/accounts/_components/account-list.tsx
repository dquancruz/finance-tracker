'use client';

import type { AccountType, IAccountWithBalance } from '@finance-tracker/shared';
import { useEffect, useRef, useState } from 'react';
import { ACCOUNT_TYPE_LABELS, balanceView } from '@/lib/account-form';
import { ApiError } from '@/lib/api-client';
import { useDeleteAccount, useUpdateAccount } from '@/lib/hooks/use-accounts';
import { NavIcon, type NavIconName } from '../../_components/nav-icon';
import { AccountForm } from './account-form';

const TYPE_ICONS: Record<AccountType, NavIconName> = {
  cash: 'cash',
  checking: 'bank',
  savings: 'savings',
  credit_card: 'wallet',
  investment: 'chart',
};

const ACTION =
  'min-h-11 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60';

export function AccountList({ accounts }: { accounts: IAccountWithBalance[] }) {
  if (accounts.length === 0) {
    return (
      <p className="mt-4 text-sm text-muted-foreground">
        No accounts yet. Add the ones you use, cash included.
      </p>
    );
  }
  return (
    <ul role="list" aria-label="Your accounts" className="mt-4 grid gap-3 xl:grid-cols-2">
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
    <li className="rounded-2xl border border-border bg-surface px-4 pt-4 pb-2">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-muted text-primary">
          <NavIcon name={TYPE_ICONS[account.type]} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {account.name}
          </p>
          <p className="break-words text-xs text-muted-foreground">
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
          <p className="text-xs text-muted-foreground">{balance.label}</p>
          <p
            className={`font-display text-lg font-semibold ${
              balance.negative
                ? 'text-negative'
                : 'text-foreground'
            }`}
          >
            {balance.amount}
          </p>
          {balance.available && (
            <p className="text-xs text-muted-foreground">
              {balance.available} available
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 -mx-1 flex flex-wrap border-t border-border pt-1">
        <button
          ref={editButton}
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Edit ${account.name}`}
          className={`${ACTION} text-primary hover:bg-primary-muted`}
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
          className={`${ACTION} text-muted-foreground hover:bg-surface-muted`}
        >
          {archived ? 'Restore' : 'Archive'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleDelete}
          aria-label={`Delete ${account.name}`}
          className={`${ACTION} text-negative hover:bg-negative-muted`}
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
