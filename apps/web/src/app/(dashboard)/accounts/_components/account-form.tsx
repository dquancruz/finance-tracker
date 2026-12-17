'use client';

import { ACCOUNT_TYPES, type AccountType, type IAccountWithBalance } from '@finance-tracker/shared';
import { useState, type FormEvent } from 'react';
import { CurrencySelect } from '@/components/currency-select';
import {
  ACCOUNT_TYPE_LABELS,
  toCreateInput,
  toFormValues,
  toUpdateInput,
  withType,
  type AccountFormValues,
} from '@/lib/account-form';
import { ApiError } from '@/lib/api-client';
import { useCreateAccount, useUpdateAccount } from '@/lib/hooks/use-accounts';
import { usePreferredCurrency } from '@/lib/hooks/use-preferred-currency';

const FIELD =
  'mt-1 block w-full rounded-lg border border-zinc-300 bg-surface px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-zinc-700';
const LABEL = 'block text-xs font-medium text-zinc-700 dark:text-zinc-300';

const EMPTY = {
  name: '',
  type: 'checking' as AccountType,
  balance: '',
  creditLimit: '',
  institution: '',
};

/** Creates an account, or edits `account` when given. */
export function AccountForm({
  account,
  autoFocus,
  onDone,
  onCancel,
}: {
  account?: IAccountWithBalance;
  /** When a button opened the form and went away with it. */
  autoFocus?: boolean;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const createAccount = useCreateAccount();
  const updateAccount = useUpdateAccount();
  const { currency: preferred } = usePreferredCurrency();
  // empty until picked, so that it follows the preferred currency once loaded
  const [values, setValues] = useState<AccountFormValues>(() =>
    account ? toFormValues(account) : { ...EMPTY, currency: '' },
  );
  const [error, setError] = useState<string | null>(null);

  const current = { ...values, currency: values.currency || preferred };
  const isCard = current.type === 'credit_card';
  const id = (field: string) => `account-${account?._id ?? 'new'}-${field}`;
  const set = (field: keyof AccountFormValues) => (value: string) =>
    setValues((previous) => ({ ...previous, [field]: value }));
  const pending = createAccount.isPending || updateAccount.isPending;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    try {
      if (account) {
        const built = toUpdateInput(current);
        if ('error' in built) return setError(built.error);
        await updateAccount.mutateAsync({ id: account._id, input: built.input });
      } else {
        const built = toCreateInput(current);
        if ('error' in built) return setError(built.error);
        await createAccount.mutateAsync(built.input);
        setValues({ ...EMPTY, currency: values.currency });
      }
      onDone?.();
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not save the account. Please try again.',
      );
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-xl border border-zinc-200 bg-surface p-4 shadow-sm sm:p-6 dark:border-zinc-800"
      aria-label={account ? `Edit ${account.name}` : 'Create account'}
    >
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
        {account ? `Edit ${account.name}` : 'New account'}
      </h2>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400"
        >
          {error}
        </div>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor={id('name')} className={LABEL}>
            Name
          </label>
          <input
            id={id('name')}
            autoFocus={autoFocus}
            value={values.name}
            onChange={(e) => set('name')(e.target.value)}
            maxLength={60}
            required
            placeholder="Main checking"
            className={FIELD}
          />
        </div>

        <div>
          <label htmlFor={id('type')} className={LABEL}>
            Type
          </label>
          <select
            id={id('type')}
            value={values.type}
            onChange={(e) => {
              const type = e.target.value as AccountType;
              // a new account has no stored money: what was typed stays as typed
              setValues((previous) =>
                account
                  ? withType({ ...previous, currency: current.currency }, type)
                  : { ...previous, type },
              );
            }}
            className={FIELD}
          >
            {ACCOUNT_TYPES.map((type) => (
              <option key={type} value={type}>
                {ACCOUNT_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>

        {!account && (
          <div>
            <label htmlFor={id('currency')} className={LABEL}>
              Currency (cannot be changed later)
            </label>
            <CurrencySelect
              id={id('currency')}
              value={current.currency}
              onChange={set('currency')}
            />
          </div>
        )}

        <div>
          <label htmlFor={id('balance')} className={LABEL}>
            {isCard ? 'Amount you owe at the start' : 'Opening balance'} ({current.currency})
          </label>
          <input
            id={id('balance')}
            inputMode="decimal"
            value={values.balance}
            onChange={(e) => set('balance')(e.target.value)}
            placeholder="0.00"
            aria-describedby={id('balance-hint')}
            className={FIELD}
          />
          <p id={id('balance-hint')} className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {isCard
              ? 'Leave out installments you will register as debts.'
              : 'Before the movements you record here. Use a minus for an overdraft.'}
          </p>
        </div>

        {isCard && (
          <div>
            <label htmlFor={id('limit')} className={LABEL}>
              Credit limit ({current.currency})
            </label>
            <input
              id={id('limit')}
              inputMode="decimal"
              value={values.creditLimit}
              onChange={(e) => set('creditLimit')(e.target.value)}
              placeholder="Optional"
              className={FIELD}
            />
          </div>
        )}

        <div>
          <label htmlFor={id('institution')} className={LABEL}>
            Bank or institution
          </label>
          <input
            id={id('institution')}
            value={values.institution}
            onChange={(e) => set('institution')(e.target.value)}
            maxLength={60}
            placeholder="Optional"
            className={FIELD}
          />
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 disabled:opacity-60 dark:focus-visible:ring-offset-zinc-900"
        >
          {pending ? 'Saving…' : account ? 'Save changes' : 'Add account'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-lg px-4 py-2 text-sm text-zinc-500 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
