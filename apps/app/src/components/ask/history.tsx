// The chats a person has: a new one, the ones before it under the day they were last used, and for each a small
// menu to rename or delete it. A column on a wide window, a panel over the page on a small one.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Ask } from '@/components/files/menu';
import { Icon } from '@/components/icon';
import { Drop, MenuItem } from '@/components/popover';
import { Button, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import type { Chat } from '@/data/ask-chats';
import { useTheme } from '@/hooks/use-theme';

import { goesLine, grouped } from './model';
import type { AskPage } from './use-ask';

function Line({ chat, on, onOpen, onRename, onDelete }: { chat: Chat; on: boolean; onOpen: () => void; onRename: (title: string) => Promise<string | null>; onDelete: () => void }) {
  const theme = useTheme();
  const [name, setName] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const goes = goesLine(chat);
  const save = async () => {
    if (name === null) return;
    const clean = name.trim();
    if (!clean || clean === chat.title) { setName(null); return; }
    const bad = await onRename(clean);
    setProblem(bad);
    if (!bad) setName(null);
  };
  if (name !== null) return (
    <View style={styles.naming}>
      <TextInput autoFocus selectTextOnFocus value={name} onChangeText={setName} onSubmitEditing={save} onBlur={save} maxLength={80} accessibilityLabel="Name of the chat"
        onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') { setProblem(null); setName(null); } }}
        style={[styles.name, { borderColor: theme.edge, color: theme.text, backgroundColor: theme.raised }]} />
      {problem && <Warn>{problem}</Warn>}
    </View>
  );
  return (
    <View style={[styles.line, on && { backgroundColor: theme.backgroundSelected }]}>
      <Pressable onPress={onOpen} accessibilityRole="link" aria-current={on ? 'page' : undefined} accessibilityLabel={goes ? `${chat.title}. ${goes}` : chat.title} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.open, hovered && !on && { backgroundColor: theme.hover }]}>
        <T size="sm" bold={on} numberOfLines={1}>{chat.title}</T>
        {goes !== '' && <T size="xs" style={{ color: theme.accent }}>{goes}</T>}
      </Pressable>
      <Drop bare width={180} hint={`Rename or delete ${chat.title}`} style={styles.dots} label={<Icon name="more-horizontal" size={16} tone="soft" />}
        menu={(close) => <>
          <MenuItem icon="edit-2" onPress={() => { close(); setName(chat.title); }}>Rename</MenuItem>
          <MenuItem icon="trash-2" danger onPress={() => { close(); onDelete(); }}>Delete</MenuItem>
        </>} />
    </View>
  );
}

export function History({ page, sheet, onGo }: { page: AskPage; /** On a small window: windows come up from the bottom. */ sheet: boolean; onGo?: () => void }) {
  const theme = useTheme();
  const [removing, setRemoving] = useState<Chat | 'all' | null>(null);
  const chats = page.list?.chats ?? [];
  const go = (id: string) => { page.go(id); onGo?.(); };
  return (
    <View style={styles.all}>
      <View style={styles.top}><Button quiet icon="edit" onPress={() => go('')}>New chat</Button></View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
        {page.listError ? <View style={styles.pad}><Warn>{page.listError}</Warn><Button quiet icon="refresh-cw" onPress={page.reloadList}>Try again</Button></View>
          : chats.length === 0 ? <T size="sm" tone="soft" style={styles.pad}>{page.listLoading ? 'Loading your chats.' : 'Your chats are kept here.'}</T>
          : grouped(chats).map((g) => (
            <View key={g.title} style={styles.group}>
              <T size="xs" tone="soft" accessibilityRole="header" style={styles.when}>{g.title}</T>
              {g.chats.map((c) => <Line key={c.id} chat={c} on={c.id === page.id} onOpen={() => go(c.id)} onRename={(title) => page.rename(c.id, title)} onDelete={() => setRemoving(c)} />)}
            </View>
          ))}
      </ScrollView>
      {page.list && <View style={[styles.foot, { borderColor: theme.line }]}>
        <T size="xs" tone="soft">We keep {page.list.limits.chats} chats. One you do not use is deleted after {page.list.limits.days} days. Your log always stays.</T>
        {chats.length > 0 && <Pressable onPress={() => setRemoving('all')} accessibilityRole="button" hitSlop={6}><T size="xs" bold style={{ color: theme.danger }}>Delete all chats</T></Pressable>}
      </View>}
      {removing && <Ask sheet={sheet} title={removing === 'all' ? 'Delete all chats?' : 'Delete this chat?'} yes="Delete" busyText="Deleting." onClose={() => setRemoving(null)}
        text={`${removing === 'all' ? 'Every question you asked and its answer' : `“${removing.title}”`} is deleted for good. The entries in your log stay as they are.`}
        run={() => (removing === 'all' ? page.removeAll() : page.remove(removing.id))} />}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { flex: 1, minHeight: 0 },
  top: { padding: Spacing.three, paddingBottom: Spacing.two },
  scroll: { flex: 1 },
  list: { paddingHorizontal: Spacing.two, paddingTop: Spacing.two, paddingBottom: Spacing.three, gap: Spacing.three },
  pad: { padding: Spacing.two, gap: Spacing.two },
  group: { gap: 1 },
  when: { fontWeight: 600, paddingHorizontal: 10, paddingBottom: 4 },
  line: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.control },
  open: { flex: 1, minWidth: 0, minHeight: 38, justifyContent: 'center', paddingVertical: 6, paddingLeft: 10, borderRadius: Radius.control },
  dots: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.control },
  naming: { gap: Spacing.one, paddingVertical: 1 },
  name: { minHeight: 38, borderWidth: 1, borderRadius: Radius.control, paddingHorizontal: 9, fontSize: 15 },
  foot: { borderTopWidth: 1, padding: Spacing.three, gap: 6 },
});
