'use client';

import type { IDebt, InterestType } from '@finance-tracker/shared';
import { useState, type FormEvent } from 'react';
import { FIELD, LABEL, PRIMARY } from '@/components/list-styles';
import { ApiError } from '@/lib/api-client';
import {
  debtEditValues,
  INTEREST_LABELS,
  toDebtUpdate,
} from '@/lib/debt-form';
import { useUpdateDebt } from '@/lib/hooks/use-debts';
import { CANCEL, FormError } from './form-error';

export function DebtEditForm({
  debt,
  onClose,
}: {
  debt: IDebt;
  onClose: () => void;
}) {
  const update = useUpdateDebt();
  const [values, setValues] = useState(() => debtEditValues(debt));
  const [error, setError] = useState<string | null>(null);
  const id = (field: string) => `debt-${debt._id}-${field}`;
  const set = (field: keyof typeof values) => (value: string) =>
    setValues((previous) => ({ ...previous, [field]: value }));

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const built = toDebtUpdate(values, debt);
    if ('error' in built) return setError(built.error);
    try {
      await update.mutateAsync({ id: debt._id, input: built.input });
      onClose();
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not save the debt. Please try again.',
      );
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={`Edit ${debt.name}`}
      className="rounded-xl border border-zinc-200 bg-surface p-4 shadow-sm dark:border-zinc-800"
    >
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Amounts, dates and currency cannot change. A new rate recalculates the
        unpaid installments.
      </p>
      <FormError message={error} />
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor={id('name')} className={LABEL}>
            Name
          </label>
          <input
            id={id('name')}
            autoFocus
            value={values.name}
            maxLength={100}
            onChange={(e) => set('name')(e.target.value)}
            className={FIELD}
          />
        </div>
        <div>
          <label htmlFor={id('lender')} className={LABEL}>
            Lender
          </label>
          <input
            id={id('lender')}
            value={values.lender}
            maxLength={60}
            onChange={(e) => set('lender')(e.target.value)}
            className={FIELD}
          />
        </div>
        <div>
          <label htmlFor={id('interest')} className={LABEL}>
            Interest
          </label>
          <select
            id={id('interest')}
            value={values.interestType}
            onChange={(e) =>
              set('interestType')(e.target.value as InterestType)
            }
            className={FIELD}
          >
            {Object.entries(INTEREST_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {values.interestType !== 'none' && (
          <div>
            <label htmlFor={id('rate')} className={LABEL}>
              Annual interest rate (%)
            </label>
            <input
              id={id('rate')}
              inputMode="decimal"
              value={values.rate}
              onChange={(e) => set('rate')(e.target.value)}
              className={FIELD}
            />
          </div>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={update.isPending} className={PRIMARY}>
          {update.isPending ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" onClick={onClose} className={CANCEL}>
          Cancel
        </button>
      </div>
    </form>
  );
}
