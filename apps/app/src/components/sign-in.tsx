// The one screen a signed-out person sees in the preview and live builds: sign in, or look around
// as a guest on the sample data. The sample build never shows it.
import { StyleSheet, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { config } from '@/lib/config';
import { useSession } from '@/lib/session';

import { Button, Card, Divider, Outside, Row, T } from './ui';

export function SignIn() {
  const theme = useTheme();
  const { status, note, signIn, startGuest } = useSession();
  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <Card style={styles.card}>
        <View style={styles.mark} aria-hidden>
          <View style={[styles.bar, { width: 44, backgroundColor: theme.text }]} />
          <View style={[styles.bar, { width: 30, backgroundColor: theme.text }]} />
          <View style={[styles.bar, { width: 9, backgroundColor: Brand.orange }]} />
        </View>
        <T size="xl" bold accessibilityRole="header">Flexmywork</T>
        <T tone="soft" style={styles.center}>Log what you did. We remember the rest.</T>
        {status === 'loading'
          ? <T size="sm" tone="soft" accessibilityLiveRegion="polite">One moment.</T>
          : <View style={styles.action}>
              <Button onPress={signIn}>Sign in</Button>
              <T size="xs" tone="soft" style={styles.center}>Password, then a code sent to your email.</T>
            </View>}
        {note && <T size="sm" style={styles.center} accessibilityRole="alert">{note}</T>}
        {status !== 'loading' && <>
          <View style={styles.rule}><Divider /></View>
          <View style={styles.action}>
            <Button quiet onPress={() => { track('guest_started'); startGuest(); }}>Explore as a guest</Button>
            <T size="xs" tone="soft" style={styles.center}>No account needed. You see a made-up person&apos;s log, and nothing you write is saved.</T>
          </View>
        </>}
      </Card>
      <Row gap={Spacing.three} style={styles.foot}>
        <Outside href={`${config.site}/privacy`}>Privacy</Outside>
        <Outside href={`${config.site}/terms`}>Terms</Outside>
        <Outside href={config.site}>flexmywork.com</Outside>
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  card: { width: '100%', maxWidth: 400, alignItems: 'center', paddingVertical: Spacing.five },
  mark: { gap: 5, alignItems: 'flex-start', marginBottom: Spacing.two },
  bar: { height: 9, borderRadius: 9 },
  center: { textAlign: 'center' },
  action: { alignSelf: 'stretch', marginTop: Spacing.two, gap: Spacing.two },
  rule: { alignSelf: 'stretch', marginTop: Spacing.two },
  foot: { justifyContent: 'center' },
});
