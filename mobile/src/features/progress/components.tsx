import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '@/theme';

import { rankEmoji, tierColors, tierTextColor, type Achievement } from './services';

/** Thin horizontal progress bar (0–100). */
export function ProgressBar({
  value,
  color,
  height = 8,
  label,
}: {
  value: number;
  color?: string;
  height?: number;
  /** Accessible description, e.g. "40 of 100 XP". */
  label?: string;
}) {
  const { colors, radius } = useTheme();
  const clamped = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      style={{
        height,
        borderRadius: radius.pill,
        backgroundColor: colors.primarySoft,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          width: `${clamped}%`,
          height: '100%',
          borderRadius: radius.pill,
          backgroundColor: color ?? colors.primary,
        }}
      />
    </View>
  );
}

/** Round badge for a rank (Rookie, Explorer, …) with the level underneath. */
export function RankBadge({
  rankKey,
  level,
  size = 64,
}: {
  rankKey: string;
  level?: number;
  size?: number;
}) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.primarySoft,
          borderWidth: 2,
          borderColor: colors.primary,
        }}
      >
        <Text style={{ fontSize: size * 0.5 }}>{rankEmoji[rankKey] ?? '⭐'}</Text>
      </View>
      {level !== undefined ? (
        <Text style={{ ...typography.caption, fontWeight: '700', color: colors.primary }}>
          Lv {level}
        </Text>
      ) : null}
    </View>
  );
}

/** One achievement: icon in a tier-colored ring, title, description and progress. */
export function AchievementTile({
  achievement,
  width,
}: {
  achievement: Achievement;
  width?: number;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const styles = makeTileStyles(theme);
  const tier = tierColors[achievement.tier];
  const percent = (achievement.progress / achievement.target) * 100;
  const locked = !achievement.unlocked;

  return (
    <View
      style={[styles.tile, width ? { width } : { flex: 1 }, locked && styles.locked]}
      accessible
      accessibilityLabel={`${t(achievement.title)}. ${t(achievement.description)}. ${
        locked
          ? t('{progress} of {target}', {
              progress: achievement.progress,
              target: achievement.target,
            })
          : t('Unlocked')
      }`}
    >
      <View style={[styles.ring, { borderColor: locked ? theme.colors.border : tier }]}>
        <Text style={[styles.icon, locked && styles.iconLocked]}>
          {locked ? '🔒' : achievement.icon}
        </Text>
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {t(achievement.title)}
      </Text>
      <Text style={styles.description} numberOfLines={3}>
        {t(achievement.description)}
      </Text>
      <Text style={[styles.tier, { color: tierTextColor(achievement.tier, theme.scheme) }]}>
        {t(achievement.tier[0]!.toUpperCase() + achievement.tier.slice(1))}
      </Text>
      {locked ? (
        <View style={{ alignSelf: 'stretch', gap: 2 }}>
          <ProgressBar value={percent} color={tier} height={6} />
          <Text style={styles.description}>
            {achievement.progress} / {achievement.target}
          </Text>
        </View>
      ) : achievement.unlocked_at ? (
        <Text style={styles.description}>
          {new Date(achievement.unlocked_at).toLocaleDateString(i18n.language, {
            dateStyle: 'medium',
          })}
        </Text>
      ) : null}
    </View>
  );
}

function makeTileStyles({ colors, spacing, radius, typography, glass }: Theme) {
  return StyleSheet.create({
    tile: {
      alignItems: 'center',
      gap: spacing.xs,
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: glass ? 1 : StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    locked: { opacity: 0.75 },
    ring: {
      width: 56,
      height: 56,
      borderRadius: 28,
      borderWidth: 3,
      alignItems: 'center',
      justifyContent: 'center',
    },
    icon: { fontSize: 26 },
    iconLocked: { fontSize: 20 },
    title: { ...typography.label, fontWeight: '700', color: colors.text, textAlign: 'center' },
    description: { ...typography.caption, color: colors.muted, textAlign: 'center' },
    tier: { ...typography.caption, fontWeight: '700', textTransform: 'uppercase' },
  });
}
