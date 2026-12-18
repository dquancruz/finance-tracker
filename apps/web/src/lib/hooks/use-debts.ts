'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import {
  createDebt,
  deleteDebt,
  fetchDebts,
  fetchDebtSummary,
  payDebt,
  unpayDebt,
  updateDebt,
  type CreateDebtInput,
  type PayDebtInput,
  type UpdateDebtInput,
} from '../api/debts';
import { sessionIdentity } from '../session-identity';

export function useDebts() {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const identity = sessionIdentity(session);

  return useQuery({
    queryKey: ['debts', identity],
    queryFn: () => fetchDebts(token),
    enabled: Boolean(token),
  });
}

export function useDebtSummary(currency: string) {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const identity = sessionIdentity(session);

  return useQuery({
    queryKey: ['debts', identity, 'summary', currency],
    queryFn: () => fetchDebtSummary(currency, token),
    enabled: Boolean(token),
  });
}

/** A payment is also an expense: it moves a balance and shows in Movements. */
function useDebtMutation<TVariables>(
  run: (variables: TVariables, token?: string) => Promise<unknown>,
) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: TVariables) => run(variables, session?.accessToken),
    onSettled: () =>
      Promise.all(
        ['debts', 'transactions', 'accounts', 'analytics'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}

export function useCreateDebt() {
  return useDebtMutation((input: CreateDebtInput, token) =>
    createDebt(input, token),
  );
}

export function useUpdateDebt() {
  return useDebtMutation(
    ({ id, input }: { id: string; input: UpdateDebtInput }, token) =>
      updateDebt(id, input, token),
  );
}

export function useDeleteDebt() {
  return useDebtMutation((id: string, token) => deleteDebt(id, token));
}

export function usePayDebt() {
  return useDebtMutation(
    ({ id, input }: { id: string; input: PayDebtInput }, token) =>
      payDebt(id, input, token),
  );
}

export function useUnpayDebt() {
  return useDebtMutation(
    ({ id, installment }: { id: string; installment: number }, token) =>
      unpayDebt(id, installment, token),
  );
}
