'use client';

import {
  convertCurrency,
  fromMinor,
  toMinor,
  type ExchangeRates,
} from '@finance-tracker/finance-utils';
import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { useCallback } from 'react';
import { fetchExchangeRates, FALLBACK_EXCHANGE_RATES } from '../exchange-rates';

export function useExchangeRates() {
  const { data: session } = useSession();
  const token = session?.accessToken;

  const { data, isLoading, isError } = useQuery({
    queryKey: ['exchange-rates', token],
    queryFn: () => fetchExchangeRates(token),
    staleTime: 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
    enabled: Boolean(token),
  });

  const rates: ExchangeRates = data ?? FALLBACK_EXCHANGE_RATES;

  const convert = useCallback(
    // Takes and returns decimals until PR-1.2 of docs/PLAN.md
    (amount: number, from: string, to: string) => {
      const converted = convertCurrency(toMinor(amount, from), from, to, rates);
      return converted === null ? null : fromMinor(converted, to);
    },
    [rates],
  );

  return { rates, convert, isLoading, isError };
}
