// The one screen a signed-out person sees in live mode. Sample mode never shows it.
import { StyleSheet, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/session';

import { Button, Card, T } from './ui';

export function SignIn() {
  const theme = useTheme();
  const { status, note, signIn } = useSession();
  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <Card style={styles.card}>
        <View style={styles.mark}>
          <View style={[styles.bar, { width: 44, backgroundColor: theme.text }]} />
          <View style={[styles.bar, { width: 30, backgroundColor: theme.text }]} />
          <View style={[styles.bar, { width: 9, backgroundColor: Brand.orange }]} />
        </View>
        <T size="xl" bold accessibilityRole="header">Flexmywork</T>
        <T tone="soft" style={styles.center}>Log what you did. We remember the rest.</T>
        {status === 'loading'
          ? <T size="sm" tone="soft">One moment.</T>
          : <View style={styles.action}><Button onPress={signIn}>Sign in</Button></View>}
        {note && <T size="sm" style={styles.center}>{note}</T>}
        <T size="xs" tone="soft" style={styles.center}>Password, then a code sent to your email.</T>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  card: { width: '100%', maxWidth: 400, alignItems: 'center', paddingVertical: Spacing.five },
  mark: { gap: 5, alignItems: 'flex-start', marginBottom: Spacing.two },
  bar: { height: 9, borderRadius: 9 },
  center: { textAlign: 'center' },
  action: { alignSelf: 'stretch', marginTop: Spacing.two },
});
