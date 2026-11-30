import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/auth';

import { fetchNotifications } from './services';

/** How often the unread count is checked while the app is open. */
const POLL_MS = 60_000;

type NotificationsContextValue = {
  /** Unread notifications for the signed-in user (0 when signed out or unknown). */
  unread: number;
  /** Set the count after marking read or deleting (no extra request). */
  setUnread: (count: number) => void;
  refreshUnread: () => void;
};

const NotificationsContext = createContext<NotificationsContextValue>({
  unread: 0,
  setUnread: () => {},
  refreshUnread: () => {},
});

/**
 * Keeps the unread count for the tab badge and the Settings link: on sign-in, every
 * minute while the app is in the foreground, and when it comes back to the foreground.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const signedIn = status === 'signedIn';
  const [unread, setUnreadState] = useState(0);
  const [tick, setTick] = useState(0);

  const refreshUnread = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    fetchNotifications(controller.signal)
      .then((list) => setUnreadState(list.unread))
      .catch(() => {
        // Offline or expired: keep the last known count.
      });
    return () => controller.abort();
  }, [signedIn, tick]);

  useEffect(() => {
    if (!signedIn) return;
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') refreshUnread();
    }, POLL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshUnread();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [signedIn, refreshUnread]);

  const value = useMemo(
    () => ({ unread: signedIn ? unread : 0, setUnread: setUnreadState, refreshUnread }),
    [signedIn, unread, refreshUnread],
  );
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotificationsBadge(): NotificationsContextValue {
  return useContext(NotificationsContext);
}
