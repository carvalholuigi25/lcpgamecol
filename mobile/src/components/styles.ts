import { StyleSheet } from 'react-native';

import type { Theme } from '@/theme';

/** Shared screen styles built from the current theme tokens. */
export function makeStyles({ colors, spacing, radius, typography, glass }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    container: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    containerHome: {
      padding: spacing.lg,
      flexGrow: 1,
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
    },
    centered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
      gap: spacing.md,
    },
    heading: { ...typography.display, color: colors.text },
    title: { ...typography.title, color: colors.text },
    body: { ...typography.body, color: colors.text },
    muted: { ...typography.caption, color: colors.muted },
    brand: { alignItems: 'center', gap: spacing.sm },
    logo: { width: 128, height: 128, marginBottom: spacing.md },
    label: { ...typography.label, color: colors.text, marginTop: spacing.md },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    rowHome: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
    },
    /** Panel on top of the page; glass themes get a brighter outline. */
    card: {
      padding: spacing.lg,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: glass ? 1 : StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    /** Label on the left, value or control on the right. */
    spread: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    danger: { ...typography.label, color: colors.danger },
    chip: {
      paddingVertical: spacing.xs + 2,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { ...typography.label, color: colors.text },
    chipTextSelected: { color: colors.onPrimary },
  });
}
