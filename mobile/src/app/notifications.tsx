import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSession } from '@/auth';
import { Button, Loading, makeStyles } from '@/components';
import { ActionButton, notify } from '@/features/admin';
import {
  appRouteFor,
  deleteNotification,
  fetchNotifications,
  kindIcons,
  markAllNotificationsRead,
  markNotificationRead,
  useNotificationsBadge,
  type AppNotification,
  type NotificationList,
} from '@/features/notifications';
import { useTimeZone } from '@/features/clock/timeZone';
import { isAdmin } from '@/features/users';
import { useRequest } from '@/hooks/useRequest';
import { useTheme, type Theme } from '@/theme';

// The signed-in user's notifications: level-ups, achievements, security changes,
// feedback replies and moderation decisions. Tapping one marks it read and opens the
// matching screen when the app has one.
export default function NotificationsScreen() {
  const { t, i18n } = useTranslation();
  const { timeZone } = useTimeZone();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const local = makeRowStyles(theme);
  const { user } = useSession();
  const { setUnread } = useNotificationsBadge();
  const request = useRequest('notifications', fetchNotifications);
  // Local edits on top of what the server sent (read marks, deletions). They belong to
  // one response (`base`): a refresh brings a new response and starts from a clean slate.
  const [stored, setStored] = useState<Changes>(() => emptyChanges(null));
  const data = request.data;
  const changes = stored.base === data ? stored : emptyChanges(data);
  const setChanges = (update: (current: Changes) => Changes) =>
    setStored((s) => update(s.base === data ? s : emptyChanges(data)));

  // The badge follows the server's count whenever a fresh list arrives.
  useEffect(() => {
    if (data) setUnread(data.unread);
  }, [data, setUnread]);

  if (!request.data) {
    if (request.error) {
      return (
        <View style={[styles.screen, styles.centered]}>
          <Text style={styles.title}>{t('Could not load notifications.')}</Text>
          <Text style={styles.muted}>{request.error}</Text>
          <Button label={t('Try again')} onPress={request.retry} />
        </View>
      );
    }
    return <Loading />;
  }

  const items = request.data.items
    .filter((item) => !changes.gone.has(item.id))
    .map((item) => ({ ...item, read: item.read || changes.allRead || changes.read.has(item.id) }));
  const unread = items.filter((item) => !item.read).length;

  async function open(item: AppNotification) {
    if (!item.read) {
      setChanges((c) => ({ ...c, read: new Set(c.read).add(item.id) }));
      markNotificationRead(item.id)
        .then((result) => setUnread(result.unread))
        .catch(() => undefined);
    }
    const route = appRouteFor(item.link, isAdmin(user));
    if (route) router.push(route);
  }

  async function remove(item: AppNotification) {
    setChanges((c) => ({ ...c, gone: new Set(c.gone).add(item.id) }));
    try {
      await deleteNotification(item.id);
      if (!item.read) setUnread(Math.max(0, unread - 1));
    } catch {
      setChanges((c) => {
        const gone = new Set(c.gone);
        gone.delete(item.id);
        return { ...c, gone };
      });
      notify(t('Could not delete the notification.'));
    }
  }

  async function readAll() {
    setChanges((c) => ({ ...c, allRead: true }));
    try {
      setUnread((await markAllNotificationsRead()).unread);
    } catch {
      setChanges((c) => ({ ...c, allRead: false }));
      notify(t('Could not mark them as read.'));
    }
  }

  const time = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    });

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        { maxWidth: 720, width: '100%', alignSelf: 'center' },
      ]}
      data={items}
      keyExtractor={(item) => String(item.id)}
      refreshing={request.refreshing}
      onRefresh={request.refresh}
      ListHeaderComponent={
        <View style={styles.spread}>
          <Text style={styles.muted}>
            {unread ? t('{count} unread', { count: unread }) : t('All caught up')}
          </Text>
          {unread ? (
            <ActionButton
              label={t('Mark all as read')}
              tone="primary"
              onPress={() => void readAll()}
            />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        <View style={[styles.centered, { paddingTop: theme.spacing.xxl }]}>
          <Text style={{ fontSize: 40 }}>🔔</Text>
          <Text style={styles.title}>{t('No notifications yet')}</Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.read ? '' : `${t('Unread')}: `}${item.title}`}
          onPress={() => void open(item)}
          style={({ pressed }) => [
            styles.card,
            local.row,
            !item.read && local.unread,
            pressed && local.pressed,
          ]}
        >
          <Text style={local.icon}>{kindIcons[item.kind] ?? '🔔'}</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.body, !item.read && { fontWeight: '700' }]}>{item.title}</Text>
            {item.body ? <Text style={styles.muted}>{item.body}</Text> : null}
            <Text style={styles.muted}>{time(item.created_at)}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Delete')}
            hitSlop={8}
            onPress={() => void remove(item)}
          >
            <Text style={local.delete}>✕</Text>
          </Pressable>
        </Pressable>
      )}
    />
  );
}

type Changes = {
  base: NotificationList | null;
  read: Set<number>;
  gone: Set<number>;
  allRead: boolean;
};

const emptyChanges = (base: NotificationList | null): Changes => ({
  base,
  read: new Set(),
  gone: new Set(),
  allRead: false,
});

function makeRowStyles({ colors, spacing, typography }: Theme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    unread: { borderLeftWidth: 4, borderLeftColor: colors.primary },
    pressed: { opacity: 0.8 },
    icon: { fontSize: 24 },
    delete: { ...typography.body, color: colors.muted, paddingHorizontal: spacing.xs },
  });
}
