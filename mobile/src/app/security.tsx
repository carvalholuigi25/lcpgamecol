import { ScrollView } from 'react-native';

import { makeStyles } from '@/components';
import { PasskeysSection, TwoFactorSection } from '@/features/security';
import { useTheme } from '@/theme';

// Account security: passkeys and two-step sign-in (Settings → Security).
export default function SecurityScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.container,
        { maxWidth: 640, width: '100%', alignSelf: 'center' },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <PasskeysSection />
      <TwoFactorSection />
    </ScrollView>
  );
}
