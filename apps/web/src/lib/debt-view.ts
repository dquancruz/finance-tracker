import type { IDebt, IDebtInstallment } from '@finance-tracker/shared';
import { formatCurrency } from './format';

export function debtProgress(debt: IDebt) {
  const unpaid = debt.schedule.filter((row) => !row.paidAt);
  return {
    paid: debt.schedule.length - unpaid.length,
    total: debt.schedule.length,
    next: unpaid[0],
    /** Principal still owed, without future interest. */
    outstandingMinor: unpaid.reduce((sum, row) => sum + row.principalMinor, 0),
  };
}

export function installmentStatus(row: IDebtInstallment, today: string) {
  if (row.paidExternally) return 'Paid outside the app';
  if (row.paidAt) return 'Paid';
  return new Date(row.dueDate).toISOString().slice(0, 10) < today
    ? 'Overdue'
    : 'Pending';
}

/** Whether its date has come: `today` is `YYYY-MM-DD`. */
export function isDue(row: IDebtInstallment, today: string): boolean {
  return new Date(row.dueDate).toISOString().slice(0, 10) <= today;
}

/** How a payment differed from the table, e.g. insurance the bank adds. */
export function scheduleDifference(
  row: IDebtInstallment,
  currency: string,
): string | null {
  if (row.paidMinor === undefined) return null;
  const difference = row.paidMinor - row.totalDueMinor;
  if (difference === 0) return null;
  const sign = difference > 0 ? '+' : '-';
  return `${sign}${formatCurrency(Math.abs(difference), currency)} vs. schedule`;
}
