'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { showPushNotification } from '../push-notifications';
import { subscribeRealtime } from '../realtime';
import { useSocket } from './use-socket';

/**
 * Wires the shared socket connection to the cache (see `subscribeRealtime`),
 * with an OS push notification for alerts when the tab isn't focused.
 *
 * Mount once near the root of the authenticated app (see the dashboard layout).
 */
export function useRealtimeSync(): void {
  const socket = useSocket();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!socket) return;

    return subscribeRealtime(socket, queryClient, (notification) =>
      showPushNotification(notification.title, notification.message),
    );
  }, [socket, queryClient]);
}
