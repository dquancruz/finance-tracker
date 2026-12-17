import type {
  ICursorPage,
  ITransaction,
  TransactionType,
} from '@finance-tracker/shared';
import { apiClient } from '../api-client';

export interface TransactionFilters {
  accountId?: string;
  type?: TransactionType;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateTransactionInput {
  type: TransactionType;
  accountId: string;
  amountMinor: number;
  date: string;
  categoryId?: string;
  toAccountId?: string;
  toAmountMinor?: number;
  notes?: string;
}

/** The type cannot change; `null` clears a field. */
export interface UpdateTransactionInput {
  accountId?: string;
  amountMinor?: number;
  date?: string;
  categoryId?: string | null;
  toAccountId?: string;
  toAmountMinor?: number;
  notes?: string | null;
}

export function fetchTransactions(
  filters: TransactionFilters,
  cursor: string | null,
  token?: string,
): Promise<ICursorPage<ITransaction>> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  if (cursor) query.set('cursor', cursor);
  return apiClient(`/transactions?${query}`, undefined, token);
}

export function createTransaction(
  input: CreateTransactionInput,
  token?: string,
): Promise<ITransaction> {
  return apiClient(
    '/transactions',
    { method: 'POST', body: JSON.stringify(input) },
    token,
  );
}

export function updateTransaction(
  id: string,
  input: UpdateTransactionInput,
  token?: string,
): Promise<ITransaction> {
  return apiClient(
    `/transactions/${id}`,
    { method: 'PATCH', body: JSON.stringify(input) },
    token,
  );
}

export function deleteTransaction(
  id: string,
  token?: string,
): Promise<ITransaction> {
  return apiClient(`/transactions/${id}`, { method: 'DELETE' }, token);
}
