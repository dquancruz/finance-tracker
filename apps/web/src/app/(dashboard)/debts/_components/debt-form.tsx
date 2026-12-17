'use client';

import {
  DEBT_KINDS,
  type DebtKind,
  type IAccountWithBalance,
  type InterestType,
} from '@finance-tracker/shared';
import { useState, type FormEvent } from 'react';
import { CurrencySelect } from '@/components/currency-select';
import { FIELD, LABEL, PRIMARY } from '@/components/list-styles';
import { ApiError } from '@/lib/api-client';
import {
  emptyDebt,
  INTEREST_LABELS,
  KIND_LABELS,
  pastDue,
  previewSchedule,
  toDebtInput,
  withKind,
  type DebtFormValues,
} from '@/lib/debt-form';
import { todayInputValue } from '@/lib/format';
import { useCreateDebt } from '@/lib/hooks/use-debts';
import { usePreferredCurrency } from '@/lib/hooks/use-preferred-currency';
import { CANCEL, CARD_NOTE, FormError } from './form-error';
import { ScheduleTable } from './schedule-table';

export function DebtForm({
  cards,
  onClose,
}: {
  /** Active credit cards. */
  cards: IAccountWithBalance[];
  onClose: () => void;
}) {
  const create = useCreateDebt();
  const { currency: preferred } = usePreferredCurrency();
  const today = todayInputValue();
  // the currency is empty until picked, to follow the preferred one once loaded
  const [values, setValues] = useState<DebtFormValues>(() =>
    emptyDebt(today, ''),
  );
  const [error, setError] = useState<string | null>(null);

  const isCard = values.kind === 'card_installment';
  const card = cards.find((account) => account._id === values.accountId);
  const current = {
    ...values,
    currency: (isCard && card?.currency) || values.currency || preferred,
  };
  const rows = previewSchedule(current);
  const overdue = rows ? pastDue(rows, today) : 0;
  const paid = Number(current.paidInstallments) || 0;
  const id = (field: string) => `debt-${field}`;
  const set = (field: keyof DebtFormValues) => (value: string) =>
    setValues((previous) => ({ ...previous, [field]: value }));

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const built = toDebtInput(current, cards);
    if ('error' in built) return setError(built.error);
    try {
      await create.mutateAsync(built.input);
      onClose();
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not save the debt. Please try again.',
      );
    }
  }

  const input = (
    field: keyof DebtFormValues,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <div>
      <label htmlFor={id(field)} className={LABEL}>
        {label}
      </label>
      <input
        id={id(field)}
        value={current[field]}
        onChange={(e) => set(field)(e.target.value)}
        className={FIELD}
        {...props}
      />
    </div>
  );

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="New debt"
      className="rounded-xl border border-zinc-200 bg-surface p-4 shadow-sm sm:p-6 dark:border-zinc-800"
    >
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
        New debt
      </h2>
      <FormError message={error} />

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor={id('kind')} className={LABEL}>
            Kind
          </label>
          <select
            id={id('kind')}
            // the button that opened the form is gone
            autoFocus
            value={values.kind}
            onChange={(e) =>
              setValues((previous) =>
                withKind(previous, e.target.value as DebtKind),
              )
            }
            className={FIELD}
          >
            {DEBT_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </div>
        {input('name', 'Name', {
          maxLength: 100,
          placeholder: isCard ? 'Phone' : 'Car loan',
        })}
        {isCard ? (
          <div>
            <label htmlFor={id('card')} className={LABEL}>
              Credit card
            </label>
            <select
              id={id('card')}
              value={values.accountId}
              onChange={(e) => set('accountId')(e.target.value)}
              className={FIELD}
            >
              <option value="">Choose…</option>
              {cards.map((account) => (
                <option key={account._id} value={account._id}>
                  {account.name} ({account.currency})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label htmlFor={id('currency')} className={LABEL}>
              Currency
            </label>
            <CurrencySelect
              id={id('currency')}
              value={current.currency}
              onChange={set('currency')}
            />
          </div>
        )}
        {input('lender', isCard ? 'Store' : 'Lender', {
          maxLength: 60,
          placeholder: 'Optional',
        })}
        {input('principal', `Amount financed (${current.currency})`, {
          inputMode: 'decimal',
          placeholder: '0.00',
        })}
        {input('numInstallments', 'Monthly installments', {
          inputMode: 'numeric',
          placeholder: '12',
        })}
        {input('startDate', isCard ? 'Purchase date' : 'Disbursement date', {
          type: 'date',
        })}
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
        {values.interestType !== 'none' &&
          input('rate', 'Annual interest rate (%)', {
            inputMode: 'decimal',
            placeholder: '12',
          })}
        {input('paidInstallments', 'Already paid before using the app', {
          inputMode: 'numeric',
          placeholder: '0',
        })}
      </div>

      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
        The first installment is due one month after the date.
        {isCard && ` ${CARD_NOTE}`}
      </p>
      {overdue > 0 && overdue !== paid && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-amber-700 dark:text-amber-400">
          {overdue === 1
            ? '1 installment is already past due.'
            : `${overdue} installments are already past due.`}
          <button
            type="button"
            onClick={() => {
              set('paidInstallments')(String(overdue));
              // this button goes away
              document.getElementById(id('paidInstallments'))?.focus();
            }}
            className="min-h-11 rounded-md px-3 font-medium text-teal-600 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-teal-400"
          >
            Mark {overdue} as paid
          </button>
        </p>
      )}

      {rows && (
        <ScheduleTable
          label="Schedule preview"
          currency={current.currency}
          today={today}
          rows={rows.map((row, index) =>
            index < paid
              ? { ...row, paidAt: row.dueDate, paidExternally: true }
              : row,
          )}
        />
      )}

      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={create.isPending} className={PRIMARY}>
          {create.isPending ? 'Saving…' : 'Add debt'}
        </button>
        <button type="button" onClick={onClose} className={CANCEL}>
          Cancel
        </button>
      </div>
    </form>
  );
}
