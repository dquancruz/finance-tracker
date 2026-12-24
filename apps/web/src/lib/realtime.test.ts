import type { INotification } from '@finance-tracker/shared';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REFRESH_BATCH_MS,
  REFRESHED_BY,
  subscribeRealtime,
  type RealtimeSocket,
} from './realtime';

const ALL = ['accounts', 'analytics', 'debts', 'recurring-rules', 'transactions'];

function fakeSocket(connected = false) {
  const listeners = new Map<string, Set<(payload: never) => void>>();
  return {
    connected,
    on(event: string, listener: (payload: never) => void) {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(listener));
    },
    off(event: string, listener: (payload: never) => void) {
      listeners.get(event)?.delete(listener);
    },
    receive(event: string, payload?: unknown) {
      listeners.get(event)?.forEach((listener) => listener(payload as never));
    },
    count: () => [...listeners.values()].reduce((n, set) => n + set.size, 0),
  };
}

describe('subscribeRealtime', () => {
  let client: QueryClient;
  let socket: ReturnType<typeof fakeSocket>;
  let notify: ReturnType<typeof vi.fn<(n: INotification) => void>>;
  let stop: () => void;
  const invalidated: string[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    client = new QueryClient();
    vi.spyOn(client, 'invalidateQueries').mockImplementation((filters) => {
      invalidated.push(String(filters?.queryKey?.[0]));
      return Promise.resolve();
    });
    socket = fakeSocket();
    notify = vi.fn<(n: INotification) => void>();
    stop = subscribe();
    invalidated.length = 0;
  });
  afterEach(() => vi.useRealTimers());

  const subscribe = () =>
    subscribeRealtime(socket as unknown as RealtimeSocket, client, notify);

  const settle = () => {
    vi.advanceTimersByTime(REFRESH_BATCH_MS);
    return [...invalidated].sort();
  };

  it.each([
    ['transaction:created', ALL],
    ['debt:paid', ALL],
    ['recurring-rule:updated', ['analytics', 'recurring-rules', 'transactions']],
    ['account:deleted', ['accounts', 'analytics', 'recurring-rules', 'transactions']],
    ['goal:created', ['goals']],
    ['goal:deleted', ['goals']],
  ])('refetches what %s makes stale', (event, expected) => {
    socket.receive(event, { ids: ['1'] });

    expect(settle()).toEqual(expected);
  });

  it('refetches everything a paid installment touches', () => {
    expect([...REFRESHED_BY['debt:paid']].sort()).toEqual(ALL);
  });

  it('refetches once for a burst of events', () => {
    for (let i = 0; i < 100; i += 1) socket.receive('transaction:created');

    expect(settle()).toEqual(ALL);
  });

  it('does not let a steady stream hold the refetch back', () => {
    for (let elapsed = 0; elapsed < REFRESH_BATCH_MS; elapsed += 100) {
      socket.receive('transaction:created');
      vi.advanceTimersByTime(100);
    }

    expect(invalidated).not.toHaveLength(0);
  });

  it('does not refetch on the first connection', () => {
    socket.receive('ready');

    expect(settle()).toEqual([]);
  });

  it('refetches everything on reconnecting', () => {
    socket.receive('ready');
    socket.receive('ready');

    expect(settle()).toEqual([...ALL, 'goals', 'notifications'].sort());
  });

  it('counts the next ready as a reconnection when already connected', () => {
    stop();
    socket = fakeSocket(true);
    subscribe();

    socket.receive('ready');

    expect(settle()).toContain('transactions');
  });

  it('refreshes the notification center and passes the alert on', () => {
    socket.receive('budget:alert', { title: 'Over' });

    expect(invalidated).toEqual(['notifications']);
    expect(notify).toHaveBeenCalledWith({ title: 'Over' });
  });

  it('stops listening, keeping what was already stale', () => {
    socket.receive('account:created');

    stop();

    expect(socket.count()).toBe(0);
    expect(invalidated).toContain('accounts');
  });
});
