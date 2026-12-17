'use client';

import { useState } from 'react';
import { useAccounts } from '@/lib/hooks/use-accounts';
import { AccountForm } from './_components/account-form';
import { AccountList } from './_components/account-list';

export default function AccountsPage() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const { data: accounts, isLoading, isError } = useAccounts(includeArchived);

  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        Accounts
      </h1>
      <p className="mt-2 text-zinc-500 dark:text-zinc-400">
        Where your money is, and what you owe on your cards.
      </p>

      <div className="mt-6">
        <AccountForm />
      </div>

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
