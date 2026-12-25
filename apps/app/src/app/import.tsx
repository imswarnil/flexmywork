// Import a resume: pick a PDF or Word file, it is turned into text in the browser, you check the
// text, and only the text is saved. The API then sorts it into jobs, education and skills (by
// headings and dates, no AI), and you tick which companies and skills to add to your account.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Check, Label, Notice, Pill, Row, Screen, Split, T, Warn } from '@/components/ui';
import { Brand, Fonts, Spacing } from '@/constants/theme';
import { live, monthLabel, type Parsed, type SavedResume } from '@/data/live';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { ReadError, canReadFiles, pickFile, readFile } from '@/lib/read-file';
import { useLive } from '@/lib/session';

const MAX = 60000;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function Tick({ on, onChange, children, label }: { on: boolean; onChange: (on: boolean) => void; children: React.ReactNode; label: string }) {
  const theme = useTheme();
  return (
    <Pressable onPress={() => onChange(!on)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} style={styles.tick}>
      <View style={[styles.box, { borderColor: on ? Brand.teal : theme.line, backgroundColor: on ? Brand.teal : 'transparent' }]}>{on && <T size="xs" bold style={styles.white}>✓</T>}</View>
      <View style={styles.flex}>{children}</View>
    </Pressable>
  );
}

export default function Import() {
  const theme = useTheme();
  const isLive = useLive();
  const work = useWork();
  const [saved, setSaved] = useState<SavedResume | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [loading, setLoading] = useState(isLive);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'reading' | 'saving' | 'adding'>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  const [jobs, setJobs] = useState<number[]>([]);       // indexes into parsed.experience
  const [skills, setSkills] = useState<string[]>([]);
  const [result, setResult] = useState<string | null>(null);

  // What the person already has, so those start unticked.
  const hasCompany = (x: Parsed['experience'][number]) => work.companies.some((c) => same(c.name, x.company) && same(c.role, x.title) && c.start === x.start);
  const hasSkill = (s: string) => work.skills.some((k) => same(k.name, s));
  const show = (p: Parsed | null) => {
    setParsed(p);
    setJobs(p ? p.experience.map((x, i) => (x.company && !hasCompany(x) ? i : -1)).filter((i) => i >= 0) : []);
    setSkills(p ? p.skills.filter((s) => !hasSkill(s)) : []);
  };

  useEffect(() => {
    if (!isLive) return;
    let gone = false;
    live.resume().then((r) => { if (gone) return; setSaved(r.resume); if (r.resume?.text) { setText(r.resume.text); setName(r.resume.name); } show(r.parsed); setLoading(false); }, () => { if (!gone) setLoading(false); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive]);

  const pick = async () => {
    setProblem(null); setResult(null);
    const file = await pickFile();
    if (!file) return;
    setState('reading');
    try {
      const read = await readFile(file);
      setName(read.name); setText(read.text.slice(0, MAX)); show(null);
      if (read.text.length > MAX) setProblem('That file is very long. Only the first 60,000 characters are kept.');
      track('resume_file_read', { type: read.type, ok: true });
    } catch (e) {
      setProblem(e instanceof ReadError ? e.message : 'That file could not be read. Paste the text instead.');
      track('resume_file_read', { type: /\.pdf$/i.test(file.name) ? 'pdf' : /\.docx$/i.test(file.name) ? 'docx' : 'text', ok: false });
    }
    setState('idle');
  };
  const save = async () => {
    if (text.trim().length < 40) return setProblem('There is not enough text here yet. Pick a file, or paste your resume into the box.');
    setState('saving'); setProblem(null); setResult(null);
    try { const out = await live.saveResume((name || 'Pasted text').slice(0, 120), text.trim()); setSaved(out.resume); show(out.parsed); }
    catch (e) { setProblem(messageOf(e)); }
    setState('idle');
  };
  const add = async () => {
    if (!parsed) return;
    setState('adding'); setProblem(null);
    try {
      const companies = jobs.map((i) => parsed.experience[i]).map((x) => ({ name: x.company, role: x.title, start: x.start, end: x.current ? '' : x.end, place: x.place }));
      const out = await live.applyResume(companies.slice(0, 20), skills.slice(0, 100));
      work.merge(out.companies, out.skills);
      track('resume_imported', { companies: out.companies.length, skills: out.skills.length });
      setResult(`Added ${out.companies.length} ${out.companies.length === 1 ? 'company' : 'companies'} and ${out.skills.length} ${out.skills.length === 1 ? 'skill' : 'skills'}.${out.skipped ? ` ${out.skipped} were already there.` : ''}`);
      setJobs([]); setSkills([]);
    } catch (e) { setProblem(messageOf(e)); }
    setState('idle');
  };
  const toggle = <V,>(all: V[], one: V) => (all.includes(one) ? all.filter((x) => x !== one) : [...all, one]);
  const busy = state !== 'idle';

  return (
    <Screen title="Import a resume" lede="Start from the resume you already have. The file stays on your device: only its text is saved, after you have checked it.">
      <Split
        side={<>
          <Card>
            <Label>How it works</Label>
            <Check done>Your browser reads the PDF or Word file. The file is not uploaded.</Check>
            <Check done>You check and correct the text.</Check>
            <Check done>The text is sorted by its headings and dates. No AI is used, so check what it found.</Check>
            <Check done>You tick the companies and skills to add. Nothing is added on its own.</Check>
          </Card>
          {saved && <Card><Label>Saved resume</Label><T bold>{saved.name}</T><T size="sm" tone="soft">Saved {new Date(saved.savedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. Saving a new one replaces it.</T></Card>}
          {!isLive && <Card><Label>Guest mode</Label><T size="sm" tone="soft">You can pick a file and see the text your browser reads from it. Saving and sorting it needs an account.</T></Card>}
        </>}>
        {loading ? <Notice loading>Looking for a saved resume.</Notice> : <>
          <Card>
            <Row style={styles.between}>
              <View style={styles.flex}><Label>1 · The file</Label><T size="sm" tone="soft">{name || 'PDF, Word (.docx) or plain text, up to 10 MB.'}</T></View>
              {canReadFiles
                ? <Button onPress={pick} disabled={busy}>{state === 'reading' ? 'Reading.' : name ? 'Pick another file' : 'Pick a file'}</Button>
                : <T size="xs" tone="soft">Picking a file works in the browser for now. Paste the text below.</T>}
            </Row>
            <Label>2 · Check the text</Label>
            <TextInput multiline value={text} onChangeText={(t) => { setText(t.slice(0, MAX)); setResult(null); }} accessibilityLabel="Your resume as text" placeholder="Pick a file above, or paste your resume here."
              placeholderTextColor={theme.textSecondary} style={[styles.text, { borderColor: theme.line, backgroundColor: theme.background, color: theme.text, fontFamily: Fonts?.mono }]} />
            <Row style={styles.between}>
              <T size="xs" tone="soft">{text.length.toLocaleString('en-GB')} of 60,000 characters</T>
              <Button onPress={save} disabled={busy || !isLive}>{state === 'saving' ? 'Saving.' : parsed ? 'Save again and re-sort' : 'Save and sort it'}</Button>
            </Row>
            {!isLive && <T size="xs" tone="soft">Sign in to save it. In guest mode nothing is saved.</T>}
            {problem && <Warn>{problem}</Warn>}
          </Card>

          {parsed && (
            <Card>
              <Label>3 · What we found. Tick what to add.</Label>
              {parsed.name !== '' && <T size="lg" bold>{parsed.name}</T>}
              {parsed.summary !== '' && <T size="sm" tone="soft">{parsed.summary}</T>}

              <Row style={styles.between}><T bold>Where you have worked</T><T size="xs" tone="soft">{jobs.length} of {parsed.experience.length} ticked</T></Row>
              {parsed.experience.length === 0 && <T size="sm" tone="soft">No jobs were found. Add companies by hand under Work log, Companies.</T>}
              {parsed.experience.map((x, i) => {
                const already = hasCompany(x);
                return (
                  <Tick key={i} on={jobs.includes(i)} onChange={() => x.company && !already && setJobs(toggle(jobs, i))} label={`Add ${x.company || 'this job'}`}>
                    <T bold>{x.company || 'No company found'}{x.title ? ` · ${x.title}` : ''}</T>
                    <T size="xs" tone="soft">{[[monthLabel(x.start), x.current ? 'now' : monthLabel(x.end)].filter(Boolean).join(' to '), x.place].filter(Boolean).join(' · ')}{already ? ' · already in your companies' : !x.company ? ' · needs a company name, add it by hand' : ''}</T>
                    {x.bullets.slice(0, 3).map((b, n) => <T key={n} size="sm" tone="soft" numberOfLines={2}>• {b}</T>)}
                    {x.bullets.length > 3 && <T size="xs" tone="soft">and {x.bullets.length - 3} more lines</T>}
                  </Tick>
                );
              })}

              <Row style={styles.between}><T bold>Skills</T><Row><T size="xs" tone="soft">{skills.length} of {parsed.skills.length} ticked</T>{parsed.skills.length > 0 && <Pill onPress={() => setSkills(skills.length ? [] : parsed.skills.filter((s) => !hasSkill(s)))}>{skills.length ? 'Untick all' : 'Tick all'}</Pill>}</Row></Row>
              {parsed.skills.length === 0 && <T size="sm" tone="soft">No skills section was found.</T>}
              <Row>{parsed.skills.map((s) => hasSkill(s)
                ? <Pill key={s}>{s} · have it</Pill>
                : <Pill key={s} selected={skills.includes(s)} onPress={() => setSkills(toggle(skills, s))}>{s}</Pill>)}</Row>

              {parsed.education.length > 0 && <><T bold>Education</T>{parsed.education.map((e, i) => <View key={i}><T size="sm">{[e.degree, e.school].filter(Boolean).join(', ')}</T><T size="xs" tone="soft">{[e.start, e.end].filter(Boolean).join(' to ')}</T></View>)}</>}
              {parsed.other.map((o, i) => <View key={i} style={styles.other}><T bold>{o.heading}</T>{o.lines.slice(0, 6).map((l, n) => <T key={n} size="sm" tone="soft">{l}</T>)}</View>)}
              {(parsed.education.length > 0 || parsed.other.length > 0) && <T size="xs" tone="soft">Education and the other sections are kept with the resume text. They are not added anywhere else yet.</T>}

              {result && <View style={styles.done} accessibilityLiveRegion="polite"><T size="sm" style={styles.doneText}>{result}</T></View>}
              <Row><Button onPress={add} disabled={busy || (jobs.length === 0 && skills.length === 0)}>{state === 'adding' ? 'Adding.' : `Add ${jobs.length} ${jobs.length === 1 ? 'company' : 'companies'} and ${skills.length} ${skills.length === 1 ? 'skill' : 'skills'}`}</Button></Row>
            </Card>
          )}
        </>}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2, minWidth: 0 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  white: { color: '#fff' },
  text: { minHeight: 300, maxHeight: 520, borderWidth: 1, borderRadius: 12, padding: Spacing.three, fontSize: 13, lineHeight: 20, textAlignVertical: 'top', ...({ outlineStyle: 'none' } as object) },
  tick: { flexDirection: 'row', gap: Spacing.two + 2, alignItems: 'flex-start', paddingVertical: 4 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  other: { gap: 2 },
  done: { backgroundColor: '#d9f2ef', borderRadius: 10, padding: Spacing.two + 2 },
  doneText: { color: '#0d4f4a' },
});
