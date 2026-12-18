'use client';

import { useEffect, useRef, useState } from 'react';
import { newAccountForm } from '@/lib/account-form';
import { useAccounts } from '@/lib/hooks/use-accounts';
import { AccountForm } from './_components/account-form';
import { AccountList } from './_components/account-list';
import { AccountTotals } from './_components/account-totals';

export default function AccountsPage() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const { data: accounts, isLoading, isError } = useAccounts(includeArchived);
  const [formOpen, setFormOpen] = useState(false);
  const form = newAccountForm(accounts, formOpen);
  const newButton = useRef<HTMLButtonElement>(null);
  const wasShowing = useRef(false);

  // closing the form unmounts the focused control: go to the button that reopens it
  useEffect(() => {
    if (wasShowing.current && !form.show) newButton.current?.focus();
    wasShowing.current = form.show;
  }, [form.show]);

  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        Accounts
      </h1>
      <p className="mt-2 text-zinc-500 dark:text-zinc-400">
        Where your money is, and what you owe on your cards.
      </p>

      {accounts && <AccountTotals accounts={accounts} />}

      {form.show && (
        <div className="mt-6">
          <AccountForm
            autoFocus={formOpen}
            onDone={() => setFormOpen(false)}
            onCancel={form.cancellable ? () => setFormOpen(false) : undefined}
          />
        </div>
      )}
      {form.button && (
        <button
          ref={newButton}
          type="button"
          onClick={() => setFormOpen(true)}
          className="mt-6 min-h-11 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900"
        >
          New account
        </button>
      )}

      <label className="mt-6 flex min-h-11 items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
        <input
          type="checkbox"
          checked={includeArchived}
          onChange={(e) => setIncludeArchived(e.target.checked)}
          className="h-4 w-4 accent-teal-600"
        />
        Show archived accounts
      </label>

      {isLoading && (
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Loading accounts…
        </p>
      )}
      {isError && (
        <p role="alert" className="mt-4 text-sm text-red-600 dark:text-red-400">
          Could not load accounts. Please try again.
        </p>
      )}
      {accounts && <AccountList accounts={accounts} />}
    </div>
  );
}
