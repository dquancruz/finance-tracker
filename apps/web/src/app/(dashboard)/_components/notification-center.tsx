'use client';

import { useEffect, useRef, useState } from 'react';
import type { INotification } from '@finance-tracker/shared';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadNotificationCount,
} from '@/lib/hooks/use-notifications';
import { useRealtimeSync } from '@/lib/hooks/use-realtime-sync';
import {
  formatRelativeTime,
  formatUnreadBadge,
  notificationTone,
  notificationToneBadgeClass,
} from '@/lib/notification-format';
import { requestPushPermission } from '@/lib/push-notifications';

function NotificationRow({
  notification,
  onRead,
}: {
  notification: INotification;
  onRead: (id: string) => void;
}) {
  const tone = notificationTone(notification.type);

  return (
    <li>
      <button
        type='button'
        onClick={() => !notification.read && onRead(notification._id)}
        className={`flex w-full flex-col gap-1 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
          notification.read ? 'opacity-60' : ''
        }`}
      >
        <div className='flex items-center justify-between gap-2'>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${notificationToneBadgeClass(tone)}`}
          >
            {notification.type.replace('_', ' ')}
          </span>
          <span className='shrink-0 text-[11px] text-muted-foreground'>
            {formatRelativeTime(notification.createdAt)}
          </span>
        </div>
        <p className='text-sm font-medium text-foreground'>{notification.title}</p>
        <p className='text-xs text-muted-foreground'>{notification.message}</p>
      </button>
    </li>
  );
}

export function NotificationCenter() {
  useRealtimeSync();

  const [open, setOpen] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default',
  );
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: unread } = useUnreadNotificationCount();
  const { data: notifications, isLoading } = useNotifications();
  const markAsRead = useMarkNotificationRead();
  const markAllAsRead = useMarkAllNotificationsRead();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadCount = unread?.count ?? 0;

  async function handleEnablePush() {
    const permission = await requestPushPermission();
    setPushPermission(permission);
  }

  return (
    <div ref={containerRef} className='relative'>
      <button
        type='button'
        aria-haspopup='true'
        aria-expanded={open}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        onClick={() => setOpen((o) => !o)}
        className='relative flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
      >
        <svg
          aria-hidden='true'
          className='h-5 w-5'
          fill='none'
          stroke='currentColor'
          strokeWidth={2}
          viewBox='0 0 24 24'
        >
          <path
            strokeLinecap='round'
            strokeLinejoin='round'
            d='M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0a3 3 0 11-6 0m6 0H9'
          />
        </svg>
        {unreadCount > 0 && (
          <span
            aria-hidden='true'
            className='absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-negative px-1 text-[10px] font-semibold text-background'
          >
            {formatUnreadBadge(unreadCount)}
          </span>
        )}
      </button>

      {open && (
        <div
          role='menu'
          aria-label='Notifications'
          className='absolute right-0 z-20 mt-2 w-80 rounded-xl border border-border bg-surface shadow-lg'
        >
          <div className='flex items-center justify-between border-b border-border px-4 py-3'>
            <p className='text-sm font-medium text-foreground'>Notifications</p>
            <button
              type='button'
              onClick={() => markAllAsRead.mutate()}
              disabled={unreadCount === 0 || markAllAsRead.isPending}
              className='rounded text-xs font-medium text-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40'
            >
              Mark all read
            </button>
          </div>

          {pushPermission !== 'granted' && (
            <div className='border-b border-border px-4 py-2'>
              <button
                type='button'
                onClick={() => void handleEnablePush()}
                className='rounded text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
              >
                Enable push notifications
              </button>
            </div>
          )}

          <div className='max-h-80 overflow-y-auto p-2'>
            {isLoading && (
              <p className='px-3 py-6 text-center text-sm text-muted-foreground'>
                Loading…
              </p>
            )}
            {!isLoading && (notifications ?? []).length === 0 && (
              <p className='px-3 py-6 text-center text-sm text-muted-foreground'>
                You&apos;re all caught up.
              </p>
            )}
            {!isLoading && notifications && notifications.length > 0 && (
              <ul role='list' className='space-y-1'>
                {notifications.map((notification) => (
                  <NotificationRow
                    key={notification._id}
                    notification={notification}
                    onRead={(id) => markAsRead.mutate(id)}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
