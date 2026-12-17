'use client';

import { useEffect, useRef, useState } from 'react';
import { PRIMARY } from '@/components/list-styles';
import { useAccounts } from '@/lib/hooks/use-accounts';
import { useCategories } from '@/lib/hooks/use-categories';
import { useDebts, useDebtSummary } from '@/lib/hooks/use-debts';
import { usePreferredCurrency } from '@/lib/hooks/use-preferred-currency';
import { usableAccounts } from '@/lib/movement-form';
import { DebtCard } from './_components/debt-card';
import { DebtForm } from './_components/debt-form';
import { DebtSummary } from './_components/debt-summary';

const MUTED = 'mt-4 text-sm text-zinc-500 dark:text-zinc-400';

export default function DebtsPage() {
  const { currency } = usePreferredCurrency();
  const debts = useDebts();
  const summary = useDebtSummary(currency);
  const accounts = useAccounts(true);
  const categories = useCategories();

  const [formOpen, setFormOpen] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  // closing the form unmounts the focused control: go to the button that reopens it
  useEffect(() => {
    if (wasOpen.current && !formOpen) newButton.current?.focus();
    wasOpen.current = formOpen;
  }, [formOpen]);

  const ready = accounts.data && categories.data;
  const cards = usableAccounts(accounts.data ?? []).filter(
    (account) => account.type === 'credit_card',
  );
  const failed =
    debts.isError ||
    summary.isError ||
    accounts.isError ||
    categories.isError;

  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        Debts
      </h1>
      <p className="mt-2 text-zinc-500 dark:text-zinc-400">
        Loans and card installments, and how far along each one is.
      </p>

      {failed && (
        <p role="alert" className="mt-4 text-sm text-red-600 dark:text-red-400">
          Could not load your debts. Please try again.
        </p>
      )}
      {summary.data && <DebtSummary summary={summary.data} />}

      {ready && (
        <div className="mt-6">
          {formOpen ? (
            <DebtForm cards={cards} onClose={() => setFormOpen(false)} />
          ) : (
            <button
              ref={newButton}
              type="button"
              onClick={() => setFormOpen(true)}
              className={PRIMARY}
            >
              New debt
            </button>
          )}
        </div>
      )}

      {debts.isLoading && <p className={MUTED}>Loading debts…</p>}
      {debts.data?.length === 0 && <p className={MUTED}>No debts yet.</p>}
      {ready && debts.data && debts.data.length > 0 && (
        <ul role="list" aria-label="Your debts" className="mt-4 space-y-2">
          {debts.data.map((debt) => (
            <DebtCard
              key={debt._id}
              debt={debt}
              accounts={accounts.data}
              categories={categories.data}
              // the button that stays
              onDeleted={() => newButton.current?.focus()}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
