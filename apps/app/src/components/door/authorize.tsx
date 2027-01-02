// "May this tool connect?" A tool sends the person here with its request in the address. The server says
// who is asking and where the answer goes; nothing is trusted from the address alone, and nothing is
// allowed until the person presses Allow. Shown without the app around it, only to a signed-in person.
import { useGlobalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { ASK_FIELDS, answerTo, lookAt, type Ask, type Scope } from '@/data/integrations';
import { lineOf, useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/session';

import { Icon, type IconName } from '../icon';
import { Mark } from '../frame/mark';
import { Button, Notice, Row, T, Toggle, Warn } from '../ui';
import { Door } from './door';

const CAN: Record<Scope, { icon: IconName; title: string; note: string }> = {
  read: { icon: 'book-open', title: 'Read your work', note: 'Log, projects, skills, jobs, goals and resumes. Personal entries stay out, and confidential names are replaced.' },
  write: { icon: 'edit-3', title: 'Add and change', note: 'Write entries and keep projects, skills, jobs and goals up to date. It can take back only what it added in the last 24 hours.' },
};

export function Authorize() {
  const theme = useTheme();
  const router = useRouter();
  const { user, signOut } = useSession();
  const params = useGlobalSearchParams();
  // Only the fields of a request, and only when each was given once.
  const ask = Object.fromEntries(ASK_FIELDS.flatMap((k) => (typeof params[k] === 'string' ? [[k, params[k]]] : []))) as Ask;
  const { data, loading, error, reload } = useLoad(() => lookAt(ask), JSON.stringify(ask));
  const [write, setWrite] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const answer = async (allow: boolean) => {
    if (busy || !data) return;
    setBusy(true); setProblem(null);
    try {
      const { to } = await answerTo(ask, allow, allow ? data.scopes.filter((s) => s !== 'write' || write) : undefined);
      if (/^(javascript|data|vbscript|blob|file):/i.test(to)) throw new Error('That address is not safe to open.');
      setGone(true);
      location.assign(to);
    } catch (e) { setProblem(lineOf(e)); setBusy(false); }
  };
  if (gone) return <Door><Notice icon="check" title={`Back to ${data?.client.name ?? 'the tool'}`}>You can close this page if nothing opens.</Notice></Door>;
  if (error) return <Door><Notice error={error} onRetry={reload} /><Row style={styles.center}><Button quiet onPress={() => router.replace('/')}>Go to Flexmywork</Button></Row></Door>;
  if (loading || !data) return <Door><Notice loading shape="lines">Checking who is asking.</Notice></Door>;
  const { client, scopes } = data;
  return (
    <Door>
      <View style={styles.pair} aria-hidden>
        <View style={[styles.logo, { backgroundColor: theme.sunken, borderColor: theme.line }]}><T size="xl" bold>{client.name.slice(0, 1).toUpperCase()}</T></View>
        <View style={[styles.link, { borderColor: theme.edge }]} />
        <View style={[styles.logo, { backgroundColor: theme.raised, borderColor: theme.line }]}><Mark /></View>
      </View>
      <View style={styles.head}>
        <T size="xl" bold accessibilityRole="header" style={styles.mid}>{client.name} wants to connect to your Flexmywork</T>
        <T size="sm" tone="soft" style={styles.mid}>Signed in as {user?.email || 'you'}</T>
      </View>
      {!client.known && <Warn>We do not know this app. Its name is what it calls itself. Allow it only if you started this yourself, just now. Your answer goes to {client.host}.</Warn>}
      <View style={[styles.box, { borderColor: theme.line }]}>
        {scopes.map((s, i) => (
          <View key={s} style={[styles.scope, i > 0 && { borderTopWidth: 1, borderColor: theme.line }]}>
            <Icon name={CAN[s].icon} size={17} tone="soft" style={styles.scopeIcon} />
            <View style={styles.flex}>
              {s === 'write' ? <Toggle on={write} onChange={setWrite}><T bold>{CAN[s].title}</T></Toggle> : <T bold>{CAN[s].title}</T>}
              <T size="sm" tone="soft">{CAN[s].note}</T>
            </View>
          </View>
        ))}
      </View>
      <T size="sm" tone="soft">It never sees your password, your documents or your billing. What it may read is set under Connect your AI, and you can end this any time under Connections.</T>
      {problem && <Warn>{problem}</Warn>}
      <View style={styles.actions}>
        <View style={styles.flex}><Button quiet disabled={busy} onPress={() => answer(false)}>Not now</Button></View>
        <View style={styles.flex}><Button disabled={busy} onPress={() => answer(true)}>{busy ? 'One moment' : 'Allow'}</Button></View>
      </View>
      {client.known && <T size="xs" tone="soft" style={styles.mid}>You go back to {client.host}</T>}
      <T size="sm" tone="soft" style={styles.mid}>Not you? <T size="sm" bold onPress={signOut} accessibilityRole="button" style={styles.under}>Sign out</T></T>
    </Door>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { justifyContent: 'center' },
  mid: { textAlign: 'center' },
  pair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  logo: { width: 56, height: 56, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  link: { width: 36, borderTopWidth: 2, borderStyle: 'dashed' },
  head: { gap: 6, marginBottom: 4 },
  box: { borderWidth: 1, borderRadius: Radius.card, paddingHorizontal: 16 },
  scope: { flexDirection: 'row', gap: 12, paddingVertical: 14 },
  scopeIcon: { marginTop: 4 },
  actions: { flexDirection: 'row', gap: 10 },
  under: { textDecorationLine: 'underline' },
});
