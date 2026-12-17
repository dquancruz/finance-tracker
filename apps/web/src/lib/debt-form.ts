import {
  buildAmortizationSchedule,
  MAX_INSTALLMENTS,
} from '@finance-tracker/finance-utils';
import type {
  DebtKind,
  IAccountWithBalance,
  IDebt,
  IDebtInstallment,
  InterestType,
} from '@finance-tracker/shared';
import type {
  CreateDebtInput,
  PayDebtInput,
  UpdateDebtInput,
} from './api/debts';
import { rateToSubmit, toPercentInput } from './interest-input';
import { parseAmount, toAmountInput } from './money-input';

export const KIND_LABELS: Record<DebtKind, string> = {
  loan: 'Loan',
  card_installment: 'Card installments (visacuotas)',
};

/** `compound` is the French system: level payments, interest on the balance. */
export const INTEREST_LABELS: Record<InterestType, string> = {
  compound: 'Fixed payment (amortized)',
  simple: 'Flat interest (on the original amount)',
  none: 'No interest',
};

export interface DebtFormValues {
  kind: DebtKind;
  name: string;
  lender: string;
  accountId: string;
  currency: string;
  principal: string;
  interestType: InterestType;
  /** Annual, as a percentage. */
  rate: string;
  numInstallments: string;
  startDate: string;
  paidInstallments: string;
}

type Built<T> = { input: T } | { error: string };

export function emptyDebt(today: string, currency: string): DebtFormValues {
  return {
    kind: 'loan',
    name: '',
    lender: '',
    accountId: '',
    currency,
    principal: '',
    interestType: 'compound',
    rate: '',
    numInstallments: '',
    startDate: today,
    paidInstallments: '',
  };
}

/** A visacuota is usually interest-free; a loan is usually amortized. */
export function withKind(
  values: DebtFormValues,
  kind: DebtKind,
): DebtFormValues {
  return {
    ...values,
    kind,
    interestType: kind === 'loan' ? 'compound' : 'none',
  };
}

function wholeNumber(text: string, min: number, max: number) {
  const value = Number(text);
  return text.trim() && Number.isInteger(value) && value >= min && value <= max
    ? value
    : null;
}

/** What the schedule needs; the preview works before a name is typed. */
function parseTerms(values: DebtFormValues) {
  const amount = parseAmount(values.principal, values.currency);
  if ('error' in amount) return amount;
  if (amount.amountMinor === 0) {
    return { error: 'The amount must be more than zero.' };
  }
  const numInstallments = wholeNumber(
    values.numInstallments,
    1,
    MAX_INSTALLMENTS,
  );
  if (numInstallments === null) {
    return { error: `Installments go from 1 to ${MAX_INSTALLMENTS}.` };
  }
  const rate = rateToSubmit(values.interestType, values.rate);
  if ('error' in rate) return rate;
  if (!values.startDate) return { error: 'Choose a date.' };
  return {
    terms: {
      principalMinor: amount.amountMinor,
      numInstallments,
      interestType: values.interestType,
      interestRate: rate.rate,
      startDate: values.startDate,
    },
  };
}

/** The table the API will build, or `null` while the terms are incomplete. */
export function previewSchedule(
  values: DebtFormValues,
): IDebtInstallment[] | null {
  const parsed = parseTerms(values);
  if (!('terms' in parsed) || !parsed.terms) return null;
  const { principalMinor, numInstallments, interestRate, interestType } =
    parsed.terms;
  return buildAmortizationSchedule(
    principalMinor,
    numInstallments,
    interestRate ?? 0,
    interestType,
    new Date(parsed.terms.startDate),
  ).map(({ installmentNumber, ...row }) => ({ n: installmentNumber, ...row }));
}

/** How many installments of the table are due before `today` (`YYYY-MM-DD`). */
export function pastDue(rows: IDebtInstallment[], today: string): number {
  return rows.filter((row) => row.dueDate.toISOString().slice(0, 10) < today)
    .length;
}

export function toDebtInput(
  values: DebtFormValues,
  cards: IAccountWithBalance[],
): Built<CreateDebtInput> {
  const name = values.name.trim();
  if (!name) return { error: 'Name is required.' };
  const card = cards.find((account) => account._id === values.accountId);
  const isCard = values.kind === 'card_installment';
  if (isCard && !card) return { error: 'Choose the credit card.' };

  const parsed = parseTerms(
    card && isCard ? { ...values, currency: card.currency } : values,
  );
  if (!('terms' in parsed) || !parsed.terms) {
    return { error: (parsed as { error: string }).error };
  }
  const { interestRate, ...terms } = parsed.terms;

  let paidInstallments = 0;
  if (values.paidInstallments.trim()) {
    const paid = wholeNumber(
      values.paidInstallments,
      0,
      terms.numInstallments,
    );
    if (paid === null) {
      return {
        error: `Already paid goes from 0 to ${terms.numInstallments}.`,
      };
    }
    paidInstallments = paid;
  }

  const lender = values.lender.trim();
  return {
    input: {
      kind: values.kind,
      name,
      ...terms,
      ...(interestRate !== undefined && { interestRate }),
      ...(lender && { lender }),
      ...(isCard && card
        ? { accountId: card._id }
        : { currency: values.currency }),
      ...(paidInstallments > 0 && { paidInstallments }),
    },
  };
}

export interface DebtEditValues {
  name: string;
  lender: string;
  interestType: InterestType;
  rate: string;
}

export function debtEditValues(debt: IDebt): DebtEditValues {
  return {
    name: debt.name,
    lender: debt.lender ?? '',
    interestType: debt.interestType,
    rate: toPercentInput(debt.interestRate),
  };
}

export function toDebtUpdate(
  values: DebtEditValues,
  debt: IDebt,
): Built<UpdateDebtInput> {
  const name = values.name.trim();
  if (!name) return { error: 'Name is required.' };
  const rate = rateToSubmit(
    values.interestType,
    values.rate,
    debt.interestRate,
  );
  if ('error' in rate) return rate;
  return {
    input: {
      name,
      lender: values.lender.trim() || null,
      interestType: values.interestType,
      ...(rate.rate !== undefined && { interestRate: rate.rate }),
    },
  };
}

export interface PayFormValues {
  accountId: string;
  /** What leaves the account, in its currency. */
  amount: string;
  date: string;
  categoryId: string;
}

/** The table's amount, when the account is in the debt's currency. */
export function suggestedPayment(
  debt: IDebt,
  row: IDebtInstallment,
  account: IAccountWithBalance | undefined,
): string {
  return account?.currency === debt.currency
    ? toAmountInput(row.totalDueMinor, debt.currency)
    : '';
}

export function toPayInput(
  values: PayFormValues,
  row: IDebtInstallment,
  accounts: IAccountWithBalance[],
): Built<PayDebtInput> {
  const account = accounts.find((a) => a._id === values.accountId);
  if (!account) return { error: 'Choose the account that pays.' };
  const amount = parseAmount(values.amount, account.currency);
  if ('error' in amount) return amount;
  if (amount.amountMinor === 0) {
    return { error: 'The amount must be more than zero.' };
  }
  if (!values.date) return { error: 'Choose a date.' };
  return {
    input: {
      installment: row.n,
      accountId: account._id,
      amountMinor: amount.amountMinor,
      date: values.date,
      ...(values.categoryId && { categoryId: values.categoryId }),
    },
  };
}
