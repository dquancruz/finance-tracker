import type { RecurringFrequency } from './schedule.types';

export const TRANSACTION_TYPES = ['income', 'expense', 'transfer'] as const;

export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/**
 * `amountMinor` is always positive and in the minor units of `currency`, which
 * is the currency of `accountId`; the direction comes from `type`.
 */
export interface ITransaction {
  _id: string;
  userId: string;
  accountId: string;
  type: TransactionType;
  amountMinor: number;
  currency: string;
  /** Calendar date, stored as UTC midnight. */
  date: Date;
  categoryId?: string;
  /** Transfers only. */
  toAccountId?: string;
  /** What arrives, only when `toAccountId` has another currency. */
  toAmountMinor?: number;
  recurringRuleId?: string;
  /** The due date of `recurringRuleId` that created it. */
  dueDate?: Date;
  debtId?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

/** The transaction a recurring rule creates on each due date. */
export interface ITransactionTemplate {
  type: TransactionType;
  accountId: string;
  amountMinor: number;
  categoryId?: string;
  toAccountId?: string;
  toAmountMinor?: number;
  notes?: string;
}

export interface IRecurringRule {
  _id: string;
  userId: string;
  description: string;
  template: ITransactionTemplate;
  frequency: RecurringFrequency;
  startDate: Date;
  nextDueDate: Date;
  endDate?: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}
