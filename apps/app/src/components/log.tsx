// The pieces of the work log that more than one screen shows: the box you write in, one entry,
// and the twelve-week picture of how often you wrote.
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { KIND, WORK, companyOf, dayLabel, heat, looksSensitive, type Entry, type Kind } from '@/data/sample';
import { live as api, type Gif } from '@/data/live';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { ApiError, messageOf } from '@/lib/api';
import { useLive } from '@/lib/session';
import { useDictation } from '@/lib/speech';

import { Button, Card, DANGER, Field, Label, Pill, Row, T, Toggle, Warn } from './ui';

// Set when the API says GIF search is not set up: the feature is then hidden until the page is reloaded.
let gifsOff = false;

/** Search for a GIF and pick one. Results come as you type, half a second after the last key
 *  (each search counts towards a small daily limit). Signed-in people only: it calls the API. */
function GifPicker({ onPick, onOff }: { onPick: (gif: Gif) => void; onOff: () => void }) {
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [gifs, setGifs] = useState<Gif[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const text = q.trim();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing old results when the box is emptied
    if (text.length < 2) { setGifs([]); setState('idle'); setProblem(null); return; }
    let gone = false;
    setState('busy');
    const timer = setTimeout(() => {
      api.gifs(text.slice(0, 50)).then(
        (found) => { if (gone) return; setGifs(found); setProblem(null); setState('done'); track('gif_searched'); },
        (e) => {
          if (gone) return;
          // Not set up on the server: take the feature away instead of showing a search that cannot work.
          if (e instanceof ApiError && e.status === 422 && /not switched on/i.test(e.message)) { gifsOff = true; onOff(); return; }
          setProblem(messageOf(e)); setGifs([]); setState('done');
        },
      );
    }, 500);
    return () => { gone = true; clearTimeout(timer); };
  }, [text, onOff]);
  return (
    <View style={[styles.gifPanel, { borderColor: theme.line, backgroundColor: theme.background }]}>
      <Field label="Find a GIF for this entry" value={q} onChangeText={setQ} maxLength={50} placeholder="Like: shipped it" autoFocus accessibilityHint="Results appear below as you type" />
      {problem && <Warn>{problem}</Warn>}
      {state === 'busy' && gifs.length === 0 && <T size="xs" tone="soft" accessibilityLiveRegion="polite">Searching.</T>}
      {state === 'done' && !problem && gifs.length === 0 && <T size="xs" tone="soft">Nothing found for that. Try another word.</T>}
      {gifs.length > 0 && (
        <View style={styles.gifGrid} accessibilityRole="list">
          {gifs.map((g) => (
            <Pressable key={g.gif} onPress={() => { track('gif_picked'); onPick(g); }} accessibilityRole="button" accessibilityLabel={`Pick GIF: ${g.title || 'no title'}`} style={({ pressed }) => [styles.gifCell, { backgroundColor: theme.backgroundSelected }, pressed && styles.pressed]}>
              <Image source={{ uri: g.small }} style={styles.gifFill} contentFit="cover" alt={g.title} />
            </Pressable>
          ))}
        </View>
      )}
      <T size="xs" tone="soft">Powered by GIPHY. 20 searches a day.</T>
    </View>
  );
}

// `live` below is always `useLive()`: the person's own log, saved; no sample companies or projects on screen.
const VOICE_SEEN = 'fmw-voice-seen';

/** What was typed, as the text to keep and the #tags in it. */
function parse(typed: string) {
  return { clean: typed.replace(/#[\w-]+/g, '').replace(/\s+/g, ' ').trim(), tags: (typed.match(/#[\w-]+/g) ?? []).map((t) => t.slice(1).toLowerCase()) };
}

export function Composer({ focusOn }: { focusOn?: number }) {
  const theme = useTheme();
  const live = useLive();
  const { add, entries, error } = useStore();
  const work = useWork();
  const [projectId, setProjectId] = useState<string | undefined>();
  const [skillsOn, setSkillsOn] = useState<string[]>([]);
  const [gif, setGif] = useState<Gif | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [noGifs, setNoGifs] = useState(gifsOff);
  const gifOff = useCallback(() => { setNoGifs(true); setGifOpen(false); }, []);
  const [text, setText] = useState('');
  // Speak to write: what was heard is put after what was already in the box when recording began.
  const before = useRef('');
  const [voiceNote, setVoiceNote] = useState(false);
  const voice = useDictation((heard) => setText([before.current, heard].filter(Boolean).join(' ')));
  const mic = () => {
    if (voice.recording) { voice.stop(); input.current?.focus(); return; }
    before.current = text.trim();
    voice.start();
    track('voice_used');
    // The first time, say plainly where the speech may go.
    try { if (!localStorage.getItem(VOICE_SEEN)) { setVoiceNote(true); localStorage.setItem(VOICE_SEEN, '1'); } } catch { setVoiceNote(true); }
  };
  const [kind, setKind] = useState<Kind>('shipped');
  const [company, setCompany] = useState(WORK[0].name);
  const [project, setProject] = useState<string | undefined>();
  const [sensitive, setSensitive] = useState(false);
  const [saving, setSaving] = useState(false);
  const job = WORK.find((w) => w.name === company)!;
  const warn = looksSensitive(text) && !sensitive;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => { if (focusOn) input.current?.focus(); }, [focusOn]);
  const { clean, tags } = parse(text);
  // Live: the projects this person has already written under, the latest first.
  const mine = [...new Set(entries.map((e) => e.project).filter((p): p is string => !!p))].slice(0, 6);
  const save = async () => {
    if (clean.length < 3) { input.current?.focus(); return; }
    if (saving) return;
    if (voice.recording) voice.stop();
    setSaving(true);
    // What was typed is cleared only once it is saved, so a refused entry is not lost.
    const saved = live
      ? await add(clean, kind, tags, work.projects.length ? undefined : project?.trim() || undefined, sensitive, { projectId, skills: skillsOn.length ? skillsOn : undefined, gif: gif?.gif })
      : await add(clean, kind, tags, project ?? job.projects[0], sensitive);
    setSaving(false);
    if (!saved) return;
    setText('');
    setSensitive(false);
    setSkillsOn([]); setGif(null); setGifOpen(false);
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
        <Row>
          {voice.supported && (
            <Pressable onPress={mic} accessibilityRole="button" accessibilityState={{ selected: voice.recording }}
              accessibilityLabel={voice.recording ? 'Stop recording' : 'Speak your entry'}
              style={({ pressed }) => [styles.mic, { borderColor: voice.recording ? DANGER : theme.line, backgroundColor: voice.recording ? DANGER : theme.backgroundElement }, pressed && styles.pressed]}>
              {voice.recording ? <View style={styles.stop} /> : <MicIcon color={theme.text} />}
              <T size="sm" bold style={voice.recording && styles.white}>{voice.recording ? 'Stop' : 'Speak'}</T>
            </Pressable>
          )}
          <Button onPress={save} disabled={saving}>{saving && live ? 'Saving.' : 'Save entry'}</Button>
        </Row>
      </Row>
      {voice.recording && <Row gap={6} accessibilityLiveRegion="polite"><View style={styles.live} /><T size="xs" tone="soft">Listening. Your words appear above. Press Stop, then read it through before you save.</T></Row>}
      {voiceNote && <T size="xs" tone="soft">Your browser turns the speech into text, not us. In some browsers that happens on the browser maker&apos;s servers.</T>}
      {voice.problem && <Warn>{voice.problem}</Warn>}
      {live ? <>
        {work.projects.length > 0
          ? <Row accessibilityRole="radiogroup" accessibilityLabel="Project"><Label>Project</Label>{work.projects.slice(0, 12).map((p) => <Pill key={p.id} selected={projectId === p.id} onPress={() => setProjectId(projectId === p.id ? undefined : p.id)}>{p.name}</Pill>)}<Link href="/projects"><T size="xs" tone="soft">+ add</T></Link></Row>
          : <>
            <Field label="Project (optional)" value={project ?? ''} onChangeText={setProject} maxLength={80} placeholder="What this was part of" />
            {mine.length > 0 && <Row>{mine.map((p) => <Pill key={p} selected={project === p} onPress={() => setProject(project === p ? undefined : p)}>{p}</Pill>)}</Row>}
            {!work.loading && <Link href="/projects"><T size="xs" tone="soft">Add your projects once, then pick one here →</T></Link>}
          </>}
        {work.skills.length > 0 && <Row accessibilityLabel="Skills this entry shows"><Label>Skills</Label>{work.skills.slice(0, 16).map((k) => { const on = skillsOn.includes(k.name); return <Pill key={k.id} selected={on} onPress={() => setSkillsOn(on ? skillsOn.filter((x) => x !== k.name) : skillsOn.length < 10 ? [...skillsOn, k.name] : skillsOn)}>{k.name}</Pill>; })}</Row>}
        {!noGifs && <>
          <Row>
            <Pill selected={gifOpen} onPress={() => setGifOpen(!gifOpen)}>{gif ? 'Change the GIF' : '+ GIF'}</Pill>
            {gif && <Pill onPress={() => setGif(null)}>Remove the GIF</Pill>}
          </Row>
          {gif && !gifOpen && <Image source={{ uri: gif.small }} style={styles.gifChosen} contentFit="cover" alt={gif.title || 'The GIF for this entry'} />}
          {gifOpen && <GifPicker onPick={(g) => { setGif(g); setGifOpen(false); }} onOff={gifOff} />}
        </>}
      </> : <>
        <Row><Label>Company</Label>{WORK.map((w) => <Pill key={w.name} selected={company === w.name} onPress={() => { setCompany(w.name); setProject(undefined); }}>{w.name}</Pill>)}<T size="xs" tone="soft">{job.industry}</T></Row>
        <Row><Label>Project</Label>{job.projects.map((p) => <Pill key={p} selected={project === p} onPress={() => setProject(project === p ? undefined : p)}>{p}</Pill>)}</Row>
      </>}
      <Toggle on={sensitive} onChange={setSensitive}>🔒 Private entry: kept in your log, never read by us or put on a resume</Toggle>
      {warn && <Warn>This looks like it may hold something sensitive (a secret, a customer or a number). Take it out, or mark the entry private.</Warn>}
      {error && <Warn>{error}</Warn>}
    </Card>
  );
}

/** A small microphone, drawn from two shapes so no icon file is needed. */
function MicIcon({ color }: { color: string }) {
  return <View style={styles.micIcon} aria-hidden><View style={[styles.micHead, { backgroundColor: color }]} /><View style={[styles.micStand, { borderColor: color }]} /></View>;
}

/** Change or remove one entry, where it stands. */
function EntryActions({ entry }: { entry: Entry }) {
  const live = useLive();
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
  if (mode === 'busy') return <T size="xs" tone="soft">{live ? 'Saving.' : 'One moment.'}</T>;
  if (mode === 'edit') return (
    <View style={styles.editing}>
      <Field label="Change this entry. #tags work here too." value={text} onChangeText={setText} tall maxLength={2000} />
      <Toggle on={sensitive} onChange={setSensitive}>🔒 Private entry</Toggle>
      <Row><Button onPress={save}>Save</Button><Button quiet onPress={() => setMode('idle')}>Cancel</Button>{entry.gif && <Button quiet onPress={async () => { setMode('busy'); await update(entry.id, { gif: '' }); setMode('idle'); }}>Remove the GIF</Button>}</Row>
    </View>
  );
  if (mode === 'remove') return <Row><T size="sm">Remove this entry for good?</T><Button danger onPress={drop}>Remove</Button><Button quiet onPress={() => setMode('idle')}>Keep</Button></Row>;
  return <Row><Pill onPress={open}>Edit</Pill><Pill onPress={() => setMode('remove')}>Remove</Pill></Row>;
}

/** Where an entry belongs: company and project on sample data; in a person's own log the saved
 *  project it points at (none if that project was removed), or the project typed as free text. */
function usePlace(entry: Entry) {
  const live = useLive();
  const { projects, companies } = useWork();
  if (!live) return entry.project ? `${companyOf(entry.project)} · ${entry.project}` : undefined;
  const saved = entry.projectId ? projects.find((p) => p.id === entry.projectId) : undefined;
  // A project that has since been removed: the entry simply has no project.
  if (!saved) return entry.projectId ? undefined : entry.project || undefined;
  const company = companies.find((c) => c.id === saved.companyId);
  return company ? `${company.name} · ${saved.name}` : saved.name;
}

export function EntryRow({ entry, compact }: { entry: Entry; compact?: boolean }) {
  const theme = useTheme();
  const place = usePlace(entry);
  return (
    <View style={styles.entry}>
      <View style={styles.rail}><View style={[styles.node, { backgroundColor: KIND[entry.kind].color }]} /><View style={[styles.line, { backgroundColor: theme.line }]} /></View>
      <View style={styles.entryBody}>
        <Row><Label>{entry.time} · {KIND[entry.kind].label}</Label>{entry.sensitive && <Pill>🔒 Private</Pill>}</Row>
        <T numberOfLines={compact ? 2 : undefined}>{entry.text}</T>
        {!compact && (
          <Row>
            {entry.tags.map((t) => <Pill key={t}>#{t}</Pill>)}
            {place && <T size="xs" tone="soft">▸ {place}</T>}
            {entry.link && <T size="xs" tone="soft">↗ {entry.link}</T>}
          </Row>
        )}
        {!compact && !!entry.skills?.length && <Row>{entry.skills.map((k) => <Pill key={k} dot={Brand.teal}>{k}</Pill>)}</Row>}
        {!compact && entry.gif && <Image source={{ uri: entry.gif }} style={styles.gifShown} contentFit="cover" alt="The GIF on this entry" />}
        {!compact && <EntryActions entry={entry} />}
      </View>
    </View>
  );
}

/** One entry as a card, for the card view. */
export function EntryCard({ entry }: { entry: Entry }) {
  const place = usePlace(entry);
  return (
    <Card style={styles.entryCard}>
      <View style={[styles.stripe, { backgroundColor: KIND[entry.kind].color }]} />
      <Label>{dayLabel(entry.daysAgo)} · {KIND[entry.kind].label}</Label>
      <T>{entry.text}</T>
      <View style={styles.grow} />
      {entry.gif && <Image source={{ uri: entry.gif }} style={styles.gifShown} contentFit="cover" alt="The GIF on this entry" />}
      {(place || entry.sensitive) && <T size="xs" tone="soft">{place ? `▸ ${place}` : ''}{entry.sensitive ? `${place ? '  ·  ' : ''}🔒 private` : ''}</T>}
      <Row>{entry.tags.map((t) => <Pill key={t}>#{t}</Pill>)}</Row>
    </Card>
  );
}

export function Heat() {
  const theme = useTheme();
  const live = useLive();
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
  pressed: { opacity: 0.7 },
  gifPanel: { borderWidth: 1, borderRadius: 14, padding: Spacing.two + 4, gap: Spacing.two },
  gifGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  gifCell: { width: 92, height: 92, borderRadius: 10, overflow: 'hidden' },
  gifFill: { width: '100%', height: '100%' },
  gifChosen: { width: 120, height: 120, borderRadius: 12 },
  gifShown: { width: 200, maxWidth: '100%', aspectRatio: 4 / 3, borderRadius: 12 },
  white: { color: '#fff' },
  mic: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two + 6 },
  micIcon: { width: 12, height: 17, alignItems: 'center' },
  micHead: { width: 7, height: 11, borderRadius: 4 },
  micStand: { position: 'absolute', top: 5, width: 12, height: 9, borderWidth: 1.5, borderTopWidth: 0, borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
  stop: { width: 10, height: 10, borderRadius: 2, backgroundColor: '#fff' },
  live: { width: 8, height: 8, borderRadius: 4, backgroundColor: DANGER },
  heatWrap: { gap: Spacing.two },
  heat: { flexDirection: 'row', gap: 4 },
  week: { flex: 1, gap: 4, maxWidth: 22 },
  cell: { aspectRatio: 1, borderRadius: 4 },
  key: { width: 11, height: 11, borderRadius: 3 },
});
