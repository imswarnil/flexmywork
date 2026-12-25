// The pieces of the work log that more than one screen shows: the box you write in, one entry,
// and the twelve-week picture of how often you wrote.
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { KIND, PROFILE, WORK, companyOf, dayLabel, heat, looksSensitive, type Entry, type Kind } from '@/data/sample';
import { live as api, type Gif } from '@/data/live';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { ApiError, messageOf } from '@/lib/api';
import { useLive } from '@/lib/session';
import { useDictation } from '@/lib/speech';

import { data } from './editable';
import { Flexa } from './flexa';
import { Icon, type IconName } from './icon';
import { Chevron, Drop } from './popover';
import { SkillIcon } from './skill-icon';
import { Button, Card, DANGER, Field, Label, Pill, Row, T, Warn } from './ui';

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

type Option = { id: string; label: string; note?: string; icon?: string };

/** A button that opens a list to pick from, with a box to search it and, when `onAdd` is given, a row
 *  that makes a new one from what was typed. `many` keeps it open so several can be ticked. */
function Picker({ icon, label, hint, value, options, onPick, onAdd, empty, many, skills, width = 300 }: {
  icon: IconName; label: string; hint: string; value: string[]; options: Option[]; onPick: (id: string) => void;
  onAdd?: (name: string) => Promise<string | null> | void; empty: string; many?: boolean; skills?: boolean; width?: number;
}) {
  const theme = useTheme();
  const on = value.length > 0;
  return (
    <Drop bare scroll={false} width={width} hint={hint}
      label={(open) => (
        <View style={[styles.chip, { borderColor: open || on ? theme.text : theme.line, backgroundColor: theme.backgroundElement }]}>
          <Icon name={icon} size={13} tone={on ? 'text' : 'soft'} />
          <T size="xs" bold={on} numberOfLines={1} style={styles.chipText}>{label}</T>
          <Chevron open={open} size={13} />
        </View>
      )}
      menu={(close) => <PickerList options={options} value={value} empty={empty} many={many} skills={skills} onAdd={onAdd} onPick={(id) => { onPick(id); if (!many) close(); }} close={close} />} />
  );
}

function PickerList({ options, value, onPick, onAdd, empty, many, skills, close }: { options: Option[]; value: string[]; onPick: (id: string) => void; onAdd?: (name: string) => Promise<string | null> | void; empty: string; many?: boolean; skills?: boolean; close: () => void }) {
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const words = q.trim().toLowerCase();
  const shown = options.filter((o) => !words || `${o.label} ${o.note ?? ''}`.toLowerCase().includes(words));
  const exact = options.some((o) => o.label.toLowerCase() === words);
  const add = async () => {
    if (!onAdd || !words || busy) return;
    setBusy(true); setProblem(null);
    const said = await onAdd(q.trim());
    setBusy(false);
    if (said) { setProblem(said); return; }
    setQ('');
    if (!many) close();
  };
  return (
    <View style={styles.picker}>
      <View style={[styles.pickerSearch, { borderColor: theme.line }]}>
        <Icon name="search" size={14} tone="soft" />
        <TextInput value={q} onChangeText={setQ} autoFocus placeholder={onAdd ? 'Search, or type a new one' : 'Search'} placeholderTextColor={theme.textSecondary} accessibilityLabel="Search this list" maxLength={80}
          onSubmitEditing={() => { if (shown.length === 1) onPick(shown[0].id); else if (!exact) add(); }} style={[styles.pickerInput, { color: theme.text }]} />
      </View>
      <ScrollView style={styles.pickerList} contentContainerStyle={styles.pickerInner} keyboardShouldPersistTaps="handled">
        {shown.map((o) => {
          const picked = value.includes(o.id);
          return (
            <Pressable key={o.id} onPress={() => onPick(o.id)} accessibilityRole="menuitem" accessibilityState={{ selected: picked }}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.option, (hovered || pressed || picked) && { backgroundColor: theme.backgroundSelected }]}>
              {skills && <SkillIcon name={o.label} icon={o.icon} size={16} />}
              <View style={styles.optionText}><T size="sm" bold={picked} numberOfLines={1}>{o.label}</T>{!!o.note && <T size="xs" tone="soft" numberOfLines={1}>{o.note}</T>}</View>
              {picked && <Icon name="check" size={15} color={Brand.teal} />}
            </Pressable>
          );
        })}
        {shown.length === 0 && !words && <T size="xs" tone="soft" style={styles.pickerNote}>{empty}</T>}
        {shown.length === 0 && !!words && !onAdd && <T size="xs" tone="soft" style={styles.pickerNote}>Nothing matches that.</T>}
        {onAdd && !!words && !exact && (
          <Pressable onPress={add} disabled={busy} accessibilityRole="menuitem" style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.option, (hovered || pressed) && { backgroundColor: theme.backgroundSelected }]}>
            <Icon name="plus" size={15} color={Brand.orange} />
            <T size="sm" bold style={styles.optionText} numberOfLines={1}>{busy ? 'Adding.' : `Add "${q.trim()}"`}</T>
          </Pressable>
        )}
        {problem && <Warn>{problem}</Warn>}
      </ScrollView>
      {many && <View style={[styles.pickerFoot, { borderColor: theme.line }]}><T size="xs" tone="soft" style={styles.optionText}>{value.length} picked</T><Button quiet onPress={close}>Done</Button></View>}
    </View>
  );
}

/** Private or not: one lock you press. No sentence beside it; the tip says what it means. */
export function LockToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const theme = useTheme();
  const tip = on ? 'Private: stays in your log, left out of resumes and answers. Press to share it with them again.' : 'Make this entry private: it stays in your log and is left out of resumes and answers.';
  return (
    <Pressable onPress={() => onChange(!on)} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="Private" accessibilityHint={tip} {...({ title: tip } as object)}
      style={({ pressed }) => [styles.chip, { borderColor: on ? theme.text : theme.line, backgroundColor: on ? theme.text : theme.backgroundElement }, pressed && styles.pressed]}>
      <Icon name={on ? 'lock' : 'unlock'} size={13} color={on ? theme.background : theme.textSecondary} />
      <T size="xs" bold={on} style={on && { color: theme.background }}>Private</T>
    </Pressable>
  );
}

/** Shown while the microphone is on: a beating dot, moving bars, the last words heard, and Stop. */
function Listening({ heard, onStop }: { heard: string; onStop: () => void }) {
  const theme = useTheme();
  const last = heard.split(' ').slice(-14).join(' ');
  return (
    <View style={[styles.listening, { backgroundColor: theme.accentBg, borderColor: Brand.orange }]} accessibilityRole="alert" accessibilityLabel="Listening. Speak now.">
      <View style={styles.pulseWrap} aria-hidden><View style={styles.pulse} {...data({ pulse: '1' })} /><View style={styles.pulseDot} /></View>
      <View style={styles.bars} aria-hidden>{[1, 2, 3, 4, 5].map((n) => <View key={n} style={[styles.barLine, { height: [10, 16, 12, 18, 9][n - 1] }]} {...data({ bar: `${n}` })} />)}</View>
      <View style={styles.listenText}>
        <T size="sm" bold style={{ color: theme.accentText }}>Listening</T>
        <T size="xs" numberOfLines={2} accessibilityLiveRegion="polite" style={{ color: theme.accentText }}>{last ? `"${last}"` : 'Speak now. Your words appear in the box as you say them.'}</T>
      </View>
      <Pressable onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop listening" style={({ pressed }) => [styles.stopButton, pressed && styles.pressed]}>
        <View style={styles.stop} /><T size="sm" bold style={styles.white}>Stop</T>
      </Pressable>
    </View>
  );
}

export function Composer({ focusOn, day }: { focusOn?: number; /** Write it under this day (2027-01-01) and not today. */ day?: string }) {
  const theme = useTheme();
  const live = useLive();
  const { add, entries, error } = useStore();
  const work = useWork();
  const [skillsOn, setSkillsOn] = useState<string[]>([]);
  const [gif, setGif] = useState<Gif | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [noGifs, setNoGifs] = useState(gifsOff);
  const gifOff = useCallback(() => { setNoGifs(true); setGifOpen(false); }, []);
  const [text, setText] = useState('');
  // Speak to write: what was heard is put after what was already in the box when recording began.
  const before = useRef('');
  const [heard, setHeard] = useState('');
  const [voiceNote, setVoiceNote] = useState(false);
  const voice = useDictation((said) => { setHeard(said); setText([before.current, said].filter(Boolean).join(' ')); });
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const stopVoice = () => { voice.stop(); input.current?.focus(); };
  const mic = () => {
    if (voice.recording) return stopVoice();
    before.current = text.trim();
    setHeard('');
    voice.start();
    track('voice_used');
    // The first time, say plainly where the speech may go.
    try { if (!localStorage.getItem(VOICE_SEEN)) { setVoiceNote(true); localStorage.setItem(VOICE_SEEN, '1'); } } catch { setVoiceNote(true); }
  };
  const [kind, setKind] = useState<Kind>('shipped');
  const [sensitive, setSensitive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [first, setFirst] = useState(false);   // the very first entry was just saved: Flexa dances
  const warn = looksSensitive(text) && !sensitive;
  useEffect(() => { if (focusOn) input.current?.focus(); }, [focusOn]);
  const { clean, tags } = parse(text);

  // Where it belongs. A signed-in person picks from their saved companies and projects; on sample data
  // the lists are the made-up person's, and anything added lives until the page is reloaded.
  const [made, setMade] = useState<{ companies: string[]; projects: Record<string, string[]> }>({ companies: [], projects: {} });
  const [companyId, setCompanyId] = useState<string | undefined>(live ? undefined : WORK[0].name);
  const [projectId, setProjectId] = useState<string | undefined>();
  const [typedProject, setTypedProject] = useState<string | undefined>();   // live, before any project is saved
  const companies: Option[] = live
    ? work.companies.map((c) => ({ id: c.id, label: c.name, note: [c.role, c.confidential ? 'confidential' : ''].filter(Boolean).join(' · ') }))
    : [...WORK.map((w) => ({ id: w.name, label: w.name, note: w.role || w.industry })), ...made.companies.map((c) => ({ id: c, label: c, note: 'added just now' }))];
  const sampleProjects = (c: string) => [...(WORK.find((w) => w.name === c)?.projects ?? []), ...(made.projects[c] ?? [])];
  const projects: Option[] = live
    ? work.projects.filter((p) => !companyId || p.companyId === companyId).map((p) => ({ id: p.id, label: p.name, note: work.companies.find((c) => c.id === p.companyId)?.name ?? 'Side project' }))
    : (companyId ? [companyId] : companies.map((c) => c.id)).flatMap((c) => sampleProjects(c).map((p) => ({ id: p, label: p, note: c })));
  const company = companies.find((c) => c.id === companyId);
  const project = live ? work.projects.find((p) => p.id === projectId) : undefined;
  const projectName = live ? project?.name ?? typedProject : projectId;
  const pickCompany = (id: string) => { const next = companyId === id ? undefined : id; setCompanyId(next); setProjectId(undefined); track('company_picked', { is_new: false }); };
  const pickProject = (id: string) => {
    const next = projectId === id ? undefined : id;
    setProjectId(next); setTypedProject(undefined);
    // A project says which company it is under.
    if (next) setCompanyId(live ? work.projects.find((p) => p.id === next)?.companyId ?? companyId : companyOf(next) === 'Personal' && !WORK.some((w) => w.projects.includes(next)) ? companyId : companyOf(next));
    track('project_picked', { is_new: false });
  };
  const addCompany = async (name: string) => {
    if (!live) { setMade((m) => ({ ...m, companies: [...m.companies, name] })); setCompanyId(name); setProjectId(undefined); track('company_picked', { is_new: true }); return null; }
    const out = await work.addCompany(name.slice(0, 80));
    if (typeof out === 'string') return out;
    setCompanyId(out.id); setProjectId(undefined); track('company_picked', { is_new: true });
    return null;
  };
  const addProject = async (name: string) => {
    if (!live) { const c = companyId ?? 'Personal'; setMade((m) => ({ ...m, projects: { ...m.projects, [c]: [...(m.projects[c] ?? []), name] } })); setCompanyId(c); setProjectId(name); track('project_picked', { is_new: true }); return null; }
    const out = await work.addProject(name.slice(0, 80), companyId);
    if (typeof out === 'string') return out;
    setProjectId(out.id); setTypedProject(undefined); track('project_picked', { is_new: true });
    return null;
  };
  const skillOptions: Option[] = live ? work.skills.map((k) => ({ id: k.name, label: k.name, icon: k.icon, note: k.level })) : PROFILE.skills.map((k) => ({ id: k, label: k }));
  const allSkills = [...skillOptions, ...skillsOn.filter((k) => !skillOptions.some((o) => o.id === k)).map((k) => ({ id: k, label: k, note: 'new' }))];
  const pickSkill = (name: string) => setSkillsOn((all) => (all.includes(name) ? all.filter((x) => x !== name) : all.length < 10 ? [...all, name] : all));
  const iconOf = (name: string) => skillOptions.find((o) => o.id === name)?.icon;

  const save = async () => {
    if (clean.length < 3) { input.current?.focus(); return; }
    if (saving) return;
    if (voice.recording) voice.stop();
    setSaving(true);
    // What was typed is cleared only once it is saved, so a refused entry is not lost.
    const saved = live
      ? await add(clean, kind, tags, projectId ? undefined : typedProject?.trim() || undefined, sensitive, { projectId, skills: skillsOn.length ? skillsOn : undefined, gif: gif?.gif, date: day })
      : await add(clean, kind, tags, projectId ?? sampleProjects(companyId ?? WORK[0].name)[0], sensitive, { skills: skillsOn.length ? skillsOn : undefined, date: day });
    setSaving(false);
    if (!saved) return;
    if (entries.length === 0) setFirst(true);
    // A skill typed here for the first time is now in the skills list too: fetch it, with its icon.
    if (live && skillsOn.some((k) => !work.skills.some((x) => x.name.toLowerCase() === k.toLowerCase()))) work.reload();
    setText(''); setHeard('');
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
      {voice.recording && <Listening heard={heard} onStop={stopVoice} />}
      {voiceNote && <T size="xs" tone="soft">Your browser turns the speech into text, not us. In some browsers that happens on the browser maker&apos;s servers.</T>}
      {voice.problem && <Warn>{voice.problem}</Warn>}
      <Row accessibilityRole="radiogroup" accessibilityLabel="Kind of entry">
        {(Object.keys(KIND) as Kind[]).map((k) => <Pill key={k} dot={KIND[k].color} selected={kind === k} onPress={() => setKind(k)}>{KIND[k].label}</Pill>)}
        {tags.map((t) => <Pill key={t} icon="hash">{t}</Pill>)}
      </Row>
      {skillsOn.length > 0 && <Row accessibilityLabel="Skills this entry shows">{skillsOn.map((k) => <Pill key={k} lead={<SkillIcon name={k} icon={iconOf(k)} size={13} />} onRemove={() => pickSkill(k)}>{k}</Pill>)}</Row>}
      <View style={[styles.bar, { borderColor: theme.line }]}>
        <Row gap={6} style={styles.barLeft}>
          <Picker icon="briefcase" hint="Company" label={company?.label ?? 'Company'} value={companyId ? [companyId] : []} options={companies} onPick={pickCompany} onAdd={addCompany} empty="No companies yet. Type a name to add the first." />
          <Picker icon="folder" hint="Project" label={projectName || 'Project'} value={projectId ? [projectId] : []} options={projects} onPick={pickProject} onAdd={addProject} empty={company ? `No projects at ${company.label} yet. Type a name to add one.` : 'No projects yet. Type a name to add the first.'} />
          <Picker icon="award" hint="Skills this entry shows" label={skillsOn.length ? `${skillsOn.length} ${skillsOn.length === 1 ? 'skill' : 'skills'}` : 'Skills'} value={skillsOn} options={allSkills} onPick={pickSkill} onAdd={(name) => { pickSkill(name.slice(0, 40)); }} many skills empty="No skills yet. Type one to add it." />
          {live && !noGifs && <Pressable onPress={() => setGifOpen(!gifOpen)} accessibilityRole="button" accessibilityState={{ expanded: gifOpen }} accessibilityLabel={gif ? 'Change the GIF' : 'Add a GIF'} style={[styles.chip, { borderColor: gifOpen || gif ? theme.text : theme.line, backgroundColor: theme.backgroundElement }]}><Icon name="image" size={13} tone={gif ? 'text' : 'soft'} /><T size="xs" bold={!!gif}>GIF</T></Pressable>}
          <LockToggle on={sensitive} onChange={setSensitive} />
        </Row>
        <Row gap={Spacing.two} style={styles.barRight}>
          {voice.supported && !voice.recording && (
            <Pressable onPress={mic} accessibilityRole="button" accessibilityLabel="Speak your entry" {...({ title: 'Speak your entry' } as object)}
              style={({ pressed }) => [styles.mic, { borderColor: theme.line, backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
              <Icon name="mic" size={15} /><T size="sm" bold>Speak</T>
            </Pressable>
          )}
          <Button onPress={save} disabled={saving} icon="check">{saving && live ? 'Saving.' : day ? 'Save to this day' : 'Save entry'}</Button>
        </Row>
      </View>
      {gif && !gifOpen && <Row><Image source={{ uri: gif.small }} style={styles.gifChosen} contentFit="cover" alt={gif.title || 'The GIF for this entry'} /><Pill icon="x" onPress={() => setGif(null)}>Remove the GIF</Pill></Row>}
      {gifOpen && <GifPicker onPick={(g) => { setGif(g); setGifOpen(false); }} onOff={gifOff} />}
      {first && <Row gap={Spacing.three} style={styles.first} accessibilityLiveRegion="polite"><Flexa mood="dance" size={56} /><View style={styles.optionText}><T bold>Your first entry. Got it.</T><T size="sm" tone="soft">Future you says thanks. One line a day is all it takes.</T></View></Row>}
      {warn && <Warn>This looks like it may hold something sensitive (a secret, a customer or a number). Take it out, or mark the entry private.</Warn>}
      {error && <Warn>{error}</Warn>}
    </Card>
  );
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
      <Row><LockToggle on={sensitive} onChange={setSensitive} /></Row>
      <Row><Button onPress={save}>Save</Button><Button quiet onPress={() => setMode('idle')}>Cancel</Button>{entry.gif && <Button quiet onPress={async () => { setMode('busy'); await update(entry.id, { gif: '' }); setMode('idle'); }}>Remove the GIF</Button>}</Row>
    </View>
  );
  if (mode === 'remove') return <Row><T size="sm">Remove this entry for good?</T><Button danger onPress={drop}>Remove</Button><Button quiet onPress={() => setMode('idle')}>Keep</Button></Row>;
  return <Row><Pill icon="edit-2" onPress={open}>Edit</Pill><Pill icon="trash-2" onPress={() => setMode('remove')}>Remove</Pill></Row>;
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

/** The small lines under an entry: tags, where it belongs, its link, and the skills it shows. */
export function EntryMeta({ entry }: { entry: Entry }) {
  const place = usePlace(entry);
  const { skills } = useWork();
  if (!entry.tags.length && !place && !entry.link && !entry.skills?.length) return null;
  return (
    <Row>
      {entry.tags.map((t) => <Pill key={t} icon="hash">{t}</Pill>)}
      {entry.skills?.map((k) => <Pill key={k} lead={<SkillIcon name={k} icon={skills.find((x) => x.name === k)?.icon} size={13} />}>{k}</Pill>)}
      {place && <Row gap={4} style={styles.nowrap}><Icon name="folder" size={12} tone="soft" /><T size="xs" tone="soft">{place}</T></Row>}
      {entry.link && <Row gap={4} style={styles.nowrap}><Icon name="link" size={12} tone="soft" /><T size="xs" tone="soft" numberOfLines={1}>{entry.link}</T></Row>}
    </Row>
  );
}

export function EntryRow({ entry, compact, last }: { entry: Entry; compact?: boolean; last?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.entry}>
      <View style={styles.rail}><View style={[styles.node, { backgroundColor: KIND[entry.kind].color }]} />{!last && <View style={[styles.line, { backgroundColor: theme.line }]} />}</View>
      <View style={[styles.entryBody, last && styles.entryLast]}>
        <Row><Label>{[entry.time, KIND[entry.kind].label].filter(Boolean).join(' · ')}</Label>{entry.sensitive && <Pill icon="lock">Private</Pill>}</Row>
        <T numberOfLines={compact ? 2 : undefined}>{entry.text}</T>
        {!compact && <EntryMeta entry={entry} />}
        {!compact && entry.gif && <Image source={{ uri: entry.gif }} style={styles.gifShown} contentFit="cover" alt="The GIF on this entry" />}
        {!compact && <EntryActions entry={entry} />}
      </View>
    </View>
  );
}

/** One entry as a card, for the card view. */
export function EntryCard({ entry }: { entry: Entry }) {
  return (
    <Card style={styles.entryCard}>
      <View style={[styles.stripe, { backgroundColor: KIND[entry.kind].color }]} />
      <Row><Label>{dayLabel(entry.daysAgo)} · {KIND[entry.kind].label}</Label>{entry.sensitive && <Pill icon="lock">Private</Pill>}</Row>
      <T>{entry.text}</T>
      <View style={styles.grow} />
      {entry.gif && <Image source={{ uri: entry.gif }} style={styles.gifShown} contentFit="cover" alt="The GIF on this entry" />}
      <EntryMeta entry={entry} />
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
  stop: { width: 10, height: 10, borderRadius: 2, backgroundColor: '#fff' },
  nowrap: { flexWrap: 'nowrap', flexShrink: 1 },
  first: { flexWrap: 'nowrap', paddingVertical: Spacing.two },
  entryLast: { paddingBottom: 0 },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, borderTopWidth: 1, paddingTop: Spacing.two + 4, marginTop: 2 },
  barLeft: { flexShrink: 1 },
  barRight: { marginLeft: 'auto', flexWrap: 'nowrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11, maxWidth: 220 },
  chipText: { flexShrink: 1 },
  picker: { flexShrink: 1, maxHeight: 380 },
  pickerSearch: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two + 4, borderBottomWidth: 1 },
  pickerInput: { flex: 1, minWidth: 0, paddingVertical: Spacing.two + 2, fontSize: 14, ...({ outlineStyle: 'none' } as object) },
  pickerList: { flexGrow: 0 },
  pickerInner: { padding: 6, gap: 2 },
  pickerNote: { padding: Spacing.two + 2 },
  pickerFoot: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderTopWidth: 1, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two + 4 },
  option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 9 },
  optionText: { flex: 1, minWidth: 0 },
  listening: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4, borderWidth: 1, borderRadius: 14, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three },
  pulseWrap: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: Brand.orange },
  pulseDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Brand.orange },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 20 },
  barLine: { width: 3, borderRadius: 2, backgroundColor: Brand.orange },
  listenText: { flex: 1, minWidth: 0, gap: 1 },
  stopButton: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: DANGER, borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two + 6 },
  heatWrap: { gap: Spacing.two },
  heat: { flexDirection: 'row', gap: 4 },
  week: { flex: 1, gap: 4, maxWidth: 22 },
  cell: { aspectRatio: 1, borderRadius: 4 },
  key: { width: 11, height: 11, borderRadius: 3 },
});
