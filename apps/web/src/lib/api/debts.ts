import type {
  DebtKind,
  ICursorPage,
  IDebt,
  IDebtSummary,
  InterestType,
} from '@finance-tracker/shared';
import { apiClient } from '../api-client';

export interface CreateDebtInput {
  kind: DebtKind;
  name: string;
  lender?: string;
  accountId?: string;
  currency?: string;
  principalMinor: number;
  interestRate?: number;
  interestType: InterestType;
  numInstallments: number;
  startDate: string;
  paidInstallments?: number;
}

/** Amounts, dates and currency are fixed; `null` clears the lender. */
export interface UpdateDebtInput {
  name?: string;
  lender?: string | null;
  interestRate?: number;
  interestType?: InterestType;
}

export interface PayDebtInput {
  installment?: number;
  paidExternally?: boolean;
  accountId?: string;
  amountMinor?: number;
  date?: string;
  categoryId?: string;
}

/** Every debt, following the cursor: a person has few. */
export async function fetchDebts(token?: string): Promise<IDebt[]> {
  const debts: IDebt[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ limit: '100' });
    if (cursor) query.set('cursor', cursor);
    const page: ICursorPage<IDebt> = await apiClient(
      `/debts?${query}`,
      undefined,
      token,
    );
    debts.push(...page.data);
    cursor = page.nextCursor;
  } while (cursor);
  return debts;
}

export function fetchDebtSummary(
  displayCurrency: string,
  token?: string,
): Promise<IDebtSummary> {
  const query = new URLSearchParams({ displayCurrency });
  return apiClient(`/debts/summary?${query}`, undefined, token);
}

const send = <T>(
  path: string,
  method: string,
  body: unknown,
  token?: string,
) =>
  apiClient<T>(
    path,
    { method, ...(body !== undefined && { body: JSON.stringify(body) }) },
    token,
  );

export const createDebt = (input: CreateDebtInput, token?: string) =>
  send<IDebt>('/debts', 'POST', input, token);

export const updateDebt = (
  id: string,
  input: UpdateDebtInput,
  token?: string,
) => send<IDebt>(`/debts/${id}`, 'PATCH', input, token);

export const deleteDebt = (id: string, token?: string) =>
  send<IDebt>(`/debts/${id}`, 'DELETE', undefined, token);

export const payDebt = (id: string, input: PayDebtInput, token?: string) =>
  send<unknown>(`/debts/${id}/pay`, 'POST', input, token);

export const unpayDebt = (id: string, installment: number, token?: string) =>
  send<IDebt>(`/debts/${id}/unpay`, 'POST', { installment }, token);
