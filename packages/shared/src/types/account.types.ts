export const ACCOUNT_TYPES = [
  'cash',
  'checking',
  'savings',
  'credit_card',
  'investment',
] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

/**
 * Every `*Minor` field is an integer in the smallest ISO 4217 unit of
 * `currency`. Balances are signed: what a credit card owes is negative.
 */
export interface IAccount {
  _id: string;
  userId: string;
  name: string;
  type: AccountType;
  currency: string;
  openingBalanceMinor: number;
  /** Credit cards only. */
  creditLimitMinor?: number;
  institution?: string;
  color?: string;
  icon?: string;
  archivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

/** What the API returns: the balance is derived, never stored. */
export interface IAccountWithBalance extends IAccount {
  balanceMinor: number;
}
