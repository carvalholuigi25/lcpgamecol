import { useTranslation } from 'react-i18next';
import { Switch, Text, View } from 'react-native';

import { Chip, makeStyles } from '@/components';
import { useTheme, useThemeSettings, type ReduceMotionPreference, type TextSize } from '@/theme';

/** Labels are English UI text (i18n keys). */
const textSizes: { value: TextSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'default', label: 'Default' },
  { value: 'large', label: 'Large' },
  { value: 'extraLarge', label: 'Extra large' },
];

const motionChoices: { value: ReduceMotionPreference; label: string }[] = [
  { value: 'system', label: 'Like the device' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

function ToggleRow({
  title,
  description,
  value,
  onChange,
  testID,
}: {
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testID: string;
}) {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.spread}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.body}>{title}</Text>
        <Text style={styles.muted}>{description}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        accessibilityHint={description}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
        testID={testID}
      />
    </View>
  );
}

/** Settings → Accessibility: text size, high contrast, bold text, animations and reduced motion. */
export function AccessibilityFeature() {
  const { t } = useTranslation();
  const theme = useTheme();
  const styles = makeStyles(theme);
  const { accessibility, setAccessibility } = useThemeSettings();

  return (
    <>
      <Text style={styles.label} accessibilityRole="header">
        {t('Accessibility')}
      </Text>
      <View style={[styles.card, { gap: theme.spacing.lg }]}>
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={styles.body}>{t('Text size')}</Text>
          <View
            style={styles.row}
            accessibilityRole="radiogroup"
            accessibilityLabel={t('Text size')}
          >
            {textSizes.map((size) => (
              <Chip
                key={size.value}
                label={t(size.label)}
                selected={accessibility.textSize === size.value}
                onPress={() => setAccessibility({ textSize: size.value })}
                styles={styles}
              />
            ))}
          </View>
          <Text style={styles.muted}>
            {t('The size you set on the device also applies on top of this.')}
          </Text>
        </View>

        <ToggleRow
          title={t('High contrast')}
          description={t('Black or white backgrounds with stronger text and outlines.')}
          value={accessibility.highContrast}
          onChange={(highContrast) => setAccessibility({ highContrast })}
          testID="a11y-high-contrast"
        />
        <ToggleRow
          title={t('Bold text')}
          description={t('Heavier text that is easier to read.')}
          value={accessibility.boldText}
          onChange={(boldText) => setAccessibility({ boldText })}
          testID="a11y-bold-text"
        />

        <ToggleRow
          title={t('Animations')}
          description={t('The home screen intro, fades and button animations.')}
          value={accessibility.animations}
          onChange={(animations) => setAccessibility({ animations })}
          testID="a11y-animations"
        />

        {/* With animations off there is no motion left to reduce. */}
        {accessibility.animations ? (
          <View style={{ gap: theme.spacing.sm }}>
            <Text style={styles.body}>{t('Reduce motion')}</Text>
            <View
              style={styles.row}
              accessibilityRole="radiogroup"
              accessibilityLabel={t('Reduce motion')}
            >
              {motionChoices.map((choice) => (
                <Chip
                  key={choice.value}
                  label={t(choice.label)}
                  selected={accessibility.reduceMotion === choice.value}
                  onPress={() => setAccessibility({ reduceMotion: choice.value })}
                  styles={styles}
                />
              ))}
            </View>
            <Text style={styles.muted}>
              {t('Turns off fades, parallax and button animations.')}
            </Text>
          </View>
        ) : null}
      </View>
    </>
  );
}
