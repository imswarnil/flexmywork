// What opens over the page: the menu of actions (a small panel at the pointer, or a sheet from the
// bottom on a phone), and the small windows that ask for a name, a place or a yes.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { IconButton, MenuItem, MenuLabel, Popover } from '@/components/popover';
import { Button, Field, Row, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import type { Folder } from '@/data/documents';
import { useTheme } from '@/hooks/use-theme';

import { FolderBadge } from './art';
import type { Point } from './desk';
import { childrenOf } from './rules';

export type Action = { label: string; icon: IconName; run: () => void; danger?: boolean };

/** Up and down walk a menu, and it opens with its first line ready. */
function useMenuKeys(open: boolean) {
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return;
    const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const first = setTimeout(() => items()[0]?.focus(), 30);
    const key = (e: KeyboardEvent) => {
      const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      const all = items(), i = all.indexOf(document.activeElement as HTMLElement);
      all[(i + by + all.length) % all.length]?.focus();
    };
    document.addEventListener('keydown', key);
    return () => { clearTimeout(first); document.removeEventListener('keydown', key); };
  }, [open]);
}

export function ActionMenu({ at, title, actions, onClose, sheet }: { at: Point | null; title?: string; actions: Action[]; onClose: () => void; sheet: boolean }) {
  useMenuKeys(!!at);
  if (!at) return null;
  const lines = actions.map((a) => <MenuItem key={a.label} icon={a.icon} danger={a.danger} onPress={() => { onClose(); a.run(); }}>{a.label}</MenuItem>);
  if (!sheet) return <Popover at={at} onClose={onClose} width={232}>{title && <MenuLabel>{title}</MenuLabel>}{lines}</Popover>;
  return <Window title={title ?? 'Documents'} onClose={onClose} sheet><View style={styles.big} accessibilityRole="menu">{lines}</View></Window>;
}

/** A small window in the middle of the page, or a sheet at the bottom of a phone. */
export function Window({ title, onClose, children, foot, sheet, width = 420 }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; sheet: boolean; width?: number }) {
  const theme = useTheme();
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Pressable style={[StyleSheet.absoluteFill, styles.shade]} onPress={onClose} accessibilityLabel="Close" {...({ tabIndex: -1 } as object)} />
      <View style={[styles.stage, sheet && styles.stageSheet]} pointerEvents="box-none">
        <View aria-label={title} role="group" {...({ dataSet: { rise: '' } } as object)} style={[styles.window, sheet ? styles.windowSheet : { width }, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]}>
          <Row style={styles.head}><T bold accessibilityRole="header" style={styles.flex} numberOfLines={2}>{title}</T><IconButton icon="x" size={32} label="Close" onPress={onClose} /></Row>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {foot && <Row style={[styles.foot, { borderColor: theme.line }]}>{foot}</Row>}
        </View>
      </View>
    </Modal>
  );
}

/** Asks once. `run` answers null when it is done, or a line that says why not. */
export function Ask({ title, text, yes, busyText, run, onClose, sheet }: { title: string; text: string; yes: string; busyText: string; run: () => Promise<string | null>; onClose: () => void; sheet: boolean }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const go = async () => { setBusy(true); setProblem(null); const bad = await run(); if (bad) { setProblem(bad); setBusy(false); } else onClose(); };
  return (
    <Window title={title} onClose={busy ? () => {} : onClose} sheet={sheet} foot={<><Button danger icon="trash-2" disabled={busy} onPress={go}>{busy ? busyText : yes}</Button><Button quiet disabled={busy} onPress={onClose}>Keep</Button></>}>
      <T size="sm" tone="soft">{text}</T>
      {problem && <Warn>{problem}</Warn>}
    </Window>
  );
}

/** Asks for a name, and a link when `link` is set. */
export function NameWindow({ title, yes, placeholder, link, run, onClose, sheet }: { title: string; yes: string; placeholder: string; link?: boolean; run: (name: string, url: string) => Promise<string | null>; onClose: () => void; sheet: boolean }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const go = async () => {
    if (busy) return;
    if (!name.trim()) { setProblem('Give it a name.'); return; }
    if (link && !/^https?:\/\/\S+\.\S+/i.test(url.trim())) { setProblem('The link has to start with https:// or http://.'); return; }
    setBusy(true); setProblem(null);
    const bad = await run(name.trim(), url.trim());
    if (bad) { setProblem(bad); setBusy(false); } else onClose();
  };
  return (
    <Window title={title} onClose={onClose} sheet={sheet} foot={<><Button disabled={busy} onPress={go}>{busy ? 'Saving.' : yes}</Button><Button quiet onPress={onClose}>Cancel</Button></>}>
      <Field label="Name" value={name} onChangeText={setName} onSubmitEditing={link ? undefined : go} maxLength={link ? 120 : 80} placeholder={placeholder} autoFocus />
      {link && <Field label="Link" value={url} onChangeText={setUrl} onSubmitEditing={go} maxLength={300} autoCapitalize="none" placeholder="https://" hint="Where you keep the file. We save the address, not the file." />}
      {problem && <Warn>{problem}</Warn>}
    </Window>
  );
}

/** Picks a folder to move to. Folders these cannot go into are shown but cannot be picked. */
export function MoveWindow({ title, folders, from, problem, onMove, onNew, onClose, sheet }: { title: string; folders: Folder[]; from: string; problem: (to: string) => string | null; onMove: (to: string) => void; onNew: () => void; onClose: () => void; sheet: boolean }) {
  const theme = useTheme();
  const [to, setTo] = useState(from);
  const row = (id: string, name: string, deep: number): ReactNode => {
    const bad = id === from ? 'It is here now' : problem(id), on = to === id;
    return (
      <View key={id || 'top'}>
        <Pressable disabled={!!bad && id !== from} onPress={() => setTo(id)} accessibilityRole="radio" aria-checked={on} aria-disabled={!!bad && id !== from} accessibilityLabel={`${name}${id === from ? ', it is here now' : ''}`}
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.place, { marginLeft: deep * 18 }, (on || hovered) && { backgroundColor: theme.backgroundSelected }, !!bad && id !== from && styles.off]}>
          {id ? <FolderBadge name={name} size={26} /> : <View style={styles.home}><Icon name="home" size={14} tone="soft" /></View>}
          <T size="sm" bold={on} numberOfLines={1} style={styles.flex}>{name}</T>
          {id === from ? <T size="xs" tone="soft">Here now</T> : on && <Icon name="check" size={15} color={Brand.teal} />}
        </Pressable>
        {childrenOf(folders, id).sort((a, b) => a.name.localeCompare(b.name)).map((f) => row(f.id, f.name, id ? deep + 1 : 1))}
      </View>
    );
  };
  return (
    <Window title={title} onClose={onClose} sheet={sheet} foot={<><Button icon="corner-up-right" disabled={to === from} onPress={() => { onClose(); onMove(to); }}>Move here</Button><Button quiet icon="folder-plus" onPress={onNew}>New folder</Button></>}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Folders">{row('', 'Documents', 0)}</View>
    </Window>
  );
}

/** The name, being changed where it stands. Enter or a click elsewhere keeps it, Escape does not. */
export function RenameBox({ name, onDone }: { name: string; onDone: (name: string | null) => void }) {
  const [text, setText] = useState(name);
  const over = useRef(false);
  const end = (v: string | null) => { if (over.current) return; over.current = true; onDone(v); };
  return (
    <Field accessibilityLabel={`New name for ${name}`} value={text} onChangeText={setText} maxLength={120} autoFocus selectTextOnFocus style={styles.rename}
      onSubmitEditing={() => end(text)} onBlur={() => end(text)}
      onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') { e.stopPropagation?.(); end(null); } }} />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  big: { gap: 4, marginHorizontal: -8 },
  shade: { backgroundColor: 'rgba(10,11,14,0.45)' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.three },
  stageSheet: { justifyContent: 'flex-end', padding: 0 },
  window: { maxWidth: '100%', maxHeight: '86%', borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  windowSheet: { width: '100%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: Spacing.two },
  head: { flexWrap: 'nowrap', paddingTop: Spacing.two + 4, paddingBottom: 4, paddingLeft: Spacing.three + 2, paddingRight: Spacing.two + 2 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { paddingHorizontal: Spacing.three + 2, paddingBottom: Spacing.three, paddingTop: 4, gap: Spacing.two + 4 },
  foot: { borderTopWidth: 1, padding: Spacing.three, gap: Spacing.two },
  place: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, paddingVertical: 6, paddingHorizontal: Spacing.two, borderRadius: 10 },
  home: { width: 26, alignItems: 'center' },
  off: { opacity: 0.4 },
  rename: { paddingVertical: 4, paddingHorizontal: 8, fontSize: 14.5, lineHeight: 20, borderRadius: 8 },
});
