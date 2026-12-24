import type { INotification, RealtimeEvent } from '@finance-tracker/shared';
import type { QueryClient } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';

/** Query keys (their first segment) behind each screen. */
const MOVEMENTS = ['transactions', 'recurring-rules'];
const ACCOUNTS = ['accounts'];
const DEBTS = ['debts'];
const GOALS = ['goals'];
const DASHBOARD = ['analytics'];

const keys = (...screens: string[][]) => screens.flat();

const ON_TRANSACTION = keys(MOVEMENTS, ACCOUNTS, DEBTS, DASHBOARD);
const ON_DEBT = keys(DEBTS, MOVEMENTS, ACCOUNTS, DASHBOARD);
const ON_RULE = keys(MOVEMENTS, DASHBOARD);
const ON_ACCOUNT = keys(ACCOUNTS, MOVEMENTS, DASHBOARD);
const ON_GOAL = keys(GOALS);

/** What each event of the API makes stale. */
export const REFRESHED_BY: Record<RealtimeEvent, string[]> = {
  'transaction:created': ON_TRANSACTION,
  'transaction:updated': ON_TRANSACTION,
  'transaction:deleted': ON_TRANSACTION,
  'debt:created': ON_DEBT,
  'debt:updated': ON_DEBT,
  'debt:deleted': ON_DEBT,
  'debt:paid': ON_DEBT,
  'recurring-rule:created': ON_RULE,
  'recurring-rule:updated': ON_RULE,
  'recurring-rule:deleted': ON_RULE,
  'account:created': ON_ACCOUNT,
  'account:updated': ON_ACCOUNT,
  'account:deleted': ON_ACCOUNT,
  'goal:created': ON_GOAL,
  'goal:updated': ON_GOAL,
  'goal:deleted': ON_GOAL,
};

const NOTIFICATIONS = 'notifications';
const NOTIFICATION_EVENTS = ['budget:alert', 'recurring:due_soon'];

/** Events arriving within this time share one refetch. */
export const REFRESH_BATCH_MS = 300;

export type RealtimeSocket = Pick<Socket, 'connected' | 'on' | 'off'>;

type Listener = (notification: INotification) => void;

/**
 * Keeps the cached queries up to date with what the API announces. Returns the
 * function that stops listening.
 */
export function subscribeRealtime(
  socket: RealtimeSocket,
  queryClient: QueryClient,
  onNotification: (notification: INotification) => void,
): () => void {
  const stale = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    timer = undefined;
    for (const key of stale) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
    stale.clear();
  };
  // Not restarted by later events: a long burst cannot hold the refresh back
  const refresh = (queryKeys: string[]) => {
    queryKeys.forEach((key) => stale.add(key));
    timer ??= setTimeout(flush, REFRESH_BATCH_MS);
  };

  const listeners: Array<[string, Listener]> = Object.entries(
    REFRESHED_BY,
  ).map(([event, queryKeys]) => [event, () => refresh(queryKeys)]);

  const notify = (notification: INotification) => {
    void queryClient.invalidateQueries({ queryKey: [NOTIFICATIONS] });
    onNotification(notification);
  };
  for (const event of NOTIFICATION_EVENTS) listeners.push([event, notify]);

  // Whatever happened while disconnected was never announced to us. `ready`,
  // not `connect`: until the server has put us in our room, writes still pass by
  let wasReady = socket.connected;
  listeners.push([
    'ready',
    () => {
      if (wasReady) {
        refresh([...ON_TRANSACTION, ...ON_GOAL, NOTIFICATIONS]);
      }
      wasReady = true;
    },
  ]);

  for (const [event, listener] of listeners) socket.on(event, listener);

  return () => {
    for (const [event, listener] of listeners) socket.off(event, listener);
    // what is already known to be stale is not forgotten
    if (timer !== undefined) {
      clearTimeout(timer);
      flush();
    }
  };
}
