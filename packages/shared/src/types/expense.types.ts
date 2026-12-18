export type ExpenseType = 'simple' | 'recurring' | 'installment';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type InterestType = 'none' | 'simple' | 'compound';

/**
 * Every `*Minor` field is an integer in the currency's smallest ISO 4217 unit
 * (centavos for GTQ, whole yen for JPY, thousandths for KWD).
 */
export interface IExpenseBase {
  _id: string;
  userId: string;
  categoryId: string;
  type: ExpenseType;
  currency: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export interface ISimpleExpense extends IExpenseBase {
  type: 'simple';
  amountMinor: number;
  date: Date;
}

export interface IRecurringExpense extends IExpenseBase {
  type: 'recurring';
  description: string;
  amountMinor: number;
  frequency: RecurringFrequency;
  startDate: Date;
  nextDueDate: Date;
  endDate?: Date;
  isActive: boolean;
  lastPaidDate?: Date;
}

export interface IInstallmentPayment {
  installmentNumber: number;
  dueDate: Date;
  principalMinor: number;
  interestMinor: number;
  totalDueMinor: number;
  paidAt?: Date;
  paidAmountMinor?: number;
}

export interface IInstallmentExpense extends IExpenseBase {
  type: 'installment';
  description: string;
  totalAmountMinor: number;
  numInstallments: number;
  installmentAmountMinor: number;
  interestRate?: number;
  interestType: InterestType;
  startDate: Date;
  paymentSchedule: IInstallmentPayment[];
}

export type IExpense = ISimpleExpense | IRecurringExpense | IInstallmentExpense;
