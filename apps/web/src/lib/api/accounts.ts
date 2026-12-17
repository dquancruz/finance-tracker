import type {
  AccountType,
  IAccountWithBalance,
  ICursorPage,
} from '@finance-tracker/shared';
import { apiClient } from '../api-client';

export interface CreateAccountInput {
  name: string;
  type: AccountType;
  currency: string;
  openingBalanceMinor: number;
  creditLimitMinor?: number;
  institution?: string;
}

/** The currency is fixed at creation; `null` clears a field. */
export interface UpdateAccountInput {
  name?: string;
  type?: AccountType;
  openingBalanceMinor?: number;
  creditLimitMinor?: number | null;
  institution?: string | null;
  archived?: boolean;
}

/** Every account, following the cursor: a person has few, and lists need them all. */
export async function fetchAccounts(
  includeArchived: boolean,
  token?: string,
): Promise<IAccountWithBalance[]> {
  const accounts: IAccountWithBalance[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ limit: '100' });
    if (includeArchived) query.set('includeArchived', 'true');
    if (cursor) query.set('cursor', cursor);
    const page: ICursorPage<IAccountWithBalance> = await apiClient(
      `/accounts?${query}`,
      undefined,
      token,
    );
    accounts.push(...page.data);
    cursor = page.nextCursor;
  } while (cursor);
  return accounts;
}

export function createAccount(
  input: CreateAccountInput,
  token?: string,
): Promise<IAccountWithBalance> {
  return apiClient<IAccountWithBalance>(
    '/accounts',
    { method: 'POST', body: JSON.stringify(input) },
    token,
  );
}

export function updateAccount(
  id: string,
  input: UpdateAccountInput,
  token?: string,
): Promise<IAccountWithBalance> {
  return apiClient<IAccountWithBalance>(
    `/accounts/${id}`,
    { method: 'PATCH', body: JSON.stringify(input) },
    token,
  );
}

export function deleteAccount(
  id: string,
  token?: string,
): Promise<IAccountWithBalance> {
  return apiClient<IAccountWithBalance>(
    `/accounts/${id}`,
    { method: 'DELETE' },
    token,
  );
}
