// The pieces of the work log that more than one screen shows: the box you write in, one entry,
// and the twelve-week picture of how often you wrote.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { KIND, WORK, companyOf, dayLabel, heat, looksSensitive, type Entry, type Kind } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { config } from '@/lib/config';

import { Button, Card, Field, Label, Pill, Row, T, Toggle } from './ui';

const live = config.mode === 'live';   // the person's own log, saved; no sample companies or projects on screen

/** What was typed, as the text to keep and the #tags in it. */
function parse(typed: string) {
  return { clean: typed.replace(/#[\w-]+/g, '').replace(/\s+/g, ' ').trim(), tags: (typed.match(/#[\w-]+/g) ?? []).map((t) => t.slice(1).toLowerCase()) };
}

export function Composer({ focusOn }: { focusOn?: number }) {
  const theme = useTheme();
  const { add, entries, error } = useStore();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>('shipped');
  const [company, setCompany] = useState(WORK[0].name);
  const [project, setProject] = useState<string | undefined>();
  const [sensitive, setSensitive] = useState(false);
  const [saving, setSaving] = useState(false);
  const work = WORK.find((w) => w.name === company)!;
  const warn = looksSensitive(text) && !sensitive;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => { if (focusOn) input.current?.focus(); }, [focusOn]);
  const { clean, tags } = parse(text);
  // Live: the projects this person has already written under, the latest first.
  const mine = [...new Set(entries.map((e) => e.project).filter((p): p is string => !!p))].slice(0, 6);
  const save = async () => {
    if (clean.length < 3) { input.current?.focus(); return; }
    if (saving) return;
    setSaving(true);
    // What was typed is cleared only once it is saved, so a refused entry is not lost.
    const saved = await add(clean, kind, tags, live ? project?.trim() || undefined : project ?? work.projects[0], sensitive);
    setSaving(false);
    if (!saved) return;
    setText('');
    setSensitive(false);
  };
  return (
    <Card>
      <TextInput
        ref={input} value={text} onChangeText={setText} multiline
        placeholder="What did you do today? One or two lines is enough. Add #tags if you like."
        placeholderTextColor={theme.textSecondary} accessibilityLabel="New entry"
        style={[styles.input, { color: theme.text }]}
      />
      <Row style={styles.between}>
        <Row>
          {(Object.keys(KIND) as Kind[]).map((k) => <Pill key={k} dot={KIND[k].color} selected={kind === k} onPress={() => setKind(k)}>{KIND[k].label}</Pill>)}
          {tags.map((t) => <Pill key={t}>#{t}</Pill>)}
        </Row>
        <Button onPress={save}>{saving && live ? 'Saving.' : 'Save entry'}</Button>
      </Row>
      {live ? <>
        <Field label="Project (optional)" value={project ?? ''} onChangeText={setProject} maxLength={80} placeholder="What this was part of" />
        {mine.length > 0 && <Row>{mine.map((p) => <Pill key={p} selected={project === p} onPress={() => setProject(project === p ? undefined : p)}>{p}</Pill>)}</Row>}
      </> : <>
        <Row><Label>Company</Label>{WORK.map((w) => <Pill key={w.name} selected={company === w.name} onPress={() => { setCompany(w.name); setProject(undefined); }}>{w.name}</Pill>)}<T size="xs" tone="soft">{work.industry}</T></Row>
        <Row><Label>Project</Label>{work.projects.map((p) => <Pill key={p} selected={project === p} onPress={() => setProject(project === p ? undefined : p)}>{p}</Pill>)}</Row>
      </>}
      <Toggle on={sensitive} onChange={setSensitive}>🔒 Private entry: kept in your log, never used by AI or put on a resume</Toggle>
      {warn && <View style={styles.warn}><T size="sm" style={styles.warnText}>This looks like it may hold something sensitive (a secret, a customer or a number). Take it out, or mark the entry private.</T></View>}
      {error && <View style={styles.warn} accessibilityRole="alert"><T size="sm" style={styles.warnText}>{error}</T></View>}
    </Card>
  );
}

/** Live only: change or remove one entry, where it stands. */
function EntryActions({ entry }: { entry: Entry }) {
  const { update, remove } = useStore();
  const [mode, setMode] = useState<'idle' | 'edit' | 'remove' | 'busy'>('idle');
  const [text, setText] = useState('');
  const [sensitive, setSensitive] = useState(false);
  const open = () => { setText([entry.text, ...entry.tags.map((t) => `#${t}`)].join(' ')); setSensitive(!!entry.sensitive); setMode('edit'); };
  const { clean, tags } = parse(text);
  const save = async () => {
    if (clean.length < 3) return;
    setMode('busy');
    setMode((await update(entry.id, { text: clean, tags, sensitive })) ? 'idle' : 'edit');   // on failure the composer's line says why
  };
  const drop = async () => { setMode('busy'); if (!(await remove(entry.id))) setMode('idle'); };
  if (mode === 'busy') return <T size="xs" tone="soft">Saving.</T>;
  if (mode === 'edit') return (
    <View style={styles.editing}>
      <Field label="Change this entry. #tags work here too." value={text} onChangeText={setText} tall maxLength={2000} />
      <Toggle on={sensitive} onChange={setSensitive}>🔒 Private entry</Toggle>
      <Row><Button onPress={save}>Save</Button><Button quiet onPress={() => setMode('idle')}>Cancel</Button></Row>
    </View>
  );
  if (mode === 'remove') return <Row><T size="sm">Remove this entry for good?</T><Button onPress={drop}>Remove</Button><Button quiet onPress={() => setMode('idle')}>Keep</Button></Row>;
  return <Row><Pill onPress={open}>Edit</Pill><Pill onPress={() => setMode('remove')}>Remove</Pill></Row>;
}

/** Where an entry belongs: company and project on sample data, the project alone in a person's own log. */
const placeOf = (entry: Entry) => (live ? entry.project : `${companyOf(entry.project)} · ${entry.project}`);

export function EntryRow({ entry, compact }: { entry: Entry; compact?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.entry}>
      <View style={styles.rail}><View style={[styles.node, { backgroundColor: KIND[entry.kind].color }]} /><View style={[styles.line, { backgroundColor: theme.line }]} /></View>
      <View style={styles.entryBody}>
        <Row><Label>{entry.time} · {KIND[entry.kind].label}</Label>{entry.sensitive && <Pill>🔒 Private</Pill>}</Row>
        <T numberOfLines={compact ? 2 : undefined}>{entry.text}</T>
        {!compact && (
          <Row>
            {entry.tags.map((t) => <Pill key={t}>#{t}</Pill>)}
            {entry.project && <T size="xs" tone="soft">▸ {placeOf(entry)}</T>}
            {entry.link && <T size="xs" tone="soft">↗ {entry.link}</T>}
          </Row>
        )}
        {live && !compact && <EntryActions entry={entry} />}
      </View>
    </View>
  );
}

/** One entry as a card, for the card view. */
export function EntryCard({ entry }: { entry: Entry }) {
  return (
    <Card style={styles.entryCard}>
      <View style={[styles.stripe, { backgroundColor: KIND[entry.kind].color }]} />
      <Label>{dayLabel(entry.daysAgo)} · {KIND[entry.kind].label}</Label>
      <T>{entry.text}</T>
      <View style={styles.grow} />
      {entry.project && <T size="xs" tone="soft">▸ {placeOf(entry)}{entry.sensitive ? '  ·  🔒 private' : ''}</T>}
      <Row>{entry.tags.map((t) => <Pill key={t}>#{t}</Pill>)}</Row>
    </Card>
  );
}

export function Heat() {
  const theme = useTheme();
  const { entries } = useStore();
  const days = heat(entries, live);
  const shade = (n: number) => (n === 0 ? theme.backgroundSelected : n === 1 ? '#f9c3ad' : n === 2 ? '#ff8f66' : Brand.orange);
  return (
    <View style={styles.heatWrap}>
      <View style={styles.heat}>
        {Array.from({ length: 12 }, (_, w) => (
          <View key={w} style={styles.week}>
            {days.slice(w * 7, w * 7 + 7).map((n, d) => <View key={d} accessibilityLabel={`${n} entries`} style={[styles.cell, { backgroundColor: shade(n) }]} />)}
          </View>
        ))}
      </View>
      <Row gap={4}><T size="xs" tone="soft">Less</T>{[0, 1, 2, 3].map((n) => <View key={n} style={[styles.key, { backgroundColor: shade(n) }]} />)}<T size="xs" tone="soft">More</T></Row>
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 76, fontSize: 16, lineHeight: 23, textAlignVertical: 'top', ...({ outlineStyle: 'none' } as object) },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  entry: { flexDirection: 'row', gap: Spacing.two + 4 },
  rail: { alignItems: 'center', width: 12, paddingTop: 4 },
  node: { width: 10, height: 10, borderRadius: 5 },
  line: { flex: 1, width: 1, marginTop: 4 },
  entryBody: { flex: 1, gap: 5, paddingBottom: Spacing.three },
  entryCard: { flexGrow: 1, flexBasis: 250, maxWidth: 420, overflow: 'hidden', paddingTop: Spacing.three + 6 },
  stripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 5 },
  grow: { flex: 1 },
  editing: { gap: Spacing.two },
  warn: { backgroundColor: '#fff1c9', borderRadius: 10, padding: Spacing.two + 2 },
  warnText: { color: '#5b4300' },
  heatWrap: { gap: Spacing.two },
  heat: { flexDirection: 'row', gap: 4 },
  week: { flex: 1, gap: 4, maxWidth: 22 },
  cell: { aspectRatio: 1, borderRadius: 4 },
  key: { width: 11, height: 11, borderRadius: 3 },
});
