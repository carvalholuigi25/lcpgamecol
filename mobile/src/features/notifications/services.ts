import type { Href } from 'expo-router';

import { api } from '@/api';

/** routes/users/notifications.py _notification() */
export type AppNotification = {
  id: number;
  /** "level_up", "achievement", "security", "feedback_new", "feedback_reply", "moderation", … */
  kind: string;
  title: string;
  body: string | null;
  /** A web page path, e.g. "/profile" or "/feedback#manage". */
  link: string | null;
  created_at: string;
  read: boolean;
};

export type NotificationList = { items: AppNotification[]; unread: number };

export const NOTIFICATIONS_LIMIT = 100;

export const fetchNotifications = (signal?: AbortSignal) =>
  api.get<NotificationList>('/notifications', {
    query: { limit: NOTIFICATIONS_LIMIT },
    ...(signal ? { signal } : {}),
  });

export const markNotificationRead = (id: number) =>
  api.post<{ unread: number }>(`/notifications/${id}/read`);

export const markAllNotificationsRead = () =>
  api.post<{ unread: number }>('/notifications/read-all');

export const deleteNotification = (id: number) => api.delete<void>(`/notifications/${id}`);

export const kindIcons: Record<string, string> = {
  level_up: '⬆️',
  achievement: '🏆',
  security: '🛡️',
  feedback_new: '📬',
  feedback_reply: '💬',
  feedback_status: '📋',
  moderation: '⚖️',
  message: '✉️',
};

/**
 * The server stores web page links; open the matching app screen when there is one.
 * `admin` decides whether the feedback inbox or "my feedback" opens.
 */
export function appRouteFor(link: string | null, admin: boolean): Href | null {
  if (!link) return null;
  const path = link.split(/[?#]/)[0] ?? '';
  if (path === '/achievements') return '/achievements';
  if (path === '/profile' || path === '/xp') return '/xp';
  if (path === '/feedback')
    return admin && link.includes('manage') ? '/admin/feedback' : '/feedback';
  if (path === '/security') return '/security';
  if (path === '/library') return '/games';
  const game = /^\/(?:library|games)\/(\d+)/.exec(path);
  if (game) return { pathname: '/games/[gameId]', params: { gameId: game[1]! } };
  if (path === '/admin/moderation' && admin) return '/admin/moderation';
  return null;
}
