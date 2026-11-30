import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { useTheme, type Theme } from '@/theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** primary: filled; secondary: outlined; danger: outlined in the danger color; link: text. */
  variant?: 'primary' | 'secondary' | 'danger' | 'link';
  loading?: boolean;
  disabled?: boolean;
};

/** Full-width action (filled, outlined or danger), or a plain text "link" button. */
export function Button({ label, onPress, variant = 'primary', loading, disabled }: ButtonProps) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  const inactive = disabled || loading;
  const primary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles[variant],
        pressed && styles.pressed,
        inactive && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? theme.colors.onPrimary : theme.colors.primary} />
      ) : (
        <Text style={styles[`${variant}Text`]}>{label}</Text>
      )}
    </Pressable>
  );
}

function makeStyles({ colors, spacing, radius, typography }: Theme) {
  return StyleSheet.create({
    primary: {
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      backgroundColor: colors.primary,
      paddingHorizontal: spacing.lg,
    },
    secondary: {
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingHorizontal: spacing.lg,
    },
    danger: {
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.danger,
      paddingHorizontal: spacing.lg,
    },
    link: { alignItems: 'center', paddingVertical: spacing.sm },
    pressed: { opacity: 0.8 },
    disabled: { opacity: 0.5 },
    primaryText: { ...typography.body, fontWeight: '600', color: colors.onPrimary },
    secondaryText: { ...typography.body, fontWeight: '600', color: colors.primary },
    dangerText: { ...typography.body, fontWeight: '600', color: colors.danger },
    linkText: { ...typography.label, color: colors.primary },
  });
}
