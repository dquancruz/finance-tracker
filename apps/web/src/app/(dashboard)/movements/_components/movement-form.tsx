'use client';

import {
  TRANSACTION_TYPES,
  type IAccountWithBalance,
  type ICategory,
  type IRecurringRule,
  type ITransaction,
  type RecurringFrequency,
  type TransactionType,
} from '@finance-tracker/shared';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api-client';
import { todayInputValue } from '@/lib/format';
import {
  useCreateRecurringRule,
  useCreateTransaction,
  useUpdateRecurringRule,
  useUpdateTransaction,
} from '@/lib/hooks/use-movements';
import {
  backfill,
  backfillMessage,
  categoriesFor,
  emptyValues,
  FREQUENCY_LABELS,
  isCrossCurrency,
  ruleValues,
  toRuleInput,
  toRuleUpdate,
  toTransactionInput,
  toTransactionUpdate,
  transactionValues,
  TYPE_LABELS,
  usableAccounts,
  withAccount,
  type MovementFormValues,
} from '@/lib/movement-form';
import { FIELD, LABEL, PRIMARY } from '@/components/list-styles';

interface MovementFormProps {
  /** Archived ones included: an edited movement may use one. */
  accounts: IAccountWithBalance[];
  categories: ICategory[];
  transaction?: ITransaction;
  rule?: IRecurringRule;
  onClose: () => void;
}

/** Records a movement or a rule, or edits the one given. */
export function MovementForm({
  accounts,
  categories,
  transaction,
  rule,
  onClose,
}: MovementFormProps) {
  const createTransaction = useCreateTransaction();
  const updateTransaction = useUpdateTransaction();
  const createRule = useCreateRecurringRule();
  const updateRule = useUpdateRecurringRule();

  const editing = transaction ?? rule;
  const stored = transaction ?? rule?.template;
  const options = usableAccounts(accounts, [
    stored?.accountId,
    stored?.toAccountId,
  ]);
  const [values, setValues] = useState<MovementFormValues>(() => {
    if (transaction) return transactionValues(transaction, accounts);
    if (rule) return ruleValues(rule, accounts);
    return emptyValues(todayInputValue());
  });
  const [error, setError] = useState<string | null>(null);

  const current = {
    ...values,
    accountId: values.accountId || options[0]?._id || '',
  };
  const isTransfer = current.type === 'transfer';
  const isDebtPayment = Boolean(transaction?.debtId);
  const repeats = current.repeat;
  const currency = (id: string) =>
    accounts.find((account) => account._id === id)?.currency;
  const matching = categoriesFor(categories, current.type);
  const past =
    !editing && repeats
      ? backfill(
          current.date,
          current.frequency,
          current.endDate,
          todayInputValue(),
        )
      : null;
  const pending = [
    createTransaction,
    updateTransaction,
    createRule,
    updateRule,
  ].some((mutation) => mutation.isPending);

  const id = (field: string) =>
    `movement-${editing?._id ?? 'new'}-${field}`;
  const set =
    <K extends keyof MovementFormValues>(field: K) =>
    (value: MovementFormValues[K]) =>
      setValues((previous) => ({ ...previous, [field]: value }));

  /** The request to make, or `null` when the form says why not. */
  function request(): (() => Promise<unknown>) | null {
    const fail = (message: string) => {
      setError(message);
      return null;
    };
    if (rule) {
      const built = toRuleUpdate(current, accounts);
      if ('error' in built) return fail(built.error);
      return () =>
        updateRule.mutateAsync({ id: rule._id, input: built.input });
    }
    if (transaction) {
      const built = toTransactionUpdate(current, accounts, isDebtPayment);
      if ('error' in built) return fail(built.error);
      return () =>
        updateTransaction.mutateAsync({
          id: transaction._id,
          input: built.input,
        });
    }
    if (repeats) {
      const built = toRuleInput(current, accounts);
      if ('error' in built) return fail(built.error);
      if (
        past &&
        !window.confirm(`${backfillMessage(past)} Create the rule?`)
      ) {
        return null;
      }
      return () => createRule.mutateAsync(built.input);
    }
    const built = toTransactionInput(current, accounts);
    if ('error' in built) return fail(built.error);
    return () => createTransaction.mutateAsync(built.input);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const send = request();
    if (!send) return;
    try {
      await send();
      onClose();
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not save. Please try again.',
      );
    }
  }

  const title = rule
    ? 'Edit recurring movement'
    : transaction
      ? 'Edit movement'
      : 'New movement';

  const accountSelect = (
    field: 'accountId' | 'toAccountId',
    label: string,
  ) => (
    <div>
      <label htmlFor={id(field)} className={LABEL}>
        {label}
      </label>
      <select
        id={id(field)}
        value={current[field]}
        disabled={isDebtPayment}
        // editing: the type cannot take focus
        autoFocus={field === 'accountId' && Boolean(editing)}
        onChange={(e) =>
          setValues((previous) => withAccount(previous, field, e.target.value))
        }
        className={FIELD}
      >
        {field === 'toAccountId' && <option value="">Choose…</option>}
        {options.map((account) => (
          <option key={account._id} value={account._id}>
            {account.name} ({account.currency})
          </option>
        ))}
      </select>
    </div>
  );

  const amountInput = (
    field: 'amount' | 'toAmount',
    label: string,
    accountId: string,
  ) => (
    <div>
      <label htmlFor={id(field)} className={LABEL}>
        {label} ({currency(accountId) ?? '—'})
      </label>
      <input
        id={id(field)}
        inputMode="decimal"
        value={current[field]}
        disabled={isDebtPayment}
        onChange={(e) => set(field)(e.target.value)}
        placeholder="0.00"
        className={FIELD}
      />
    </div>
  );

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={title}
      className="rounded-xl border border-zinc-200 bg-surface p-4 shadow-sm sm:p-6 dark:border-zinc-800"
    >
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
        {title}
      </h2>
      {error && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400"
        >
          {error}
        </div>
      )}
      {isDebtPayment && (
        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
          This pays a debt: its account and amount cannot change.
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor={id('type')} className={LABEL}>
            Type
          </label>
          <select
            id={id('type')}
            // the button that opened the form is gone
            autoFocus={!editing}
            value={current.type}
            disabled={Boolean(editing)}
            onChange={(e) =>
              setValues((previous) => ({
                ...previous,
                type: e.target.value as TransactionType,
                categoryId: '',
              }))
            }
            className={FIELD}
          >
            {TRANSACTION_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>

        {accountSelect('accountId', isTransfer ? 'From account' : 'Account')}
        {isTransfer && accountSelect('toAccountId', 'To account')}
        {amountInput(
          'amount',
          isTransfer ? 'Amount sent' : 'Amount',
          current.accountId,
        )}
        {isCrossCurrency(current, accounts) &&
          amountInput('toAmount', 'Amount received', current.toAccountId)}

        <div>
          <label htmlFor={id('date')} className={LABEL}>
            {repeats ? 'Start date' : 'Date'}
          </label>
          <input
            id={id('date')}
            type="date"
            autoFocus={isDebtPayment}
            value={current.date}
            disabled={Boolean(rule)}
            onChange={(e) => set('date')(e.target.value)}
            className={FIELD}
          />
        </div>

        {!isTransfer && (
          <div>
            <label htmlFor={id('category')} className={LABEL}>
              Category
            </label>
            <select
              id={id('category')}
              value={current.categoryId}
              onChange={(e) => set('categoryId')(e.target.value)}
              className={FIELD}
            >
              <option value="">Uncategorized</option>
              {matching.map((category) => (
                <option key={category._id} value={category._id}>
                  {category.name}
                </option>
              ))}
              {current.categoryId &&
                !matching.some((c) => c._id === current.categoryId) && (
                  <option value={current.categoryId}>Deleted category</option>
                )}
            </select>
          </div>
        )}

        <div>
          <label htmlFor={id('notes')} className={LABEL}>
            Note
          </label>
          <input
            id={id('notes')}
            value={current.notes}
            onChange={(e) => set('notes')(e.target.value)}
            maxLength={500}
            placeholder="Optional"
            className={FIELD}
          />
        </div>
      </div>

      {!editing && (
        <label className="mt-4 flex min-h-11 items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={repeats}
            onChange={(e) => set('repeat')(e.target.checked)}
            className="h-4 w-4 accent-teal-600"
          />
          Repeat
        </label>
      )}

      {repeats && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor={id('description')} className={LABEL}>
              Description
            </label>
            <input
              id={id('description')}
              value={current.description}
              onChange={(e) => set('description')(e.target.value)}
              maxLength={100}
              placeholder="Rent"
              className={FIELD}
            />
          </div>
          <div>
            <label htmlFor={id('frequency')} className={LABEL}>
              Frequency
            </label>
            <select
              id={id('frequency')}
              value={current.frequency}
              onChange={(e) =>
                set('frequency')(e.target.value as RecurringFrequency)
              }
              className={FIELD}
            >
              {Object.entries(FREQUENCY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={id('end')} className={LABEL}>
              End date (optional)
            </label>
            <input
              id={id('end')}
              type="date"
              value={current.endDate}
              onChange={(e) => set('endDate')(e.target.value)}
              className={FIELD}
            />
          </div>
        </div>
      )}
      <p
        aria-live="polite"
        className="mt-2 text-xs text-amber-700 dark:text-amber-400"
      >
        {past && backfillMessage(past)}
      </p>

      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={pending} className={PRIMARY}>
          {pending ? 'Saving…' : editing ? 'Save changes' : 'Add'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-lg px-4 py-2 text-sm text-zinc-500 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
