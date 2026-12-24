import type { InterestType } from './schedule.types';

export const DEBT_KINDS = ['loan', 'card_installment'] as const;

/** `card_installment` is a purchase paid in installments on a credit card. */
export type DebtKind = (typeof DEBT_KINDS)[number];

export interface IDebtInstallment {
  n: number;
  dueDate: Date;
  principalMinor: number;
  interestMinor: number;
  totalDueMinor: number;
  paidAt?: Date;
  /** The expense that paid it. */
  transactionId?: string;
  /** Paid before or outside the app: no expense was created. */
  paidExternally?: boolean;
  /** What that expense was, when it is in the debt's currency. */
  paidMinor?: number;
}

/** Every `*Minor` field is in the minor units of `currency`. */
export interface IDebt {
  _id: string;
  userId: string;
  kind: DebtKind;
  name: string;
  lender?: string;
  /** The credit card, for `card_installment`. */
  accountId?: string;
  currency: string;
  principalMinor: number;
  /** Annual rate as a fraction: 0.18 is 18%. */
  interestRate?: number;
  interestType: InterestType;
  numInstallments: number;
  startDate: Date;
  schedule: IDebtInstallment[];
  closedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

/**
 * Amounts in minor units of `currency`. What cannot be converted is left out
 * and counted, never taken as zero.
 */
export interface IDebtSummary {
  currency: string;
  /** Principal of the unpaid installments, without future interest. */
  outstandingPrincipalMinor: number;
  /** Installments due this calendar month, paid or not. */
  monthInstallmentsMinor: number;
  /** Income of the three months before this one, divided by three. */
  averageMonthlyIncomeMinor: number;
  /** `monthInstallmentsMinor` over that average; `null` without income. */
  committedIncomePercentage: number | null;
  unconvertedDebts: number;
  unconvertedIncome: number;
}
