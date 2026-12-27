// The search window, opened with "/" or Cmd+K: pages, things to do, and everything the person has kept.
// Arrows move, Enter opens, Escape closes. Every result, with filters, is on the search page.
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';

import { SHOWN } from '@/constants/tabs';
import { Radius } from '@/constants/theme';
import { useFind, type Hit } from '@/data/find';
import { KIND } from '@/data/sample';
import { whenOf } from '@/data/span';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

import { Icon, type IconName } from '../icon';
import { CompanyMark, ProjectMark } from '../marks';
import { T, Tile } from '../ui';
import { Key } from './sidebar';

type Line = { key: string; group: string; icon: IconName; title: string; note?: string; run: () => void; hit?: Hit };
const ICON = { Jobs: 'target', Companies: 'briefcase', Projects: 'layers', Skills: 'award' } as const;
const PER_GROUP = 5;

export function Finder({ onClose, onNew }: { onClose: () => void; onNew: () => void }) {
  const theme = useTheme();
  const win = useWindowDimensions();
  const router = useRouter();
  const { setQuery } = useStore();
  const [words, setWords] = useState('');
  const [at, setAt] = useState(0);
  const { text, found, others, groups, busy, problem } = useFind(words);
  const narrow = win.width < 640;

  const lines = useMemo<Line[]>(() => {
    const go = (href: Href) => () => { onClose(); router.navigate(href); };
    const low = text.toLowerCase();
    const fits = (...all: (string | undefined)[]) => { const s = all.join(' ').toLowerCase(); return low.split(/\s+/).every((w) => s.includes(w)); };
    const todo: Line[] = [
      { key: 'new', group: 'Do', icon: 'plus', title: 'Write a new entry', note: 'What did you do today?', run: () => { onClose(); onNew(); } },
      { key: 'job', group: 'Do', icon: 'link', title: 'Add a job by link', note: 'Paste the address of the posting', run: go({ pathname: '/jobs', params: { view: 'applications', add: 'link' } }) },
      { key: 'project', group: 'Do', icon: 'layers', title: 'Add a project', run: go({ pathname: '/projects', params: { add: '1' } }) },
      { key: 'import', group: 'Do', icon: 'upload', title: 'Import a resume', note: 'Turn the resume you have into a log', run: go('/import') },
    ];
    const pages = SHOWN.filter((p) => !['search', 'import', 'authorize'].includes(p.name)).map((p): Line => ({ key: p.name, group: 'Go to', icon: p.icon, title: p.label, note: text ? p.group : undefined, run: go(p.href as Href) }));
    if (!text) return [...todo, ...pages];
    const also = new Map(SHOWN.map((p) => [p.name, p.also]));
    return [
      ...pages.filter((p) => fits(p.title, also.get(p.key))).slice(0, 4),
      ...todo.filter((d) => fits(d.title, d.note)).slice(0, 3),
      ...found.slice(0, PER_GROUP).map((e): Line => ({ key: `e-${e.id}`, group: 'Entries', icon: e.sensitive ? 'lock' : 'edit-3', title: e.text, note: `${whenOf(e)} · ${KIND[e.kind].label}${e.project ? ` · ${e.project}` : ''}`, run: go('/log') })),
      ...groups.flatMap((g) => others[g].slice(0, PER_GROUP).map((h): Line => ({ key: `${g}-${h.key}`, group: g, icon: ICON[g], title: h.title, note: h.note, run: go(h.href), hit: h }))),
      { key: 'all', group: 'More', icon: 'search', title: `See every result for "${text}"`, note: 'With filters by kind and date', run: () => { setQuery(text); onClose(); router.navigate('/search'); } },
    ];
  }, [text, found, others, groups, onClose, onNew, router, setQuery]);
  const on = Math.min(at, lines.length - 1);

  useEffect(() => { document.getElementById(`find-${on}`)?.scrollIntoView({ block: 'nearest' }); }, [on]);
  const key = (e: { nativeEvent: { key: string }; preventDefault: () => void }) => {
    const k = e.nativeEvent.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); setAt((on + (k === 'ArrowDown' ? 1 : lines.length - 1)) % lines.length); }
    if (k === 'Enter') { e.preventDefault(); lines[on]?.run(); }
    if (k === 'Escape') { e.preventDefault(); onClose(); }
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Pressable style={[StyleSheet.absoluteFill, styles.shade]} onPress={onClose} accessibilityLabel="Close the search" {...({ tabIndex: -1 } as object)} />
      <View accessibilityViewIsModal aria-label="Search" style={[styles.window, narrow ? styles.windowNarrow : { top: win.height * 0.09, maxHeight: Math.min(608, win.height * 0.8) }, { backgroundColor: theme.raised, boxShadow: theme.float }]}>
        <View style={[styles.box, { borderColor: theme.line }]}>
          <Icon name="search" size={18} tone="soft" />
          <TextInput autoFocus value={words} onChangeText={(t) => { setWords(t); setAt(0); }} onKeyPress={key} placeholder="Search your log, jobs, projects, pages" placeholderTextColor={theme.textSecondary} accessibilityLabel="Search everything" autoCorrect={false} spellCheck={false} style={[styles.input, { color: theme.text }]} />
          {busy && <ActivityIndicator size="small" color={theme.textSecondary} accessibilityLabel="Searching" />}
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}>{narrow ? <Icon name="x" size={18} tone="soft" /> : <Key>esc</Key>}</Pressable>
        </View>
        <ScrollView style={styles.list} contentContainerStyle={styles.listInner} keyboardShouldPersistTaps="handled">
          {problem && <T size="sm" style={[styles.problem, { color: theme.danger }]}>{problem}</T>}
          {lines.map((line, i) => (
            <View key={line.key}>
              {line.group !== lines[i - 1]?.group && <T size="xs" tone="soft" style={styles.group}>{line.group}</T>}
              <Pressable nativeID={`find-${i}`} onPress={line.run} onHoverIn={() => setAt(i)} accessibilityRole="button" accessibilityState={{ selected: i === on }} style={[styles.line, i === on && { backgroundColor: theme.sunken }]}>
                {line.hit?.company ? <CompanyMark name={line.hit.company.name} icon={line.hit.company.icon} size={28} /> : line.hit?.project ? <ProjectMark project={line.hit.project} size={28} /> : <Tile icon={line.icon} size={28} />}
                <View style={styles.words}><T numberOfLines={1} style={styles.title}>{line.title}</T>{!!line.note && <T size="xs" tone="soft" numberOfLines={1}>{line.note}</T>}</View>
                {i === on && !narrow && <Icon name="corner-down-left" size={14} tone="soft" />}
              </Pressable>
            </View>
          ))}
        </ScrollView>
        {!narrow && <View style={[styles.foot, { borderColor: theme.line }]}><Key>↑</Key><Key>↓</Key><T size="xs" tone="soft">move</T><Key>enter</Key><T size="xs" tone="soft">open</T><View style={styles.flex} /><Key>N</Key><T size="xs" tone="soft">new entry, from any page</T></View>}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shade: { backgroundColor: 'rgba(10,11,14,0.45)' },
  window: { position: 'absolute', alignSelf: 'center', width: 720, maxWidth: '94%', borderRadius: Radius.window, overflow: 'hidden' },
  windowNarrow: { top: 0, bottom: 0, left: 0, right: 0, width: '100%', maxWidth: '100%', borderRadius: 0 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, paddingVertical: 10, paddingHorizontal: 18 },
  input: { flex: 1, minWidth: 0, height: 36, fontSize: 17, ...({ outlineStyle: 'none' } as object) },
  list: { flexShrink: 1 },
  listInner: { paddingTop: 4, paddingBottom: 10, paddingHorizontal: 8 },
  group: { fontWeight: 600, paddingTop: 11, paddingBottom: 4, paddingHorizontal: 10 },
  problem: { padding: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42, borderRadius: 10, paddingVertical: 5, paddingHorizontal: 10 },
  words: { flex: 1, minWidth: 0 },
  title: { fontWeight: 500 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, paddingVertical: 9, paddingHorizontal: 18 },
});
