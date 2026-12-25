// Import a resume: pick a PDF or Word file, it is turned into text in the browser, you check the
// text, and only the text is saved. The API then sorts it into a profile, jobs, projects, education
// and skills (by headings and dates, no model), and you tick what to put into your account.
// Nothing is added on its own. A guest sees the made-up person's resume sorted the same way.
import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Check, Done, Label, Notice, Pill, Row, Screen, Split, T, Tick, Warn } from '@/components/ui';
import { Fonts, Spacing } from '@/constants/theme';
import { live, monthLabel, type Parsed, type SavedResume } from '@/data/live';
import { GUEST_LINE, SAMPLE_PARSED, applyResume, type Apply } from '@/data/more';
import { BASE_RESUME } from '@/data/sample';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { ReadError, canReadFiles, pickFile, readFile } from '@/lib/read-file';
import { useLive } from '@/lib/session';

const MAX = 60000;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const PROFILE_PARTS = ['name', 'headline', 'place', 'about', 'links', 'education'] as const;
type Part = (typeof PROFILE_PARTS)[number];
const PART_NAME: Record<Part, string> = { name: 'Name', headline: 'Headline', place: 'Where you are', about: 'About you', links: 'Links', education: 'Education' };

function Group({ title, note, children, action }: { title: string; note: string; children: ReactNode; action?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.group, { borderColor: theme.line }]}>
      <Row style={styles.between}><T bold>{title}</T><Row><T size="xs" tone="soft">{note}</T>{action}</Row></Row>
      {children}
    </View>
  );
}

export default function Import() {
  const theme = useTheme();
  const router = useRouter();
  const isLive = useLive();
  const work = useWork();
  const { profile, putProfile } = useStore();
  const [saved, setSaved] = useState<SavedResume | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [loading, setLoading] = useState(isLive);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'reading' | 'saving' | 'adding'>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  const [parts, setParts] = useState<Part[]>([]);
  const [jobs, setJobs] = useState<number[]>([]);       // indexes into parsed.experience
  const [projs, setProjs] = useState<number[]>([]);     // indexes into parsed.projects
  const [skills, setSkills] = useState<string[]>([]);
  const [result, setResult] = useState<string | null>(null);

  // What the resume says for each part of the profile, and what the profile holds now.
  const found = (p: Parsed): Record<Part, string> => ({
    name: p.name, headline: p.headline ?? '', place: p.place ?? '', about: p.summary, links: (p.links ?? []).join('\n'),
    education: p.education.map((e) => [e.degree, e.school, [e.start, e.end].filter(Boolean).join(' to ')].filter(Boolean).join(', ')).join('\n'),
  });
  const held: Record<Part, string> = {
    name: profile.name, headline: profile.headline, place: profile.place ?? '', about: profile.about ?? '', links: (profile.links ?? []).join('\n'),
    education: (profile.education ?? []).map((e) => [e.degree, e.school, [e.start, e.end].filter(Boolean).join(' to ')].filter(Boolean).join(', ')).join('\n'),
  };
  // What the person already has, so those start unticked.
  const hasCompany = (x: Parsed['experience'][number]) => work.companies.some((c) => same(c.name, x.company) && same(c.role, x.title) && c.start === x.start);
  const hasProject = (n: string) => work.projects.some((p) => same(p.name, n));
  const hasSkill = (s: string) => work.skills.some((k) => same(k.name, s));
  const show = (p: Parsed | null) => {
    setParsed(p);
    const f = p ? found(p) : null;
    // A part of the profile is ticked only when the profile has nothing there: nothing is replaced unless you tick it.
    setParts(f ? PROFILE_PARTS.filter((k) => f[k] && (!isLive || !held[k])) : []);
    setJobs(p ? p.experience.map((x, i) => (x.company && !hasCompany(x) ? i : -1)).filter((i) => i >= 0) : []);
    setProjs(p ? (p.projects ?? []).map((x, i) => (x.name && !hasProject(x.name) ? i : -1)).filter((i) => i >= 0) : []);
    setSkills(p ? p.skills.filter((s) => !hasSkill(s)) : []);
  };

  useEffect(() => {
    // A guest: the made-up person's resume, already sorted, so the whole page can be tried.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sample data shown after the first paint
    if (!isLive) { setName('asha-resume.pdf'); setText(BASE_RESUME); show(SAMPLE_PARSED); return; }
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
  const nothing = parts.length === 0 && jobs.length === 0 && projs.length === 0 && skills.length === 0;
  const add = async () => {
    if (!parsed || nothing) return;
    if (!isLive) { setResult(`${GUEST_LINE} Sign in and this fills your own profile.`); return; }
    setState('adding'); setProblem(null);
    try {
      const f = found(parsed);
      const body: Apply = {};
      if (parts.length) body.profile = {
        ...(parts.includes('name') ? { name: f.name.slice(0, 80) } : {}), ...(parts.includes('headline') ? { headline: f.headline.slice(0, 160) } : {}),
        ...(parts.includes('place') ? { place: f.place.slice(0, 80) } : {}), ...(parts.includes('about') ? { about: f.about.slice(0, 1000) } : {}),
        ...(parts.includes('links') ? { links: (parsed.links ?? []).slice(0, 8) } : {}),
        ...(parts.includes('education') ? { education: parsed.education.slice(0, 10).map((e) => ({ school: e.school.slice(0, 120), degree: e.degree.slice(0, 160), start: e.start, end: e.end })) } : {}),
      };
      if (jobs.length) body.companies = jobs.slice(0, 20).map((i) => parsed.experience[i]).map((x) => ({ name: x.company, role: x.title, start: x.start, end: x.current ? '' : x.end, place: x.place }));
      if (projs.length) body.projects = projs.slice(0, 20).map((i) => (parsed.projects ?? [])[i]).map((x) => ({ name: x.name, about: x.about, tech: x.tech, links: x.links }));
      if (skills.length) body.skills = skills.slice(0, 100);
      const out = await applyResume(body);
      if (out.profile) putProfile(out.profile);
      work.merge(out.companies ?? [], out.skills ?? [], out.projects ?? []);
      track('resume_imported', { companies: out.companies?.length ?? 0, skills: out.skills?.length ?? 0 });
      track('resume_applied', { profile: !!out.profile, companies: out.companies?.length ?? 0, projects: out.projects?.length ?? 0, skills: out.skills?.length ?? 0 });
      const did = [out.profile ? 'your profile' : '', out.companies?.length ? count(out.companies.length, 'company', 'companies') : '', out.projects?.length ? count(out.projects.length, 'project', 'projects') : '', out.skills?.length ? count(out.skills.length, 'skill', 'skills') : ''].filter(Boolean);
      setResult(`${did.length ? `Filled in ${did.join(', ')}.` : 'Nothing new to add.'}${out.skipped ? ` ${out.skipped} ${out.skipped === 1 ? 'was' : 'were'} already there.` : ''}`);
      setParts([]); setJobs([]); setProjs([]); setSkills([]);
    } catch (e) { setProblem(messageOf(e)); }
    setState('idle');
  };
  const toggle = <V,>(all: V[], one: V) => (all.includes(one) ? all.filter((x) => x !== one) : [...all, one]);
  const busy = state !== 'idle';
  const f = parsed ? found(parsed) : null;
  const projects = parsed?.projects ?? [];

  return (
    <Screen title="Import a resume" lede="Start from the resume you already have. The file stays on your device: only its text is saved, after you have checked it.">
      <Split
        side={<>
          <Card>
            <Label>How it works</Label>
            <Check done>Your browser reads the PDF or Word file. The file is not uploaded.</Check>
            <Check done>You check and correct the text.</Check>
            <Check done>The text is sorted by its headings and dates. Nothing is guessed, so check what it found.</Check>
            <Check done>You tick what goes into your profile, companies, projects and skills. Nothing is added on its own.</Check>
          </Card>
          {saved && <Card><Label>Saved resume</Label><T bold>{saved.name}</T><T size="sm" tone="soft">Saved {new Date(saved.savedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. Saving a new one replaces it.</T></Card>}
          {!isLive && <Card><Label>Guest mode</Label><T size="sm" tone="soft">This is a made-up person&apos;s resume, sorted the way yours would be. You can pick your own file to see the text your browser reads from it. Saving it needs an account.</T></Card>}
        </>}>
        {loading ? <Notice loading>Looking for a saved resume.</Notice> : <>
          <Card>
            <Row style={styles.between}>
              <View style={styles.flex}><Label>1 · The file</Label><T size="sm" tone="soft">{name || 'PDF, Word (.docx) or plain text, up to 10 MB.'}</T></View>
              {canReadFiles
                ? <Button icon="upload" onPress={pick} disabled={busy}>{state === 'reading' ? 'Reading.' : name ? 'Pick another file' : 'Pick a file'}</Button>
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

          {parsed && f && (
            <Card>
              <Label>3 · What we found. Tick what to fill in.</Label>
              <T size="sm" tone="soft">Sorted by headings and dates, so some of it may be wrong. Untick anything that is, and fix the rest on its own page afterwards.</T>

              <Group title="Your profile" note={`${parts.length} of ${PROFILE_PARTS.filter((k) => f[k]).length} ticked`}>
                {PROFILE_PARTS.every((k) => !f[k]) && <T size="sm" tone="soft">Nothing for the profile was found above the first heading.</T>}
                {PROFILE_PARTS.filter((k) => f[k]).map((k) => {
                  const now = isLive ? held[k] : '';
                  const equal = now !== '' && same(now, f[k]);
                  return (
                    <Tick key={k} on={parts.includes(k)} disabled={equal} onChange={() => setParts(toggle(parts, k))} label={`Fill in ${PART_NAME[k]}`}>
                      <T size="xs" tone="soft">{PART_NAME[k]}</T>
                      <T size="sm" numberOfLines={4}>{f[k]}</T>
                      {equal ? <T size="xs" tone="soft">Already in your profile.</T> : now !== '' && <T size="xs" tone="soft" numberOfLines={2}>Ticking this replaces what is there now: {now.replace(/\n/g, ', ')}</T>}
                    </Tick>
                  );
                })}
              </Group>

              <Group title="Where you have worked" note={`${jobs.length} of ${parsed.experience.length} ticked`}>
                {parsed.experience.length === 0 && <T size="sm" tone="soft">No jobs were found. Add companies by hand under Work log, Companies.</T>}
                {parsed.experience.map((x, i) => {
                  const already = hasCompany(x);
                  return (
                    <Tick key={i} on={jobs.includes(i)} disabled={!x.company || already} onChange={() => setJobs(toggle(jobs, i))} label={`Add ${x.company || 'this job'}`}>
                      <T bold>{x.company || 'No company found'}{x.title ? ` · ${x.title}` : ''}</T>
                      <T size="xs" tone="soft">{[[monthLabel(x.start), x.current ? 'now' : monthLabel(x.end)].filter(Boolean).join(' to '), x.place].filter(Boolean).join(' · ')}{already ? ' · already in your companies' : !x.company ? ' · needs a company name, add it by hand' : ''}</T>
                      {x.bullets.slice(0, 2).map((b, n) => <T key={n} size="sm" tone="soft" numberOfLines={2}>{b}</T>)}
                      {x.bullets.length > 2 && <T size="xs" tone="soft">and {x.bullets.length - 2} more lines</T>}
                    </Tick>
                  );
                })}
              </Group>

              <Group title="Projects" note={`${projs.length} of ${projects.length} ticked`}>
                {projects.length === 0 && <T size="sm" tone="soft">No projects section was found.</T>}
                {projects.map((x, i) => {
                  const already = hasProject(x.name);
                  return (
                    <Tick key={i} on={projs.includes(i)} disabled={!x.name || already} onChange={() => setProjs(toggle(projs, i))} label={`Add the project ${x.name}`}>
                      <T bold>{x.name || 'No name found'}</T>
                      {x.about !== '' && <T size="sm" tone="soft" numberOfLines={2}>{x.about}</T>}
                      {(x.tech.length > 0 || already) && <T size="xs" tone="soft">{[x.tech.join(', '), already ? 'already in your projects' : ''].filter(Boolean).join(' · ')}</T>}
                    </Tick>
                  );
                })}
              </Group>

              <Group title="Skills" note={`${skills.length} of ${parsed.skills.length} ticked`} action={parsed.skills.length > 0 && <Pill onPress={() => setSkills(skills.length ? [] : parsed.skills.filter((s) => !hasSkill(s)))}>{skills.length ? 'Untick all' : 'Tick all'}</Pill>}>
                {parsed.skills.length === 0 && <T size="sm" tone="soft">No skills section was found.</T>}
                <Row>{parsed.skills.map((s) => hasSkill(s)
                  ? <Pill key={s} icon="check">{s}</Pill>
                  : <Pill key={s} lead={<SkillIcon name={s} size={13} color={skills.includes(s) ? theme.background : undefined} />} selected={skills.includes(s)} onPress={() => setSkills(toggle(skills, s))}>{s}</Pill>)}</Row>
                {parsed.skills.some(hasSkill) && <T size="xs" tone="soft">A tick on a skill means you already have it.</T>}
              </Group>

              {parsed.other.length > 0 && (
                <Group title="The rest" note="kept with the resume text">
                  {parsed.other.map((o, i) => <View key={i} style={styles.other}><T size="sm" bold>{o.heading}</T>{o.lines.slice(0, 6).map((l, n) => <T key={n} size="sm" tone="soft">{l}</T>)}</View>)}
                </Group>
              )}

              {result && <Done>{result}</Done>}
              <Row>
                <Button icon="check" onPress={add} disabled={busy || nothing}>{state === 'adding' ? 'Filling in.' : nothing ? 'Nothing ticked' : 'Fill in what is ticked'}</Button>
                {result && isLive && <Button quiet iconAfter="arrow-right" onPress={() => router.navigate({ pathname: '/you', params: { view: 'account' } })}>See your profile</Button>}
              </Row>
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
  text: { minHeight: 240, maxHeight: 420, borderWidth: 1, borderRadius: 12, padding: Spacing.three, fontSize: 13, lineHeight: 20, textAlignVertical: 'top', ...({ outlineStyle: 'none' } as object) },
  group: { borderTopWidth: 1, paddingTop: Spacing.two + 4, gap: Spacing.one + 2 },
  other: { gap: 2 },
});
