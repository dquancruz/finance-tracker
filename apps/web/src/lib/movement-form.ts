import {
  MAX_CATCH_UP,
  occurrenceOnOrAfter,
} from '@finance-tracker/finance-utils';
import type {
  IAccountWithBalance,
  ICategory,
  IRecurringRule,
  ITransaction,
  ITransactionTemplate,
  RecurringFrequency,
  TransactionType,
} from '@finance-tracker/shared';
import type {
  CreateRecurringRuleInput,
  UpdateRecurringRuleInput,
} from './api/recurring-rules';
import type {
  CreateTransactionInput,
  UpdateTransactionInput,
} from './api/transactions';
import { toDateInputValue } from './format';
import { parseAmount, toAmountInput } from './money-input';

export const TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
};

export const FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

export interface MovementFormValues {
  type: TransactionType;
  accountId: string;
  toAccountId: string;
  amount: string;
  /** What arrives, for a transfer between currencies. */
  toAmount: string;
  /** For a new rule, its start date. */
  date: string;
  categoryId: string;
  notes: string;
  repeat: boolean;
  description: string;
  frequency: RecurringFrequency;
  endDate: string;
}

type Built<T> = { input: T } | { error: string };

export function emptyValues(today: string): MovementFormValues {
  return {
    type: 'expense',
    accountId: '',
    toAccountId: '',
    amount: '',
    toAmount: '',
    date: today,
    categoryId: '',
    notes: '',
    repeat: false,
    description: '',
    frequency: 'monthly',
    endDate: '',
  };
}

const currencyOf = (accounts: IAccountWithBalance[], id: string) =>
  accounts.find((account) => account._id === id)?.currency;

/** What arrives was typed for one pair of accounts: another one clears it. */
export function withAccount(
  values: MovementFormValues,
  field: 'accountId' | 'toAccountId',
  accountId: string,
): MovementFormValues {
  return { ...values, [field]: accountId, toAmount: '' };
}

/** Whether a transfer also needs the amount that arrives. */
export function isCrossCurrency(
  values: MovementFormValues,
  accounts: IAccountWithBalance[],
): boolean {
  if (values.type !== 'transfer') return false;
  const from = currencyOf(accounts, values.accountId);
  const to = currencyOf(accounts, values.toAccountId);
  return Boolean(from && to && from !== to);
}

function positiveAmount(text: string, currency: string) {
  const parsed = parseAmount(text, currency);
  if ('amountMinor' in parsed && parsed.amountMinor === 0) {
    return { error: 'The amount must be more than zero.' };
  }
  return parsed;
}

function parseTemplate(
  values: MovementFormValues,
  accounts: IAccountWithBalance[],
): Built<ITransactionTemplate> {
  const currency = currencyOf(accounts, values.accountId);
  if (!currency) return { error: 'Choose an account.' };

  const amount = positiveAmount(values.amount, currency);
  if ('error' in amount) return amount;
  const input: ITransactionTemplate = {
    type: values.type,
    accountId: values.accountId,
    amountMinor: amount.amountMinor,
  };

  if (values.type === 'transfer') {
    const toCurrency = currencyOf(accounts, values.toAccountId);
    if (!toCurrency) return { error: 'Choose the account that receives it.' };
    if (values.toAccountId === values.accountId) {
      return { error: 'Choose two different accounts.' };
    }
    input.toAccountId = values.toAccountId;
    if (toCurrency !== currency) {
      const received = positiveAmount(values.toAmount, toCurrency);
      if ('error' in received) return received;
      input.toAmountMinor = received.amountMinor;
    }
  } else if (values.categoryId) {
    input.categoryId = values.categoryId;
  }

  const notes = values.notes.trim();
  if (notes) input.notes = notes;
  return { input };
}

export function toTransactionInput(
  values: MovementFormValues,
  accounts: IAccountWithBalance[],
): Built<CreateTransactionInput> {
  const template = parseTemplate(values, accounts);
  if ('error' in template) return template;
  if (!values.date) return { error: 'Choose a date.' };
  return { input: { ...template.input, date: values.date } };
}

/** A debt payment keeps its account and amount: they are not sent. */
export function toTransactionUpdate(
  values: MovementFormValues,
  accounts: IAccountWithBalance[],
  isDebtPayment: boolean,
): Built<UpdateTransactionInput> {
  if (!values.date) return { error: 'Choose a date.' };
  const cleared = {
    date: values.date,
    notes: values.notes.trim() || null,
    ...(values.type !== 'transfer' && {
      categoryId: values.categoryId || null,
    }),
  };
  if (isDebtPayment) return { input: cleared };

  const template = parseTemplate(values, accounts);
  if ('error' in template) return template;
  const { accountId, amountMinor, toAccountId, toAmountMinor } = template.input;
  return {
    input: {
      ...cleared,
      accountId,
      amountMinor,
      ...(toAccountId && { toAccountId }),
      ...(toAmountMinor !== undefined && { toAmountMinor }),
    },
  };
}

function parseRuleFields(
  values: MovementFormValues,
): Built<{ description: string; frequency: RecurringFrequency }> {
  const description = values.description.trim();
  if (!description) return { error: 'Describe what repeats.' };
  if (values.endDate && values.endDate < values.date) {
    return { error: 'The end date cannot be before the start date.' };
  }
  return { input: { description, frequency: values.frequency } };
}

export function toRuleInput(
  values: MovementFormValues,
  accounts: IAccountWithBalance[],
): Built<CreateRecurringRuleInput> {
  if (!values.date) return { error: 'Choose a start date.' };
  const template = parseTemplate(values, accounts);
  if ('error' in template) return template;
  const fields = parseRuleFields(values);
  if ('error' in fields) return fields;
  return {
    input: {
      ...fields.input,
      template: template.input,
      startDate: values.date,
      ...(values.endDate && { endDate: values.endDate }),
    },
  };
}

export function toRuleUpdate(
  values: MovementFormValues,
  accounts: IAccountWithBalance[],
): Built<UpdateRecurringRuleInput> {
  const template = parseTemplate(values, accounts);
  if ('error' in template) return template;
  const fields = parseRuleFields(values);
  if ('error' in fields) return fields;
  return {
    input: {
      ...fields.input,
      template: template.input,
      endDate: values.endDate || null,
    },
  };
}

function templateValues(
  template: ITransactionTemplate,
  accounts: IAccountWithBalance[],
) {
  const currency = currencyOf(accounts, template.accountId) ?? '';
  const toCurrency = currencyOf(accounts, template.toAccountId ?? '');
  return {
    type: template.type,
    accountId: template.accountId,
    toAccountId: template.toAccountId ?? '',
    amount: toAmountInput(template.amountMinor, currency),
    toAmount: toCurrency
      ? toAmountInput(template.toAmountMinor, toCurrency)
      : '',
    categoryId: template.categoryId ?? '',
    notes: template.notes ?? '',
  };
}

export function transactionValues(
  transaction: ITransaction,
  accounts: IAccountWithBalance[],
): MovementFormValues {
  const date = toDateInputValue(transaction.date);
  return { ...emptyValues(date), ...templateValues(transaction, accounts) };
}

export function ruleValues(
  rule: IRecurringRule,
  accounts: IAccountWithBalance[],
): MovementFormValues {
  return {
    ...emptyValues(toDateInputValue(rule.startDate)),
    ...templateValues(rule.template, accounts),
    repeat: true,
    description: rule.description,
    frequency: rule.frequency,
    endDate: rule.endDate ? toDateInputValue(rule.endDate) : '',
  };
}

/** Active accounts, plus the archived ones the movement already uses. */
export function usableAccounts(
  accounts: IAccountWithBalance[],
  kept: (string | undefined)[] = [],
) {
  return accounts.filter(
    (account) => !account.archivedAt || kept.includes(account._id),
  );
}

export function categoriesFor(categories: ICategory[], type: TransactionType) {
  return categories.filter(
    (category) => (category.kind ?? 'expense') === type,
  );
}

/**
 * For a rule that starts before today: how many movements creating it makes at
 * once. `more` when the rest are left for the following days. `null` otherwise.
 */
export function backfill(
  startDate: string,
  frequency: RecurringFrequency,
  endDate: string,
  today: string,
): { count: number; more: boolean } | null {
  if (!startDate || startDate >= today) return null;
  const start = new Date(startDate);
  const until = new Date(endDate && endDate < today ? endDate : today);
  let due = start;
  let count = 0;
  while (due <= until && count < MAX_CATCH_UP) {
    count += 1;
    due = occurrenceOnOrAfter(start, frequency, new Date(due.getTime() + 1));
  }
  return count > 0 ? { count, more: due <= until } : null;
}

export function backfillMessage({
  count,
  more,
}: {
  count: number;
  more: boolean;
}): string {
  const movements = count === 1 ? '1 movement' : `${count} movements`;
  return more
    ? `The start date is in the past: this creates ${movements} now and the rest over the following days.`
    : `The start date is in the past: this creates ${movements} now.`;
}
