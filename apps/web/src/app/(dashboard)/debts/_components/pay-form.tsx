'use client';

import type {
  IAccountWithBalance,
  ICategory,
  IDebt,
  IDebtInstallment,
} from '@finance-tracker/shared';
import { useState, type FormEvent } from 'react';
import { FIELD, LABEL, PRIMARY } from '@/components/list-styles';
import { ApiError } from '@/lib/api-client';
import {
  suggestedPayment,
  toPayInput,
  type PayFormValues,
} from '@/lib/debt-form';
import { formatCurrency, todayInputValue } from '@/lib/format';
import { usePayDebt } from '@/lib/hooks/use-debts';
import { categoriesFor, usableAccounts } from '@/lib/movement-form';
import { CANCEL, CARD_NOTE, FormError } from './form-error';

export function PayForm({
  debt,
  row,
  accounts,
  categories,
  onClose,
}: {
  debt: IDebt;
  row: IDebtInstallment;
  accounts: IAccountWithBalance[];
  categories: ICategory[];
  onClose: () => void;
}) {
  const pay = usePayDebt();
  const options = usableAccounts(accounts);
  const [values, setValues] = useState({
    // an archived card is not replaced on the quiet: the person chooses
    accountId:
      (debt.accountId
        ? options.find((a) => a._id === debt.accountId)
        : options.find((a) => a.currency === debt.currency)
      )?._id ?? '',
    // `null` while untouched: it follows the account
    amount: null as string | null,
    date: todayInputValue(),
    categoryId: '',
  });
  const [error, setError] = useState<string | null>(null);

  const account = options.find((a) => a._id === values.accountId);
  const current: PayFormValues = {
    ...values,
    amount: values.amount ?? suggestedPayment(debt, row, account),
  };
  const id = (field: string) => `pay-${debt._id}-${field}`;
  const title = `Pay installment ${row.n} of ${debt.name}`;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const built = toPayInput(current, row, options);
    if ('error' in built) return setError(built.error);
    try {
      await pay.mutateAsync({ id: debt._id, input: built.input });
      onClose();
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not record the payment. Please try again.',
      );
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={title}
      className="mt-3 border-t border-zinc-200 pt-3 dark:border-zinc-800"
    >
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Installment {row.n}:{' '}
        {formatCurrency(row.totalDueMinor, debt.currency)} on the schedule.
        {debt.kind === 'card_installment' && ` ${CARD_NOTE}`}
      </p>
      <FormError message={error} />
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor={id('account')} className={LABEL}>
            Paid from
          </label>
          <select
            id={id('account')}
            autoFocus
            value={values.accountId}
            onChange={(e) =>
              setValues((previous) => ({
                ...previous,
                accountId: e.target.value,
                amount: null,
              }))
            }
            className={FIELD}
          >
            <option value="">Choose…</option>
            {options.map((option) => (
              <option key={option._id} value={option._id}>
                {option.name} ({option.currency})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={id('amount')} className={LABEL}>
            Amount that left the account ({account?.currency ?? '—'})
          </label>
          <input
            id={id('amount')}
            inputMode="decimal"
            value={current.amount}
            onChange={(e) =>
              setValues((previous) => ({
                ...previous,
                amount: e.target.value,
              }))
            }
            placeholder="0.00"
            className={FIELD}
          />
        </div>
        <div>
          <label htmlFor={id('date')} className={LABEL}>
            Date
          </label>
          <input
            id={id('date')}
            type="date"
            value={values.date}
            onChange={(e) =>
              setValues((previous) => ({ ...previous, date: e.target.value }))
            }
            className={FIELD}
          />
        </div>
        <div>
          <label htmlFor={id('category')} className={LABEL}>
            Category
          </label>
          <select
            id={id('category')}
            value={values.categoryId}
            onChange={(e) =>
              setValues((previous) => ({
                ...previous,
                categoryId: e.target.value,
              }))
            }
            className={FIELD}
          >
            <option value="">Uncategorized</option>
            {categoriesFor(categories, 'expense').map((category) => (
              <option key={category._id} value={category._id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={pay.isPending} className={PRIMARY}>
          {pay.isPending ? 'Saving…' : 'Record payment'}
        </button>
        <button type="button" onClick={onClose} className={CANCEL}>
          Cancel
        </button>
      </div>
    </form>
  );
}
