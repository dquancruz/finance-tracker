'use client';

import {
  TRANSACTION_TYPES,
  type TransactionType,
} from '@finance-tracker/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { todayInputValue } from '@/lib/format';
import { useAccounts } from '@/lib/hooks/use-accounts';
import { useCategories } from '@/lib/hooks/use-categories';
import {
  useRecurringRules,
  useTransactions,
} from '@/lib/hooks/use-movements';
import { TYPE_LABELS, usableAccounts } from '@/lib/movement-form';
import { monthOptions, monthRange } from '@/lib/movement-view';
import { MovementForm } from './_components/movement-form';
import { MovementRow } from './_components/movement-row';
import { RuleRow } from './_components/rule-row';
import { FIELD, LABEL, PRIMARY } from '@/components/list-styles';

const MUTED = 'mt-4 text-sm text-muted-foreground';
const HEADING = 'mt-8 text-lg font-semibold text-foreground';

export default function MovementsPage() {
  return (
    <Suspense fallback={null}>
      <Movements />
    </Suspense>
  );
}

function Movements() {
  const [accountId, setAccountId] = useState('');
  const [type, setType] = useState<TransactionType | ''>('');
  const [month, setMonth] = useState('');
  const accounts = useAccounts(true);
  const categories = useCategories();
  const rules = useRecurringRules();
  const transactions = useTransactions({
    accountId: accountId || undefined,
    type: type || undefined,
    ...monthRange(month),
  });

  // the tab bar and the iOS widget open the form with ?new=1
  const router = useRouter();
  const fromLink = useSearchParams().get('new') === '1';
  const [openedHere, setOpenedHere] = useState(false);
  const formOpen = openedHere || fromLink;
  const setFormOpen = (open: boolean) => {
    setOpenedHere(open);
    if (!open && fromLink) router.replace('/movements');
  };
  const newButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  // closing the form unmounts the focused control: go to the button that reopens it
  useEffect(() => {
    if (wasOpen.current && !formOpen) newButton.current?.focus();
    wasOpen.current = formOpen;
  }, [formOpen]);

  const historyHeading = useRef<HTMLHeadingElement>(null);
  const focusHistory = () => historyHeading.current?.focus();

  const ready = accounts.data && categories.data;
  const noAccounts = ready && usableAccounts(accounts.data).length === 0;
  const rows = transactions.data?.pages.flatMap((page) => page.data);
  const filtered = Boolean(accountId || type || month);
  const failed =
    accounts.isError ||
    categories.isError ||
    rules.isError ||
    transactions.isError;

  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        Movements
      </h1>
      <p className="mt-2 text-muted-foreground">
        What came in, what went out and what moved between your accounts.
      </p>

      {failed && (
        <p role="alert" className="mt-4 text-sm text-negative">
          Could not load your movements. Please try again.
        </p>
      )}

      {noAccounts && (
        <p className={MUTED}>
          <Link
            href="/accounts"
            className="font-medium text-primary underline"
          >
            Add an account
          </Link>{' '}
          to record movements.
        </p>
      )}

      {ready && !noAccounts && (
        <div className="mt-6">
          {formOpen ? (
            <MovementForm
              accounts={accounts.data}
              categories={categories.data}
              onClose={() => setFormOpen(false)}
            />
          ) : (
            <button
              ref={newButton}
              type="button"
              onClick={() => setFormOpen(true)}
              className={PRIMARY}
            >
              New movement
            </button>
          )}
        </div>
      )}

      {ready && rules.data && rules.data.length > 0 && (
        <section aria-labelledby="recurring-heading">
          <h2 id="recurring-heading" className={HEADING}>
            Recurring
          </h2>
          <ul role="list" className="mt-3 space-y-2">
            {rules.data.map((rule) => (
              <RuleRow
                key={rule._id}
                rule={rule}
                accounts={accounts.data}
                categories={categories.data}
                onDeleted={focusHistory}
              />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="history-heading">
        <h2
          id="history-heading"
          ref={historyHeading}
          tabIndex={-1}
          className={HEADING}
        >
          History
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="filter-account" className={LABEL}>
              Account
            </label>
            <select
              id="filter-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className={FIELD}
            >
              <option value="">All accounts</option>
              {accounts.data?.map((account) => (
                <option key={account._id} value={account._id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-type" className={LABEL}>
              Type
            </label>
            <select
              id="filter-type"
              value={type}
              onChange={(e) => setType(e.target.value as TransactionType | '')}
              className={FIELD}
            >
              <option value="">All types</option>
              {TRANSACTION_TYPES.map((value) => (
                <option key={value} value={value}>
                  {TYPE_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-month" className={LABEL}>
              Month
            </label>
            <select
              id="filter-month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className={FIELD}
            >
              <option value="">All months</option>
              {monthOptions(todayInputValue()).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {transactions.isLoading && <p className={MUTED}>Loading movements…</p>}
        {rows?.length === 0 && (
          <p className={MUTED}>
            {filtered
              ? 'Nothing matches these filters.'
              : 'No movements yet.'}
          </p>
        )}
        {ready && rows && rows.length > 0 && (
          <ul role="list" aria-label="Your movements" className="mt-4 space-y-2">
            {rows.map((transaction) => (
              <MovementRow
                key={transaction._id}
                transaction={transaction}
                accounts={accounts.data}
                categories={categories.data}
                onDeleted={focusHistory}
              />
            ))}
          </ul>
        )}
        {transactions.hasNextPage && (
          <button
            type="button"
            disabled={transactions.isFetchingNextPage}
            onClick={() => void transactions.fetchNextPage()}
            className="mt-4 min-h-11 rounded-lg px-4 py-2 text-sm font-medium text-primary hover:bg-primary-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
          >
            {transactions.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        )}
      </section>
    </div>
  );
}
