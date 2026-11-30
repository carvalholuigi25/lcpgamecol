import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme, type Theme } from '@/theme';

import { pageWindow } from '../hooks/useGamesPage';

type PaginationProps = {
  page: number;
  /** Null when the total is unknown (search results): only previous / next are shown. */
  pageCount: number | null;
  hasPrevious: boolean;
  hasNext: boolean;
  onChange: (page: number) => void;
  disabled?: boolean;
};

/** « ‹ 1 … 4 5 [6] 7 8 … 20 › » with an accessible label on every button. */
export function Pagination({
  page,
  pageCount,
  hasPrevious,
  hasNext,
  onChange,
  disabled,
}: PaginationProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const pages = pageCount ? pageWindow(page, pageCount, 1) : [page];

  const button = (label: string, a11y: string, target: number, enabled: boolean, key: string) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !enabled || !!disabled }}
      disabled={!enabled || disabled}
      onPress={() => onChange(target)}
      hitSlop={4}
      style={({ pressed }) => [
        styles.item,
        pressed && styles.pressed,
        (!enabled || disabled) && styles.off,
      ]}
    >
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.row} accessibilityRole="toolbar" accessibilityLabel={t('Pages')}>
        {pageCount ? button('«', t('First page'), 1, hasPrevious, 'first') : null}
        {button('‹', t('Previous page'), page - 1, hasPrevious, 'prev')}
        {pages.map((p, index) =>
          p === null ? (
            <Text key={`gap-${index}`} style={styles.gap}>
              …
            </Text>
          ) : p === page ? (
            <View
              key={p}
              style={[styles.item, styles.current]}
              accessible
              accessibilityLabel={t('Page {page}, current', { page: p })}
              accessibilityState={{ selected: true }}
            >
              <Text style={[styles.text, styles.currentText]}>{p}</Text>
            </View>
          ) : (
            button(String(p), t('Page {page}', { page: p }), p, true, `p-${p}`)
          ),
        )}
        {button('›', t('Next page'), page + 1, hasNext, 'next')}
        {pageCount ? button('»', t('Last page'), pageCount, hasNext, 'last') : null}
      </View>
      <Text style={styles.caption}>
        {pageCount
          ? t('Page {page} of {count}', { page, count: pageCount })
          : t('Page {page}', { page })}
      </Text>
    </View>
  );
}

function makeStyles({ colors, spacing, radius, typography }: Theme) {
  return StyleSheet.create({
    wrap: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg },
    row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
    item: {
      minWidth: 40,
      height: 40,
      paddingHorizontal: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    current: { backgroundColor: colors.primary, borderColor: colors.primary },
    pressed: { opacity: 0.7 },
    off: { opacity: 0.35 },
    text: { ...typography.label, color: colors.text, fontWeight: '600' },
    currentText: { color: colors.onPrimary },
    gap: { ...typography.label, color: colors.muted, alignSelf: 'center', paddingHorizontal: 2 },
    caption: { ...typography.caption, color: colors.muted },
  });
}
