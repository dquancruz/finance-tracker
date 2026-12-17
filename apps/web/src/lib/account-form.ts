import type { AccountType, IAccountWithBalance } from '@finance-tracker/shared';
import type { CreateAccountInput, UpdateAccountInput } from './api/accounts';
import { formatCurrency } from './format';
import { parseAmount, toAmountInput } from './money-input';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Cash',
  checking: 'Checking',
  savings: 'Savings',
  credit_card: 'Credit card',
  investment: 'Investment',
};

/**
 * What the form holds. For a credit card `balance` is what is owed, so it is
 * typed as a positive number; the API stores it negative.
 */
export interface AccountFormValues {
  name: string;
  type: AccountType;
  currency: string;
  balance: string;
  creditLimit: string;
  institution: string;
}

type Built<T> = { input: T } | { error: string };

const isCard = (type: AccountType) => type === 'credit_card';

export function toFormValues(account: IAccountWithBalance): AccountFormValues {
  const { type, currency, openingBalanceMinor } = account;
  return {
    name: account.name,
    type,
    currency,
    balance: toAmountInput(
      isCard(type) ? -openingBalanceMinor : openingBalanceMinor,
      currency,
    ),
    creditLimit: toAmountInput(account.creditLimitMinor, currency),
    institution: account.institution ?? '',
  };
}

/**
 * For an account being edited: changes the type keeping the stored money, so
 * crossing to or from a card flips the sign shown.
 */
export function withType(
  values: AccountFormValues,
  type: AccountType,
): AccountFormValues {
  const balance = parseBalance(values.balance, values.currency);
  const flip =
    isCard(values.type) !== isCard(type) &&
    'amountMinor' in balance &&
    balance.amountMinor !== 0;
  if (!flip) return { ...values, type };
  const text = values.balance.trim();
  return {
    ...values,
    type,
    balance: text.startsWith('-') ? text.slice(1).trim() : `-${text}`,
  };
}

/** Like `parseAmount`, but an overdraft or a credit in favour carries a minus. */
function parseBalance(text: string, currency: string) {
  const trimmed = text.trim();
  if (!trimmed) return { amountMinor: 0 };
  const negative = trimmed.startsWith('-');
  const parsed = parseAmount(negative ? trimmed.slice(1) : trimmed, currency);
  if ('error' in parsed || !negative) return parsed;
  return { amountMinor: -parsed.amountMinor || 0 };
}

function parseFields(values: AccountFormValues) {
  const name = values.name.trim();
  if (!name) return { error: 'Name is required.' };

  const balance = parseBalance(values.balance, values.currency);
  if ('error' in balance) return balance;
  const openingBalanceMinor = isCard(values.type)
    ? -balance.amountMinor || 0
    : balance.amountMinor;

  let creditLimitMinor: number | undefined;
  if (isCard(values.type) && values.creditLimit.trim()) {
    const limit = parseAmount(values.creditLimit, values.currency);
    if ('error' in limit) return limit;
    creditLimitMinor = limit.amountMinor;
  }

  return {
    name,
    type: values.type,
    openingBalanceMinor,
    creditLimitMinor,
    institution: values.institution.trim(),
  };
}

export function toCreateInput(
  values: AccountFormValues,
): Built<CreateAccountInput> {
  const fields = parseFields(values);
  if ('error' in fields) return fields;
  const { creditLimitMinor, institution, ...rest } = fields;
  return {
    input: {
      ...rest,
      currency: values.currency,
      ...(creditLimitMinor !== undefined && { creditLimitMinor }),
      ...(institution && { institution }),
    },
  };
}

export function toUpdateInput(
  values: AccountFormValues,
): Built<UpdateAccountInput> {
  const fields = parseFields(values);
  if ('error' in fields) return fields;
  const { creditLimitMinor, institution, ...rest } = fields;
  return {
    input: {
      ...rest,
      // an emptied field is cleared; only a card has a limit
      ...(isCard(values.type) && {
        creditLimitMinor: creditLimitMinor ?? null,
      }),
      institution: institution || null,
    },
  };
}

export interface CurrencyTotal {
  currency: string;
  amount: string;
  negative: boolean;
}

/**
 * Sum of the active balances of each currency. Balances are signed, so what a
 * card owes is already subtracted. Currencies are never mixed.
 */
export function totalsByCurrency(
  accounts: IAccountWithBalance[],
): CurrencyTotal[] {
  const totals = new Map<string, number>();
  for (const { archivedAt, currency, balanceMinor } of accounts) {
    if (archivedAt) continue;
    totals.set(currency, (totals.get(currency) ?? 0) + balanceMinor);
  }
  return [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, total]) => ({
      currency,
      amount: formatCurrency(total, currency),
      negative: total < 0,
    }));
}

/**
 * Whether the new-account form and the button that opens it are shown. With no
 * active account the form is always open; nothing shows until they load.
 */
export function newAccountForm(
  accounts: IAccountWithBalance[] | undefined,
  opened: boolean,
) {
  if (!accounts) return { show: false, button: false, cancellable: false };
  const cancellable = accounts.some((account) => !account.archivedAt);
  const show = opened || !cancellable;
  return { show, button: !show, cancellable };
}

export interface BalanceView {
  label: 'Balance' | 'Owed' | 'In your favor';
  amount: string;
  negative: boolean;
  /** Cards with a limit only. */
  available?: string;
}

export function balanceView(account: IAccountWithBalance): BalanceView {
  const { balanceMinor, currency, creditLimitMinor } = account;
  if (!isCard(account.type)) {
    return {
      label: 'Balance',
      amount: formatCurrency(balanceMinor, currency),
      negative: balanceMinor < 0,
    };
  }
  return {
    label: balanceMinor > 0 ? 'In your favor' : 'Owed',
    amount: formatCurrency(Math.abs(balanceMinor), currency),
    negative: balanceMinor < 0,
    ...(creditLimitMinor !== undefined && {
      available: formatCurrency(creditLimitMinor + balanceMinor, currency),
    }),
  };
}
