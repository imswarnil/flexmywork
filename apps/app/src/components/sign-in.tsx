// The one screen a signed-out person sees in the preview and live builds: sign in, or look around
// as a guest on the sample data. The sample build never shows it. Flexa, the product's character,
// greets the person: he waves at first, and gets excited when they reach for a button.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { config } from '@/lib/config';
import { useSession } from '@/lib/session';

import { Flexa } from './flexa';
import type { FlexaMood } from './flexa-drawing';
import { Icon, type IconName } from './icon';
import { ThemeButton } from './shell';
import { Button, Card, Outside, Row, T } from './ui';

const POINTS: [IconName, string][] = [['edit-3', 'Write a line a day about what you really did.'], ['file-text', 'Get a resume written from it, never invented.'], ['lock', 'Your log is private to you.']];
const SAYS: Record<FlexaMood, string> = { idle: 'A blank line makes me happy.', happy: 'Hello. Got something to write down?', joy: 'Ooh, come in. Tell me everything.', shy: 'No account needed. I will not peek.', dance: '' };

export function SignIn() {
  const theme = useTheme();
  const wide = useWindowDimensions().width >= 860;
  const { status, note, signIn, startGuest } = useSession();
  const [mood, setMood] = useState<FlexaMood>('happy');
  // He waves when you arrive, then settles.
  useEffect(() => { const t = setTimeout(() => setMood((m) => (m === 'happy' ? 'idle' : m)), 3200); return () => clearTimeout(t); }, []);
  const feel = (m: FlexaMood) => ({ onHoverIn: () => setMood(m), onHoverOut: () => setMood('idle'), onFocus: () => setMood(m), onBlur: () => setMood('idle') });
  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <View style={styles.corner}><ThemeButton /></View>
      <View style={[styles.stage, !wide && styles.stageNarrow]}>
        <View style={[styles.hello, !wide && styles.helloNarrow]}>
          <View style={[styles.bubble, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]} accessibilityLiveRegion="none"><T size="sm" bold>{SAYS[mood]}</T></View>
          <Flexa mood={mood} size={wide ? 150 : 96} />
          {wide && (
            <View style={styles.points}>
              {POINTS.map(([icon, text]) => <Row key={text} gap={Spacing.two + 2} style={styles.point}><View style={[styles.pointIcon, { backgroundColor: theme.backgroundSelected }]}><Icon name={icon} size={14} /></View><T size="sm" tone="soft" style={styles.flex}>{text}</T></Row>)}
            </View>
          )}
        </View>
        <Card style={styles.card}>
          <Row gap={Spacing.two} style={styles.brand}>
            <View style={styles.mark} aria-hidden>
              <View style={[styles.bar, { width: 22, backgroundColor: theme.text }]} />
              <View style={[styles.bar, { width: 15, backgroundColor: theme.text }]} />
              <View style={[styles.bar, { width: 6, backgroundColor: Brand.orange }]} />
            </View>
            <T size="lg" bold>flexmywork</T>
          </Row>
          <T size="xl" bold accessibilityRole="header">Log what you did. We remember the rest.</T>
          <T tone="soft">A work log of what you really did, a minute a day. Resumes, plans and answers are built from it.</T>
          {status === 'loading'
            ? <T size="sm" tone="soft" accessibilityLiveRegion="polite">One moment.</T>
            : <View style={styles.action}>
                <Pressable {...feel('joy')} accessibilityRole="none"><Button icon="log-in" onPress={() => signIn()}>Sign in</Button></Pressable>
                {config.googleSignIn && (
                  <Pressable {...feel('joy')} onPress={() => signIn({ with: 'Google' })} accessibilityRole="button" style={({ pressed }) => [styles.google, { borderColor: theme.line, backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
                    <View style={styles.g} aria-hidden><T size="sm" bold style={styles.gText}>G</T></View>
                    <T size="sm" bold>Continue with Google</T>
                  </Pressable>
                )}
                <T size="xs" tone="soft" style={styles.center}>Password, then a code sent to your email.</T>
              </View>}
          {note && <T size="sm" style={styles.center} accessibilityRole="alert">{note}</T>}
          {status !== 'loading' && <>
            <Row gap={Spacing.two} style={styles.or}><View style={[styles.rule, { backgroundColor: theme.line }]} /><T size="xs" tone="soft">or</T><View style={[styles.rule, { backgroundColor: theme.line }]} /></Row>
            <View style={styles.action}>
              <Pressable {...feel('shy')} accessibilityRole="none"><Button quiet icon="compass" onPress={() => { track('guest_started'); startGuest(); }}>Explore as a guest</Button></Pressable>
              <T size="xs" tone="soft" style={styles.center}>No account needed. You see a made-up person&apos;s log, and nothing you write is saved.</T>
            </View>
          </>}
        </Card>
      </View>
      <Row gap={Spacing.three} style={styles.foot}>
        <Outside href={`${config.site}/privacy`}>Privacy</Outside>
        <Outside href={`${config.site}/terms`}>Terms</Outside>
        <Outside href={config.site}>flexmywork.com</Outside>
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.four },
  corner: { position: 'absolute', top: Spacing.three, right: Spacing.three },
  stage: { flexDirection: 'row', alignItems: 'center', gap: Spacing.six, width: '100%', maxWidth: 860, justifyContent: 'center' },
  stageNarrow: { flexDirection: 'column', gap: Spacing.three },
  hello: { alignItems: 'center', gap: Spacing.three, width: 300 },
  helloNarrow: { width: '100%', gap: Spacing.two },
  bubble: { borderWidth: 1, borderRadius: 16, borderBottomLeftRadius: 4, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, minHeight: 36, justifyContent: 'center' },
  points: { gap: Spacing.two + 2, alignSelf: 'stretch', marginTop: Spacing.two },
  point: { flexWrap: 'nowrap' },
  pointIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  card: { width: '100%', maxWidth: 420, paddingVertical: Spacing.four, padding: Spacing.four, gap: Spacing.two + 4 },
  brand: { marginBottom: Spacing.one },
  mark: { gap: 2.5, alignItems: 'flex-start' },
  bar: { height: 5.5, borderRadius: 3 },
  center: { textAlign: 'center' },
  action: { alignSelf: 'stretch', marginTop: Spacing.two, gap: Spacing.two },
  google: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two + 2, borderWidth: 1, borderRadius: 999, paddingVertical: Spacing.two },
  g: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#dedad0', alignItems: 'center', justifyContent: 'center' },
  gText: { color: '#4285f4', fontSize: 12, lineHeight: 16 },
  or: { flexWrap: 'nowrap', marginTop: Spacing.two },
  rule: { flex: 1, height: 1 },
  foot: { justifyContent: 'center' },
});
