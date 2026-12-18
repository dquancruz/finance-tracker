'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import {
  createAccount,
  deleteAccount,
  fetchAccounts,
  updateAccount,
  type CreateAccountInput,
  type UpdateAccountInput,
} from '../api/accounts';
import {
  keepPreviousDataForIdentity,
  sessionIdentity,
} from '../session-identity';

const ACCOUNTS_KEY = ['accounts'] as const;

export function useAccounts(includeArchived: boolean) {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const identity = sessionIdentity(session);

  return useQuery({
    queryKey: [...ACCOUNTS_KEY, identity, includeArchived],
    queryFn: () => fetchAccounts(includeArchived, token),
    enabled: Boolean(token),
    // toggling "archived" must not unmount the list and an open editor
    placeholderData: keepPreviousDataForIdentity(identity),
  });
}

function useAccountMutation<TVariables>(
  run: (variables: TVariables, token?: string) => Promise<unknown>,
) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: TVariables) => run(variables, session?.accessToken),
    // awaited: the editor must not reopen with the values from before the save
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ACCOUNTS_KEY }),
        // the net worth moves with them
        queryClient.invalidateQueries({ queryKey: ['analytics'] }),
      ]),
  });
}

export function useCreateAccount() {
  return useAccountMutation((input: CreateAccountInput, token) =>
    createAccount(input, token),
  );
}

export function useUpdateAccount() {
  return useAccountMutation(
    ({ id, input }: { id: string; input: UpdateAccountInput }, token) =>
      updateAccount(id, input, token),
  );
}

export function useDeleteAccount() {
  return useAccountMutation((id: string, token) => deleteAccount(id, token));
}
