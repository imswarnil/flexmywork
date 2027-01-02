// Connections: every tool that may reach this person's work, their own API keys, and the apps they build.
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { CopyLine, Fold } from '@/components/claude';
import type { IconName } from '@/components/icon';
import { Button, Divider, Field, Notice, Outside, Panel, Pill, Row, Screen, Segmented, Split, T, Tile, Toggle, Warn } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useIntegrations, type Fresh, type Scope } from '@/data/integrations';
import { useTheme } from '@/hooks/use-theme';
import { config } from '@/lib/config';

const API = 'https://app.flexmywork.com/api/v1';
const EVER = ['90 days', 'One year', 'No end'] as const;
const DAYS: Record<(typeof EVER)[number], number | undefined> = { '90 days': 90, 'One year': 365, 'No end': undefined };
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const can = (scopes: Scope[]) => (scopes.includes('write') ? 'Reads and writes' : 'Reads only');
const usedOn = (iso?: string) => (iso ? `last used ${day(iso)}` : 'not used yet');

/** One thing that has access. Taking access away asks once more on the button itself. */
function Line({ icon, title, note, extra, remove, word, busy }: { icon: IconName; title: string; note: string; extra?: ReactNode; remove: () => void; word: string; busy: boolean }) {
  const [sure, setSure] = useState(false);
  return (
    <View style={styles.line}>
      <Tile icon={icon} />
      <View style={styles.words}><T bold numberOfLines={1}>{title}</T><T size="sm" tone="soft">{note}</T></View>
      {extra}
      <Button quiet danger={sure} disabled={busy} onPress={() => (sure ? remove() : setSure(true))} label={`${word} ${title}`}>{sure ? 'Yes, do it' : word}</Button>
    </View>
  );
}

/** The secret, once. */
function Once({ fresh, done }: { fresh: Fresh; done: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.once, { borderColor: theme.accent }]} accessibilityLiveRegion="polite">
      <T bold>{fresh.what === 'key' ? `Your key "${fresh.name}" is ready` : `"${fresh.name}" is ready`}</T>
      <T size="sm" tone="soft">Copy the secret now. We keep only a fingerprint of it, so it cannot be shown again. Keep it on a server or in a password manager, never in a web page or a public repository.</T>
      {fresh.clientId && <><T size="sm" bold>Client id</T><CopyLine text={fresh.clientId} what="the client id" /></>}
      <T size="sm" bold>{fresh.what === 'key' ? 'API key' : 'Client secret'}</T>
      <CopyLine main text={fresh.secret} what="the secret" />
      <Row><Button quiet icon="check" onPress={done}>I have saved it</Button></Row>
    </View>
  );
}

export default function Connections() {
  const router = useRouter();
  const c = useIntegrations();
  const [form, setForm] = useState<'key' | 'app' | null>(null);
  const [name, setName] = useState('');
  const [write, setWrite] = useState(false);
  const [ever, setEver] = useState<(typeof EVER)[number]>('90 days');
  const [back, setBack] = useState('');
  const open = (what: 'key' | 'app') => { setForm(form === what ? null : what); setName(''); setBack(''); setWrite(false); };
  const saveKey = async () => { if (await c.addKey(name.trim(), write ? ['read', 'write'] : ['read'], DAYS[ever])) setForm(null); };
  const saveApp = async () => { if (await c.addApp(name.trim(), back.split(/\s+/).filter(Boolean))) setForm(null); };
  const lede = 'Every tool that can reach your work, in one place. You decide what gets in, and you can end any of it at once.';
  if (!c.data) return <Screen title="Connections" lede={lede}>{c.error ? <Notice error={c.error} onRetry={c.reload} /> : <Notice loading>Loading your connections.</Notice>}</Screen>;
  if (!c.data.on) return <Screen title="Connections" lede={lede}><Notice icon="link" title="Not switched on yet">Connecting other tools opens soon.</Notice></Screen>;
  const { connections, keys, apps, limits } = c.data;
  return (
    <Screen title="Connections" lede={lede} action={<Button icon="link" onPress={() => router.navigate('/connect')}>Connect an assistant</Button>}>
      {c.fresh && <Once fresh={c.fresh} done={c.forget} />}
      {c.problem && <Warn>{c.problem}</Warn>}
      <Split side={<>
        <Panel icon="shield" title="How it is kept safe">
          <T size="sm" tone="soft">Personal entries stay out unless you switch them on. Confidential companies and the names you hide are replaced, for every tool, before anything is sent.</T>
          <T size="sm" tone="soft">Nothing connected here can see your password, documents or billing, or delete your log.</T>
          <Row><Button quiet icon="eye-off" onPress={() => router.navigate('/connect')}>What tools may see</Button></Row>
        </Panel>
        <Panel icon="code" title="For developers">
          <T size="sm" tone="soft">A small REST API and an MCP server, both with the same sign-in.</T>
          <T size="sm" bold>REST</T><CopyLine text={API} what="the API address" />
          <T size="sm" bold>MCP</T><CopyLine text="https://app.flexmywork.com/api/mcp" what="the MCP address" />
          <Outside href={`${API}/openapi.json`}>OpenAPI description</Outside>
          <Outside href="https://github.com/imswarnil/flexmywork/blob/main/docs/integrations.md">Guide</Outside>
        </Panel>
      </>}>
        <Panel icon="link" title="Connected tools" note="Tools you allowed to use your Flexmywork.">
          {connections.length === 0 && <T tone="soft">Nothing is connected.</T>}
          <View>{connections.map((x, i) => <View key={x.id}>{i > 0 && <Divider />}<Line icon={x.kind === 'claude' ? 'message-circle' : 'box'} title={x.name} note={`${can(x.scopes)}, ${usedOn(x.lastUsedAt)}. Since ${day(x.createdAt)}.`} word="Disconnect" busy={c.busy} remove={() => c.disconnect(x.id)} /></View>)}</View>
        </Panel>
        <Panel icon="key" title="API keys" note={`For your own scripts. ${keys.length} of ${limits.keys}.`} action={<Button quiet icon={form === 'key' ? 'x' : 'plus'} disabled={form !== 'key' && keys.length >= limits.keys} onPress={() => open('key')}>{form === 'key' ? 'Close' : 'New key'}</Button>}>
          {form === 'key' && (
            <View style={styles.form}>
              <Field label="What is it for?" value={name} onChangeText={setName} maxLength={60} placeholder="Friday report" autoFocus />
              <Toggle on={write} onChange={setWrite}>It may also add and change things</Toggle>
              <T size="sm" bold>It stops working after</T>
              <Segmented options={EVER} value={ever} onChange={setEver} />
              <Row><Button disabled={c.busy || name.trim().length < 2} onPress={saveKey}>Make the key</Button></Row>
            </View>
          )}
          {keys.length === 0 && form !== 'key' && <T tone="soft">No keys yet.</T>}
          <View>{keys.map((k, i) => <View key={k.id}>{i > 0 && <Divider />}<Line icon="key" title={k.name} note={`Ends in ${k.end}. ${can(k.scopes)}, ${usedOn(k.lastUsedAt)}.${k.expiresAt ? ` Stops on ${day(k.expiresAt)}.` : ''}`} word="Remove" busy={c.busy} remove={() => c.removeKey(k.id)} /></View>)}</View>
        </Panel>
        <Panel icon="box" title="Your apps" note="Building something other people connect to? It gets a client id and a secret." action={<Button quiet icon={form === 'app' ? 'x' : 'plus'} disabled={form !== 'app' && apps.length >= limits.apps} onPress={() => open('app')}>{form === 'app' ? 'Close' : 'New app'}</Button>}>
          {form === 'app' && (
            <View style={styles.form}>
              <Field label="Name people will see" value={name} onChangeText={setName} maxLength={60} placeholder="Weekly digest" autoFocus />
              <Field label="Where people go back to" tall value={back} onChangeText={setBack} placeholder="https://example.com/oauth/callback" hint="One full https address on each line. It must match exactly." autoCapitalize="none" autoCorrect={false} />
              <Row><Button disabled={c.busy || name.trim().length < 2 || !back.trim()} onPress={saveApp}>Make the app</Button></Row>
            </View>
          )}
          {apps.map((a) => (
            <View key={a.clientId} style={styles.app}>
              <Line icon="box" title={a.name} note={`Secret ends in ${a.end}. Since ${day(a.createdAt)}.`} word="Remove" busy={c.busy} remove={() => c.removeApp(a.clientId)} extra={<Button quiet icon="refresh-cw" disabled={c.busy} onPress={() => c.newSecret(a)}>New secret</Button>} />
              <Fold title="Client id and addresses"><CopyLine text={a.clientId} what="the client id" /><Row>{a.redirectUris.map((u) => <Pill key={u}>{u}</Pill>)}</Row></Fold>
            </View>
          ))}
          <Outside href={`${config.site}/contact`}>Building an integration? Write to us</Outside>
        </Panel>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingVertical: 12 },
  words: { flex: 1, flexBasis: 200, minWidth: 0 },
  form: { gap: 12 },
  app: { gap: 4 },
  once: { borderWidth: 1.5, borderRadius: Radius.card, padding: 20, gap: 10 },
});
