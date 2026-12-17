import type {
  IAccountWithBalance,
  ICategory,
  IRecurringRule,
  ITransactionTemplate,
} from '@finance-tracker/shared';
import { formatCurrency, toDateInputValue } from './format';

export interface MovementView {
  title: string;
  accounts: string;
  amount: string;
  tone: 'income' | 'expense' | 'transfer';
}

/** How a transaction, or the template of a rule, reads in a list. */
export function movementView(
  movement: ITransactionTemplate,
  accounts: IAccountWithBalance[],
  categories: ICategory[],
): MovementView {
  const from = accounts.find((account) => account._id === movement.accountId);
  const to = accounts.find((account) => account._id === movement.toAccountId);
  const money = formatCurrency(movement.amountMinor, from?.currency);

  if (movement.type === 'transfer') {
    const received =
      movement.toAmountMinor !== undefined && to
        ? ` → ${formatCurrency(movement.toAmountMinor, to.currency)}`
        : '';
    return {
      title: 'Transfer',
      accounts: `${from?.name ?? '—'} → ${to?.name ?? '—'}`,
      amount: `${money}${received}`,
      tone: 'transfer',
    };
  }
  const category = categories.find((c) => c._id === movement.categoryId);
  return {
    title: category?.name ?? 'Uncategorized',
    accounts: from?.name ?? '—',
    amount: `${movement.type === 'income' ? '+' : '-'}${money}`,
    tone: movement.type,
  };
}

export type RuleStatus = 'active' | 'paused' | 'finished';

export function ruleStatus(rule: IRecurringRule): RuleStatus {
  const ended =
    rule.endDate &&
    toDateInputValue(rule.nextDueDate) > toDateInputValue(rule.endDate);
  if (ended) return 'finished';
  return rule.isActive ? 'active' : 'paused';
}

/** `value` of a month filter is `YYYY-MM`; both ends of the month included. */
export function monthRange(value: string) {
  if (!value) return {};
  const [year, month] = value.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { dateFrom: `${value}-01`, dateTo: `${value}-${last}` };
}

/** Next month, this one and the three years before, newest first. */
export function monthOptions(today: string) {
  const [year, month] = today.split('-').map(Number);
  const label = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return Array.from({ length: 38 }, (_, index) => {
    // `month` is 1-based, so this index is already next month
    const date = new Date(Date.UTC(year, month - index, 1));
    return {
      value: date.toISOString().slice(0, 7),
      label: label.format(date),
    };
  });
}
