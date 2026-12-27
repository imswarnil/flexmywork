// The three buttons at the top right of the app: notifications, light or dark, and help.
// Notifications and the help conversation come from `data/inbox` (the API for a signed-in person,
// made-up ones for a guest). Each opens on a click and closes on a second click, outside or Escape.
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { useInbox, type Note } from '@/data/inbox';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { APPEARANCES, useAppearance, type Appearance } from '@/lib/appearance';
import { config } from '@/lib/config';
import { useLive } from '@/lib/session';

import { Flexa } from './flexa';
import { Icon, type IconName } from './icon';
import { Drop, IconButton, MenuItem, MenuLabel, Sheet } from './popover';
import { Button, Outside, Row, T, Warn } from './ui';

/** "5 minutes ago", "yesterday", or a date. */
export function ago(iso: string) {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: days > 300 ? 'numeric' : undefined });
}

const NOTE_ICON: Record<string, IconName> = { support: 'message-square', talk: 'mail', match: 'briefcase', dream: 'star', plan: 'map', resume: 'file-text', welcome: 'smile', system: 'info' };
const round = (name: Appearance): IconName => (name === 'system' ? 'monitor' : name === 'light' ? 'sun' : 'moon');
const APPEARANCE_NAME: Record<Appearance, string> = { system: 'Same as this device', light: 'Light', dark: 'Dark' };

export function ThemeButton() {
  const { appearance, scheme, setAppearance } = useAppearance();
  return (
    <Drop bare hint={`Light or dark. Now: ${APPEARANCE_NAME[appearance]}`} width={220} style={styles.round}
      label={(open) => <View style={styles.round} {...({ title: 'Light or dark' } as object)}><Icon name={scheme === 'dark' ? 'moon' : 'sun'} size={18} tone={open ? 'text' : undefined} /></View>}
      menu={(close) => <>
        <MenuLabel>Appearance</MenuLabel>
        {APPEARANCES.map((a) => <MenuItem key={a} icon={round(a)} selected={appearance === a} onPress={() => { setAppearance(a); track('theme_changed', { theme: a }); close(); }}>{APPEARANCE_NAME[a]}</MenuItem>)}
      </>} />
  );
}

function NoteRow({ note, onOpen }: { note: Note; onOpen: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onOpen} accessibilityRole="menuitem" accessibilityLabel={`${note.read ? '' : 'New. '}${note.title}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.note, (hovered || pressed) && { backgroundColor: theme.backgroundSelected }]}>
      <View style={[styles.noteIcon, { backgroundColor: note.read ? theme.backgroundSelected : theme.accentBg }]}><Icon name={NOTE_ICON[note.kind] ?? 'bell'} size={15} color={note.read ? theme.textSecondary : theme.accentText} /></View>
      <View style={styles.flex}>
        <T size="sm" bold={!note.read}>{note.title}</T>
        {note.text !== '' && <T size="xs" tone="soft" numberOfLines={3}>{note.text}</T>}
        <T size="xs" tone="soft">{ago(note.at)}</T>
      </View>
      {!note.read && <View style={styles.unread} />}
    </Pressable>
  );
}

export function NotificationsButton() {
  const theme = useTheme();
  const router = useRouter();
  const inbox = useInbox();
  const open = (note: Note, close: () => void) => {
    close();
    if (!note.read) inbox.markRead([note.id]);
    track('notification_opened', { kind: NOTE_ICON[note.kind] ? note.kind : 'other' });
    if (note.kind === 'support') inbox.setHelpOpen(true);
    else if (note.link) router.navigate(note.link as Href);
  };
  return (
    <Drop bare scroll={false} hint={inbox.unread ? `Notifications, ${inbox.unread} new` : 'Notifications'} width={380} style={styles.round}
      label={(isOpen) => (
        <View style={[styles.round, isOpen && { backgroundColor: theme.backgroundSelected }]} {...({ title: 'Notifications' } as object)}>
          <Icon name="bell" size={18} />
          {inbox.unread > 0 && <View style={[styles.badge, { borderColor: theme.background }]}><T size="xs" bold style={styles.badgeText}>{inbox.unread > 9 ? '9+' : inbox.unread}</T></View>}
        </View>
      )}
      menu={(close) => (
        <View style={styles.panel}>
          <Row style={[styles.panelHead, { borderColor: theme.line }]}>
            <T bold style={styles.flex}>Notifications</T>
            {inbox.unread > 0 && <Pressable onPress={() => inbox.markRead()} accessibilityRole="button" hitSlop={6}><T size="xs" bold style={{ color: theme.accent }}>Mark all as read</T></Pressable>}
          </Row>
          <ScrollView style={styles.panelList} contentContainerStyle={styles.panelInner}>
            {inbox.notesState === 'loading' && inbox.notes.length === 0 && <View style={styles.empty}><ActivityIndicator color={theme.textSecondary} accessibilityLabel="Loading" /></View>}
            {inbox.notesState === 'failed' && <View style={styles.empty}><T size="sm" tone="soft" style={styles.center}>We could not load your notifications.</T><Button quiet icon="refresh-cw" onPress={inbox.reloadNotes}>Try again</Button></View>}
            {inbox.notesState === 'ready' && inbox.notes.length === 0 && <View style={styles.empty}><Icon name="bell-off" size={22} tone="soft" /><T size="sm" bold>Nothing new.</T><T size="xs" tone="soft" style={styles.center}>{config.self ? 'An opening that fits you and changes to your plan show up here.' : 'A reply from the team, a job that matches a company you follow, and changes to your plan show up here.'}</T></View>}
            {inbox.notes.map((n) => <NoteRow key={n.id} note={n} onOpen={() => open(n, close)} />)}
          </ScrollView>
        </View>
      )} />
  );
}

/** `hidden` leaves only the panel, for when another button opens it. */
export function HelpButton({ hidden }: { hidden?: boolean }) {
  const inbox = useInbox();
  return <>
    {!hidden && <IconButton icon="help-circle" label="Help and support" selected={inbox.helpOpen || undefined} onPress={() => { inbox.setHelpOpen(true); track('support_opened'); }} />}
    <HelpPanel />
  </>;
}

/** The conversation with the team: everything the person wrote and every reply, oldest first. */
function HelpPanel() {
  const theme = useTheme();
  const live = useLive();
  const inbox = useInbox();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const count = inbox.messages.length;
  useEffect(() => { if (inbox.helpOpen) setTimeout(() => list.current?.scrollToEnd({ animated: false }), 50); }, [inbox.helpOpen, count]);
  const send = async () => {
    const clean = text.trim();
    if (clean.length < 3 || busy) return;
    setBusy(true); setProblem(null);
    const said = await inbox.send(clean);
    setBusy(false);
    if (said) { setProblem(said); return; }
    setText('');
  };
  return (
    <Sheet open={inbox.helpOpen} onClose={() => inbox.setHelpOpen(false)} title="Help" icon="help-circle"
      foot={<>
        {problem && <Warn>{problem}</Warn>}
        <TextInput value={text} onChangeText={setText} multiline maxLength={2000} placeholder="Write to the team. What happened, and what did you expect?" placeholderTextColor={theme.textSecondary} accessibilityLabel="Your message to the team"
          onKeyPress={(e) => { const k = e.nativeEvent as { key: string; metaKey?: boolean; ctrlKey?: boolean }; if (k.key === 'Enter' && (k.metaKey || k.ctrlKey)) { e.preventDefault(); send(); } }}
          style={[styles.write, { borderColor: theme.line, backgroundColor: theme.background, color: theme.text }]} />
        <Row style={styles.between}>
          <T size="xs" tone="soft" style={styles.flex}>{live ? 'We read every message and answer here. You get a notification when we do.' : 'Guest mode: nothing is sent. Sign in to write to the team.'}</T>
          <Button icon="send" onPress={send} disabled={busy || text.trim().length < 3}>{busy ? 'Sending.' : 'Send'}</Button>
        </Row>
      </>}>
      <ScrollView ref={list} contentContainerStyle={styles.thread}>
        <View style={[styles.intro, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]}>
          <Row gap={Spacing.three} style={styles.between}><View style={styles.flex}><T bold>Stuck, or something looks wrong?</T>
          <T size="sm" tone="soft">Write to us below. A person on the team answers, and the whole conversation stays here.</T></View><Flexa mood="happy" size={52} /></Row>
          <Row gap={Spacing.three}><Outside href={`${config.site}/help`}>Help pages</Outside><Outside href={`${config.site}/privacy`}>Privacy</Outside></Row>
        </View>
        {inbox.supportState === 'loading' && count === 0 && <View style={styles.empty}><ActivityIndicator color={theme.textSecondary} accessibilityLabel="Loading" /></View>}
        {inbox.supportState === 'failed' && <View style={styles.empty}><T size="sm" tone="soft" style={styles.center}>We could not load the conversation.</T><Button quiet icon="refresh-cw" onPress={inbox.reloadSupport}>Try again</Button></View>}
        {inbox.supportState === 'ready' && count === 0 && <View style={styles.empty}><Icon name="message-square" size={22} tone="soft" /><T size="sm" tone="soft" style={styles.center}>No messages yet. Yours will show here, with our replies under them.</T></View>}
        {inbox.messages.map((m) => {
          const mine = m.from === 'person';
          return (
            <View key={m.id} style={[styles.turn, mine ? styles.mine : styles.theirs]}>
              <View style={[styles.bubble, mine ? { backgroundColor: theme.text } : { backgroundColor: theme.backgroundElement, borderColor: theme.line, borderWidth: 1 }]}>
                {!mine && <Row gap={5}><View style={styles.teamDot} /><T size="xs" bold>Flexmywork team</T></Row>}
                <T size="sm" selectable style={mine && { color: theme.background }}>{m.text}</T>
              </View>
              <T size="xs" tone="soft">{mine ? 'You' : 'Team'} · {ago(m.at)}</T>
            </View>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 1 },
  center: { textAlign: 'center' },
  between: { justifyContent: 'space-between', gap: Spacing.two, flexWrap: 'nowrap', alignItems: 'center' },
  round: { width: 36, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 1, right: 0, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 3, backgroundColor: Brand.orange, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 10.5, lineHeight: 13 },
  panel: { maxHeight: 520, flexShrink: 1 },
  panelHead: { paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three, borderBottomWidth: 1, flexWrap: 'nowrap' },
  panelList: { flexGrow: 0 },
  panelInner: { padding: 6, gap: 2 },
  note: { flexDirection: 'row', gap: Spacing.two + 2, padding: Spacing.two + 2, borderRadius: 10, alignItems: 'flex-start' },
  noteIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: Brand.orange, marginTop: 6 },
  empty: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.five, paddingHorizontal: Spacing.three },
  thread: { padding: Spacing.three, gap: Spacing.three },
  intro: { borderWidth: 1, borderRadius: 14, padding: Spacing.three, gap: 6 },
  turn: { gap: 3, maxWidth: '88%' },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { borderRadius: 14, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two + 4, gap: 3 },
  teamDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Brand.orange },
  write: { borderWidth: 1, borderRadius: 9, padding: Spacing.two + 2, minHeight: 76, maxHeight: 160, fontSize: 15.5, lineHeight: 22, textAlignVertical: 'top', ...({ outlineStyle: 'none' } as object) },
});
