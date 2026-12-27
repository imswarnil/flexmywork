// The one screen a signed-out person sees in the preview and live builds: sign in, or look around as a
// guest on the sample data. The sample build never shows it.
import { Pressable, StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { config } from '@/lib/config';
import { useSession } from '@/lib/session';

import { Door } from './door/door';
import { Icon, type IconName } from './icon';
import { Outside, T } from './ui';

function Big({ icon, main, onPress, children }: { icon?: IconName; main?: boolean; onPress: () => void; children: string }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.big, main ? { backgroundColor: theme.text, borderColor: theme.text } : { backgroundColor: theme.raised, borderColor: hovered ? theme.faint : theme.edge }, (pressed || (main && hovered)) && styles.over]}>
      {icon && <Icon name={icon} size={17} color={main ? theme.onText : theme.textSecondary} />}
      <T bold style={{ color: main ? theme.onText : theme.text }}>{children}</T>
    </Pressable>
  );
}

/** `asked`: a tool sent them here to connect. Then there is nothing for a guest to do. */
export function SignIn({ asked }: { asked?: boolean }) {
  const theme = useTheme();
  const { status, note, signIn, startGuest } = useSession();
  return (
    <Door showcase>
      <View style={styles.head}>
        <T size="xxl" bold accessibilityRole="header">Sign in</T>
        <T tone="soft">{asked ? 'Sign in, then choose whether this tool may connect.' : 'Welcome back. Your log is where you left it.'}</T>
      </View>
      {status === 'loading' ? <T tone="soft" accessibilityLiveRegion="polite">One moment.</T> : <>
        {note && <T size="sm" accessibilityRole="alert" style={[styles.note, { backgroundColor: theme.warnBg, color: theme.warnText }]}>{note}</T>}
        <Big main icon="mail" onPress={() => signIn()}>Continue with email</Big>
        {config.googleSignIn && <Big onPress={() => signIn({ with: 'Google' })}>Continue with Google</Big>}
        <View style={styles.safe}><Icon name="shield" size={14} tone="soft" /><T size="sm" tone="soft">{config.self ? 'The email and password made on this server.' : 'Your password, then a code we email you.'}</T></View>
        {!asked && <><View style={styles.or}><View style={[styles.rule, { backgroundColor: theme.line }]} /><T size="sm" tone="soft">or</T><View style={[styles.rule, { backgroundColor: theme.line }]} /></View>
        <Big icon="eye" onPress={() => { track('guest_started'); startGuest(); }}>Look around as a guest</Big>
        <T size="sm" tone="soft" style={styles.center}>You see a made-up person&apos;s log. Nothing you write is saved.</T>
        <View style={[styles.new, { borderColor: theme.line }]}>
          <T size="sm" bold>New here?</T>
          {config.self ? <T size="sm" tone="soft">Whoever runs this server can make an account for you.</T> : <><T size="sm" tone="soft">Accounts open one by one. Leave your email and we write when yours is ready.</T>
          <Outside href={config.site}>Join the list</Outside></>}
        </View></>}
      </>}
    </Door>
  );
}

const styles = StyleSheet.create({
  head: { gap: 4, marginBottom: 10 },
  big: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 48, borderWidth: 1, borderRadius: Radius.control + 1, paddingHorizontal: 18 },
  over: { opacity: 0.88 },
  safe: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  rule: { flex: 1, height: 1 },
  center: { textAlign: 'center' },
  note: { borderRadius: Radius.control, padding: 12 },
  new: { borderTopWidth: 1, marginTop: 14, paddingTop: 18, gap: 4, alignItems: 'flex-start' },
});
