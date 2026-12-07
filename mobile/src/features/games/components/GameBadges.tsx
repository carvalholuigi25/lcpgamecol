import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useTheme } from '@/theme';

import type { BadgeTone, GameBadge } from '../badges';

/** One small rounded badge (icon + text) in the tone's colors. */
export function GameBadgePill({ badge, solid = false }: { badge: GameBadge; solid?: boolean }) {
  const { t } = useTranslation();
  const { colors, spacing, radius, typography } = useTheme();
  const tones: Record<BadgeTone, { bg: string; fg: string; border: string }> = {
    primary: { bg: colors.primarySoft, fg: colors.primary, border: colors.primary },
    warning: { bg: colors.surface, fg: colors.text, border: colors.warning },
    neutral: { bg: colors.surface, fg: colors.muted, border: colors.border },
    danger: { bg: colors.surface, fg: colors.danger, border: colors.danger },
  };
  const tone = tones[badge.tone];
  const label = t(badge.label, badge.values ?? {});

  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        paddingHorizontal: spacing.sm - 2,
        paddingVertical: 1,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: tone.border,
        // Over a cover image the badge needs an opaque background.
        backgroundColor: solid ? colors.background : tone.bg,
      }}
    >
      <Text style={{ fontSize: 10 }}>{badge.icon}</Text>
      <Text
        style={{
          ...typography.caption,
          fontSize: 11,
          fontWeight: '700',
          color: tone.fg,
          flexShrink: 1,
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

/** A wrapping row of badges (nothing when the list is empty). */
export function GameBadgeRow({
  badges,
  max,
  wrap = true,
}: {
  badges: GameBadge[];
  max?: number;
  /** false keeps one line and clips the rest (fixed-height list rows). */
  wrap?: boolean;
}) {
  const { spacing } = useTheme();
  const shown = max ? badges.slice(0, max) : badges;
  if (!shown.length) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: wrap ? 'wrap' : 'nowrap',
        overflow: 'hidden',
        gap: spacing.xs,
      }}
    >
      {shown.map((badge) => (
        <GameBadgePill key={badge.key} badge={badge} />
      ))}
    </View>
  );
}
