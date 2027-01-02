// The pieces of the work log that more than one screen shows: the box you write in, and the twelve-week
// picture of how often you wrote. One entry, and changing it where it stands, is in log/entry.tsx.
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { blankIn, joined } from '@/data/finish';
import type { Gif } from '@/data/live';
import { useWorkData } from '@/data/next';
import { KIND, heat, looksSensitive, type Kind } from '@/data/sample';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';
import { useDictation } from '@/lib/speech';

import { data } from './editable';
import { Flexa } from './flexa';
import { Icon } from './icon';
import { Endings } from './log/endings';
import { GifPicker, gifsOn } from './log/gif-picker';
import { Noticed, useNoticed } from './log/noticed';
import { SmartBox, markIn } from './log/smart-box';
import { parse } from './log/words';
import { CompanyMark, ProjectMark, companyOptions, projectOptions } from './marks';
import { Picker } from './picker';
import { useSkillOptions } from './projects/fields';
import { SkillIcon } from './skill-icon';
import { Button, Card, DANGER, Pill, Row, T, Warn } from './ui';
import { useImprove } from './writer/improve';

export { EntryCard, EntryRow } from './log/entry';

// `live` below is always `useLive()`: the person's own log, saved; no sample companies or projects on screen.
const VOICE_SEEN = 'fmw-voice-seen';

/** Personal or not: one lock you press. No sentence beside it; the tip says what it means. */
export function LockToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const theme = useTheme();
  const tip = on ? 'Personal: stays in your log, left out of resumes and answers. Press to share it with them again.' : 'Make this entry personal: it stays in your log and is left out of resumes and answers.';
  return (
    <Pressable onPress={() => onChange(!on)} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="Personal" accessibilityHint={tip} {...({ title: tip } as object)}
      style={({ pressed }) => [styles.chip, { borderColor: on ? theme.text : theme.line, backgroundColor: on ? theme.text : theme.backgroundElement }, pressed && styles.pressed]}>
      <Icon name={on ? 'lock' : 'unlock'} size={13} color={on ? theme.background : theme.textSecondary} />
      <T size="xs" bold={on} style={on && { color: theme.background }}>Personal</T>
    </Pressable>
  );
}

export function Composer({ focusOn, day }: { focusOn?: number; /** Write it under this day (2027-01-01) and not today. */ day?: string }) {
  const theme = useTheme();
  const live = useLive();
  const { add, change, entries, error } = useStore();
  const work = useWorkData(), mine = useWork();
  const [skillsOn, setSkillsOn] = useState<string[]>([]);
  const [gif, setGif] = useState<Gif | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const [noGifs, setNoGifs] = useState(!gifsOn());
  const gifOff = useCallback(() => { setNoGifs(true); setGifOpen(false); }, []);
  const [text, setText] = useState('');
  // Speak to write: what was heard is put after what was already in the box when recording began.
  const before = useRef('');
  const [voiceNote, setVoiceNote] = useState(false);
  const voice = useDictation((said) => { setText([before.current, said].filter(Boolean).join(' ')); });
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const stopVoice = () => { voice.stop(); input.current?.focus(); };
  const mic = () => {
    if (voice.recording) return stopVoice();
    before.current = text.trim();
    voice.start();
    track('voice_used');
    // The first time, say plainly where the speech may go.
    try { if (!localStorage.getItem(VOICE_SEEN)) { setVoiceNote(true); localStorage.setItem(VOICE_SEEN, '1'); } } catch { setVoiceNote(true); }
  };
  const [kind, setKind] = useState<Kind>('worked');
  const [sensitive, setSensitive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [first, setFirst] = useState(false);   // the very first entry was just saved: Flexa dances
  const warn = looksSensitive(text) && !sensitive;
  useEffect(() => { if (focusOn) input.current?.focus(); }, [focusOn]);
  const { clean, tags } = parse(text);

  // Where it belongs: the person's own companies and projects, or the made-up person's for a guest.
  // Not chosen yet: where they work now, the newest company without an end. '' is "none", chosen on purpose.
  const [chosen, setCompanyId] = useState<string | undefined>();
  const now = work.companies.filter((c) => c.start && !c.end).sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))[0];
  const companyId = (chosen ?? now?.id) || undefined;
  const [projectId, setProjectId] = useState<string | undefined>();
  const company = work.companies.find((c) => c.id === companyId);
  const project = work.projects.find((p) => p.id === projectId);
  const pickCompany = (id: string) => { setCompanyId(companyId === id ? '' : id); setProjectId(undefined); track('company_picked', { is_new: false }); };
  const pickProject = (id: string) => {
    const next = projectId === id ? undefined : id;
    setProjectId(next);
    if (next) setCompanyId(work.projects.find((p) => p.id === next)?.companyId || '');   // a project says which company it is under
    track('project_picked', { is_new: false });
  };
  const addCompany = async (name: string) => {
    const out = await work.saveCompany({ name: name.slice(0, 80) });
    if (typeof out === 'string') return out;
    setCompanyId(out.id); setProjectId(undefined); track('company_picked', { is_new: true });
    return null;
  };
  const addProject = async (name: string) => {
    const out = await work.saveProject({ name: name.slice(0, 80), companyId });
    if (typeof out === 'string') return out;
    setProjectId(out.id); track('project_picked', { is_new: true });
    return null;
  };
  const allSkills = useSkillOptions(skillsOn);
  const pickSkill = (name: string) => setSkillsOn((all) => (all.includes(name) ? all.filter((x) => x !== name) : all.length < 10 ? [...all, name] : all));
  const iconOf = (name: string) => allSkills.find((o) => o.id === name)?.icon;

  const noticed = useNoticed(clean, allSkills.map((o) => o.id), skillsOn);
  const addSkills = (names: string[]) => { setSkillsOn((all) => [...all, ...names.filter((n) => !all.includes(n))].slice(0, 10)); track('skills_noticed', { added: names.length }); };
  // Skills named in an entry that was saved before the person answered: asked once more, about that entry.
  const [later, setLater] = useState<{ text: string; names: string[] } | null>(null);
  const waiting = later && entries.find((e) => e.text === later.text);
  const addLater = async (names: string[]) => {
    if (!waiting || !later) return;
    const rest = later.names.filter((n) => !names.includes(n));
    setLater(rest.length ? { ...later, names: rest } : null);
    if (!(await change(waiting.id, { skills: [...(waiting.skills ?? []), ...names].slice(0, 10) })) && live) mine.reload();
    track('skills_noticed', { added: names.length });
  };

  // what may be finished for them: their skills, projects and companies, as they write them
  const names = [...allSkills.map((o) => o.label), ...work.projects.map((p) => p.name), ...work.companies.map((c) => c.name)];
  const better = useImprove({ task: 'entry', text: clean, body: { companyId, projectId }, off: sensitive || warn || voice.recording, onUse: (next) => setText([next, ...tags.map((t) => `#${t}`)].join(' ')) });
  const [round, setRound] = useState(0);   // which entry of this visit it is
  const [gap, setGap] = useState(false);   // an ending was taken and its blank is still open

  const save = async () => {
    if (clean.length < 3) { input.current?.focus(); return; }
    if (saving) return;
    const open = blankIn(text);
    if (open && !gap) { setGap(true); markIn(input, open); return; }   // said once: a second press saves it as it is
    if (voice.recording) voice.stop();
    setSaving(true);
    // What was typed is cleared only once it is saved, so a refused entry is not lost.
    const saved = await add(clean, kind, tags, live ? undefined : project?.name, sensitive, { projectId, companyId: projectId ? undefined : companyId, skills: skillsOn.length ? skillsOn : undefined, gif: gif?.gif, date: day });
    setSaving(false);
    if (!saved) return;
    if (entries.length === 0) setFirst(true);
    // A skill typed here for the first time is now in the skills list too: fetch it, with its icon.
    if (live && skillsOn.some((k) => !mine.skills.some((x) => x.name.toLowerCase() === k.toLowerCase()))) mine.reload();
    setLater(noticed.names.length ? { text: clean, names: noticed.names } : null); noticed.clear();
    setText(''); setGap(false); setRound((n) => n + 1);
    setSensitive(false);
    setSkillsOn([]); setGif(null); setGifOpen(false);
  };
  return (
    <Card>
      <View style={styles.write}>
        <SmartBox box={input} text={text} setText={(next) => { setText(next); setGap(false); }} names={names} off={voice.recording} onSave={save} placeholder="What did you do today? One or two lines is enough. Add #tags if you like." />
        {better.button}
      </View>
      {better.after}
      {!voice.recording && <Endings key={round} text={text} kind={kind} off={sensitive || warn} place={{ companyId, projectId }} onUse={(ending) => { const next = joined(text, ending); setText(next.text); if (next.blank) markIn(input, next.blank); }} />}
      {gap && <T size="sm" tone="soft" accessibilityLiveRegion="polite">Fill in what stands in brackets, or take it out. Then save.</T>}
      {voiceNote && <T size="xs" tone="soft">Your browser turns the speech into text, not us. In some browsers that happens on the browser maker&apos;s servers.</T>}
      {voice.problem && <Warn>{voice.problem}</Warn>}
      <Row accessibilityRole="radiogroup" accessibilityLabel="Kind of entry">
        {(Object.keys(KIND) as Kind[]).map((k) => <Pill key={k} dot={KIND[k].color} selected={kind === k} onPress={() => setKind(k)}>{KIND[k].label}</Pill>)}
        {tags.map((t) => <Pill key={t} icon="hash">{t}</Pill>)}
      </Row>
      {skillsOn.length > 0 && <Row accessibilityLabel="Skills this entry shows">{skillsOn.map((k) => <Pill key={k} lead={<SkillIcon name={k} icon={iconOf(k)} size={13} />} onRemove={() => pickSkill(k)}>{k}</Pill>)}</Row>}
      <Noticed names={noticed.names} says="Add the skills this shows?" iconOf={iconOf} onAdd={addSkills} onNo={() => noticed.refuse(noticed.names)} />
      {!clean && waiting && later && <Noticed names={later.names} says="Saved. Should these skills go on it?" iconOf={iconOf} onAdd={addLater} onNo={() => setLater(null)} />}
      <View style={[styles.bar, { borderColor: theme.line }]}>
        <Row gap={6} style={styles.barLeft}>
          <Picker icon="briefcase" hint="Company" label={company?.name ?? 'Company'} lead={company && <CompanyMark name={company.name} icon={company.icon} size={16} />} value={companyId ? [companyId] : []} options={companyOptions(work.companies)} onPick={pickCompany} onAdd={addCompany} empty="No companies yet. Type a name to add the first." />
          <Picker icon="folder" hint="Project" label={project?.name ?? 'Project'} lead={project && <ProjectMark project={project} size={16} />} value={projectId ? [projectId] : []} options={projectOptions(work.projects.filter((p) => !companyId || p.companyId === companyId), work.companies)} onPick={pickProject} onAdd={addProject} empty={company ? `No projects at ${company.name} yet. Type a name to add one.` : 'No projects yet. Type a name to add the first.'} />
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
          {voice.recording && (
            // the same button, now the sign that the microphone is on: a beating dot, moving bars, press to stop
            <Pressable onPress={stopVoice} accessibilityRole="button" accessibilityLabel="Listening. Press to stop." {...({ title: 'Listening. Press to stop.' } as object)}
              style={({ pressed }) => [styles.mic, { borderColor: Brand.orange, backgroundColor: theme.accentBg }, pressed && styles.pressed]}>
              <View style={styles.pulseWrap} aria-hidden><View style={styles.pulse} {...data({ pulse: '1' })} /><View style={styles.pulseDot} /></View>
              <View style={styles.bars} aria-hidden>{[1, 2, 3, 4, 5].map((n) => <View key={n} style={[styles.barLine, { height: [8, 14, 10, 16, 8][n - 1] }]} {...data({ bar: `${n}` })} />)}</View>
              <T size="sm" bold style={{ color: theme.accentText }} accessibilityLiveRegion="polite">Listening</T>
              <View style={[styles.stop, { backgroundColor: DANGER }]} aria-hidden />
            </Pressable>
          )}
          <Button onPress={save} disabled={saving} icon="check">{saving && live ? 'Saving.' : day ? 'Save to this day' : 'Save entry'}</Button>
        </Row>
      </View>
      {gif && !gifOpen && <Row><Image source={{ uri: gif.small }} style={styles.gifChosen} contentFit="cover" alt={gif.title || 'The GIF for this entry'} /><Pill icon="x" onPress={() => setGif(null)}>Remove the GIF</Pill></Row>}
      {gifOpen && <GifPicker onPick={(g) => { setGif(g); setGifOpen(false); }} onOff={gifOff} />}
      {first && <Row gap={Spacing.three} style={styles.first} accessibilityLiveRegion="polite"><Flexa mood="dance" size={56} /><View style={styles.optionText}><T bold>Your first entry. Got it.</T><T size="sm" tone="soft">Future you says thanks. One line a day is all it takes.</T></View></Row>}
      {warn && <Warn>This looks like it may hold something sensitive (a secret, a customer or a number). Take it out, or mark the entry personal.</Warn>}
      {error && <Warn>{error}</Warn>}
    </Card>
  );
}

export function Heat() {
  const theme = useTheme();
  const live = useLive();
  const { entries } = useStore();
  const days = heat(entries, live);
  const shade = (n: number) => theme.heat[Math.min(n, 3)];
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
  write: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  pressed: { opacity: 0.7 },
  gifChosen: { width: 120, height: 120, borderRadius: 12 },
  mic: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 9, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two + 6 },
  stop: { width: 10, height: 10, borderRadius: 2, backgroundColor: '#fff' },
  first: { flexWrap: 'nowrap', paddingVertical: Spacing.two },
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, borderTopWidth: 1, paddingTop: Spacing.two + 4, marginTop: 2 },
  barLeft: { flexShrink: 1 },
  barRight: { marginLeft: 'auto', flexWrap: 'nowrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 7, paddingVertical: 6, paddingHorizontal: 11, maxWidth: 220 },
  optionText: { flex: 1, minWidth: 0 },
  pulseWrap: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: Brand.orange },
  pulseDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Brand.orange },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 20 },
  barLine: { width: 3, borderRadius: 2, backgroundColor: Brand.orange },
  heatWrap: { gap: Spacing.two },
  heat: { flexDirection: 'row', gap: 4 },
  week: { flex: 1, gap: 4, maxWidth: 22 },
  cell: { aspectRatio: 1, borderRadius: 4 },
  key: { width: 11, height: 11, borderRadius: 3 },
});
