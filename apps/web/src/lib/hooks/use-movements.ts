'use client';

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import {
  createRecurringRule,
  deleteRecurringRule,
  fetchRecurringRules,
  updateRecurringRule,
  type CreateRecurringRuleInput,
  type UpdateRecurringRuleInput,
} from '../api/recurring-rules';
import {
  createTransaction,
  deleteTransaction,
  fetchTransactions,
  updateTransaction,
  type CreateTransactionInput,
  type TransactionFilters,
  type UpdateTransactionInput,
} from '../api/transactions';
import {
  keepPreviousDataForIdentity,
  sessionIdentity,
} from '../session-identity';

export function useTransactions(filters: TransactionFilters) {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const identity = sessionIdentity(session);

  return useInfiniteQuery({
    queryKey: ['transactions', identity, filters],
    queryFn: ({ pageParam }) => fetchTransactions(filters, pageParam, token),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: Boolean(token),
    placeholderData: keepPreviousDataForIdentity(identity),
  });
}

export function useRecurringRules() {
  const { data: session } = useSession();
  const token = session?.accessToken;
  const identity = sessionIdentity(session);

  return useQuery({
    queryKey: ['recurring-rules', identity],
    queryFn: () => fetchRecurringRules(token),
    enabled: Boolean(token),
  });
}

/** Anything written here can move balances, lists, rules and debt payments. */
function useMovementMutation<TVariables>(
  run: (variables: TVariables, token?: string) => Promise<unknown>,
) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: TVariables) => run(variables, session?.accessToken),
    // awaited, and also after a failure: a rule may be saved half-way
    onSettled: () =>
      Promise.all(
        ['transactions', 'accounts', 'recurring-rules', 'debts', 'analytics'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}

export function useCreateTransaction() {
  return useMovementMutation((input: CreateTransactionInput, token) =>
    createTransaction(input, token),
  );
}

export function useUpdateTransaction() {
  return useMovementMutation(
    ({ id, input }: { id: string; input: UpdateTransactionInput }, token) =>
      updateTransaction(id, input, token),
  );
}

export function useDeleteTransaction() {
  return useMovementMutation((id: string, token) =>
    deleteTransaction(id, token),
  );
}

export function useCreateRecurringRule() {
  return useMovementMutation((input: CreateRecurringRuleInput, token) =>
    createRecurringRule(input, token),
  );
}

export function useUpdateRecurringRule() {
  return useMovementMutation(
    ({ id, input }: { id: string; input: UpdateRecurringRuleInput }, token) =>
      updateRecurringRule(id, input, token),
  );
}

export function useDeleteRecurringRule() {
  return useMovementMutation((id: string, token) =>
    deleteRecurringRule(id, token),
  );
}
