import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Choice, FormBar, RemoveAsk, formStyles, listOf } from '@/components/forms';
import { PageText } from '@/components/page-text';
import { Button, Card, Check, Field, Label, Notice, Outside, Pill, Progress, Row, Screen, Segmented, Stat, T, Warn, liveOr, useView } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { JOB_STATUS, live, type Job, type JobStatus, type Page } from '@/data/live';
import { COMPANIES, FOUND, JOBS, OPENINGS, PREP, PROFILE, matchJob } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';

const TABS = ['Board', 'For you', 'Find by link', 'Target companies'] as const;

// ---- A signed-in person's own jobs, saved to their account ----
const LIVE_TABS = ['Your jobs', 'Find by link'] as const;
const STATUS: Record<JobStatus, { label: string; color: string }> = {
  saved: { label: 'Saved', color: '#8a8d95' }, applied: { label: 'Applied', color: Brand.sun }, interview: { label: 'Interview', color: Brand.orange },
  offer: { label: 'Offer', color: Brand.teal }, closed: { label: 'Closed', color: '#5d616b' },
};
const statusName = (s: JobStatus) => STATUS[s].label;
type Draft = { title: string; company: string; place: string; url: string; text: string; requirements: string };
const NO_DRAFT: Draft = { title: '', company: '', place: '', url: '', text: '', requirements: '' };

/** The fields of a job before it is saved: filled from a page that was read, or typed by hand. */
function JobDraft({ start, page, onSaved, onCancel }: { start: Draft; page?: Page; onSaved: (job: Job) => void; onCancel: () => void }) {
  const theme = useTheme();
  const [f, setF] = useState(start);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Pages drawn by scripts come back nearly empty: the person can paste the text in its place.
  const thin = !!page && page.text.trim().length < 200;
  const [pasting, setPasting] = useState(false);
  const set = (patch: Partial<Draft>) => setF({ ...f, ...patch });
  const save = async () => {
    if (!f.title.trim()) return setProblem('The job needs a title.');
    setSaving(true);
    try {
      const job = await live.saveJob({ title: f.title.trim(), company: f.company.trim(), place: f.place.trim(), url: f.url.trim() || undefined, text: f.text.trim() || undefined, requirements: listOf(f.requirements.replace(/,/g, ' ')).slice(0, 40), status: 'saved' });
      track('job_saved');
      onSaved(job);
    } catch (e) { setProblem(messageOf(e)); setSaving(false); }
  };
  return (
    <Card>
      <Label>{page ? 'What we read. Check it, then save.' : 'Add a job by hand'}</Label>
      {page?.job === null && <Warn>This page does not look like a job posting. You can still save it: fill in the title.</Warn>}
      <View style={formStyles.grid}>
        <Field label="Job title" value={f.title} onChangeText={(title) => set({ title })} maxLength={160} box={formStyles.whole} />
        <Field label="Company" value={f.company} onChangeText={(company) => set({ company })} maxLength={120} box={formStyles.half} />
        <Field label="Place" value={f.place} onChangeText={(place) => set({ place })} maxLength={120} box={formStyles.half} />
        {!page && <Field label="Link (optional)" value={f.url} onChangeText={(url) => set({ url })} maxLength={300} autoCapitalize="none" placeholder="https://…" box={formStyles.whole} />}
        <Field label="What it asks for, one per line" tall value={f.requirements} onChangeText={(requirements) => set({ requirements })} box={formStyles.whole} />
        {(!page || pasting) && <Field label="The job description, pasted as text" tall value={f.text} onChangeText={(text) => set({ text })} maxLength={12000} box={formStyles.whole} style={styles.paste} />}
      </View>
      {thin && !pasting && <Warn>The page came back nearly empty. Some job boards draw themselves with scripts or need a sign-in.</Warn>}
      {thin && !pasting && <Row><Button quiet onPress={() => { set({ text: '' }); setPasting(true); }}>Paste the text instead</Button></Row>}
      {page && !pasting && <>
        <Row style={styles.between}><Label>The page</Label><T size="xs" tone="soft" numberOfLines={1} style={styles.flex}>{page.site || page.url}</T></Row>
        <ScrollView style={[styles.pageBox, { borderColor: theme.line, backgroundColor: theme.background }]} contentContainerStyle={styles.pageIn} accessibilityLabel="The page as text">
          {page.text.trim() ? <PageText text={page.text} /> : <T size="sm" tone="soft">Nothing could be read from this page.</T>}
        </ScrollView>
        {page.truncated && <T size="xs" tone="soft">The page was long: only the first part was read and will be saved.</T>}
      </>}
      <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel="Save to your jobs" />
    </Card>
  );
}

/** One saved job, opened: the status, your notes and the text that was saved with it. */
function JobOpen({ job, onChange, onRemoved, onClose }: { job: Job; onChange: (job: Job) => void; onRemoved: () => void; onClose: () => void }) {
  const theme = useTheme();
  const [full, setFull] = useState<Job | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notes, setNotes] = useState(job.notes);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  useEffect(() => {
    if (!job.hasText) return;
    let gone = false;
    live.job(job.id).then((j) => { if (!gone) setFull(j); }, (e) => { if (!gone) setProblem(messageOf(e)); });
    return () => { gone = true; };
  }, [job.id, job.hasText]);
  const change = async (patch: Partial<Job>) => {
    try { const next = await live.saveJob({ id: job.id, ...patch }); onChange(next); setProblem(null); return true; }
    catch (e) { setProblem(messageOf(e)); return false; }
  };
  return (
    <Card>
      <Row style={styles.between}>
        <View style={styles.flex}><T size="lg" bold>{job.title}</T><T size="sm" tone="soft">{[job.company, job.place].filter(Boolean).join(' · ') || 'No company yet'}</T></View>
        <Button quiet onPress={onClose}>Close</Button>
      </Row>
      <Choice label="Status" options={JOB_STATUS} names={statusName} value={job.status} onChange={(status) => { if (status && status !== job.status) change({ status }).then((ok) => { if (ok) track('job_status_changed', { status }); }); }} />
      {job.url !== '' && <Row><Outside href={job.url}>Open the posting ↗</Outside></Row>}
      {job.requirements.length > 0 && <><Label>What it asks for</Label><PageText text={job.requirements.map((r) => `- ${r}`).join('\n')} /></>}
      <Field label="Your notes" tall value={notes} onChangeText={(t) => { setNotes(t); setState('idle'); }} maxLength={2000} placeholder="Who you spoke to, what to prepare, when to follow up" />
      <Row>
        {notes.trim() !== job.notes && <Button disabled={state === 'saving'} onPress={async () => { setState('saving'); setState((await change({ notes: notes.trim() })) ? 'saved' : 'idle'); }}>{state === 'saving' ? 'Saving.' : 'Save notes'}</Button>}
        {state === 'saved' && <T size="xs" tone="soft">Saved.</T>}
      </Row>
      {problem && <Warn>{problem}</Warn>}
      {job.hasText && <>
        <Label>The posting, as saved</Label>
        <ScrollView style={[styles.pageBox, { borderColor: theme.line, backgroundColor: theme.background }]} contentContainerStyle={styles.pageIn}>
          {full?.text ? <PageText text={full.text} /> : <T size="sm" tone="soft">{problem ? 'The text could not be loaded.' : 'Loading the text.'}</T>}
        </ScrollView>
      </>}
      <Row><RemoveAsk what="this job" onRemove={async () => { try { await live.removeJob(job.id); track('job_removed'); onRemoved(); return null; } catch (e) { return messageOf(e); } }} /></Row>
    </Card>
  );
}

function LiveJobs() {
  const theme = useTheme();
  const [tab, setTab] = useView(LIVE_TABS);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [only, setOnly] = useState<JobStatus | ''>('');
  const [open, setOpen] = useState<string | null>(null);
  // Find by link
  const [link, setLink] = useState('');
  const [reading, setReading] = useState(false);
  const [page, setPage] = useState<Page | null>(null);
  const [byHand, setByHand] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    live.jobs().then((all) => { if (!gone) { setJobs(all); setFailed(null); } }, (e) => { if (!gone) setFailed(messageOf(e)); });
    return () => { gone = true; };
  }, [tries]);

  const read = async () => {
    const url = link.trim();
    if (!url) return setProblem('Paste the link to the job first.');
    if (!/^https:\/\//i.test(url)) return setProblem('We can only read public https pages. The link should start with https://');
    setReading(true); setProblem(null); setPage(null); setByHand(false);
    try { setPage(await live.readLink(url)); track('job_link_read', { ok: true }); }
    catch (e) { setProblem(messageOf(e)); track('job_link_read', { ok: false }); }
    setReading(false);
  };
  const saved = (job: Job) => { setJobs((all) => [job, ...(all ?? [])]); setPage(null); setByHand(false); setLink(''); setOpen(job.id); setTab('Your jobs'); };
  const shown = (jobs ?? []).filter((j) => !only || j.status === only);
  const count = (s: JobStatus) => (jobs ?? []).filter((j) => j.status === s).length;

  return (
    <Screen title="Jobs" lede="Every job you are going for, saved from its link, with where each one stands." action={<Segmented options={LIVE_TABS} value={tab} onChange={setTab} />}>
      {tab === 'Your jobs' && <>
        {jobs === null && !failed && <Notice loading>Loading your jobs.</Notice>}
        {failed && <Notice error={failed} onRetry={() => { setFailed(null); setTries((n) => n + 1); }} />}
        {jobs !== null && !failed && jobs.length === 0 && <Notice title="No jobs saved yet." action={<Button onPress={() => setTab('Find by link')}>Add a job by its link</Button>}>Paste the link to a posting. We read the page, you check it, and it is kept here with its status.</Notice>}
        {jobs !== null && jobs.length > 0 && <>
          <Row gap={Spacing.three}>
            <Stat label="In play" value={`${jobs.filter((j) => j.status !== 'closed').length}`} />
            <Stat label="Applied" value={`${count('applied')}`} />
            <Stat label="Interviews" value={`${count('interview')}`} />
            <Stat label="Offers" value={`${count('offer')}`} />
          </Row>
          <Choice label="Show" none="All" options={JOB_STATUS} names={(s) => `${statusName(s)} ${count(s)}`} value={only} onChange={setOnly} />
          {shown.length === 0 && <Notice>No job has that status.</Notice>}
          {shown.map((j) => open === j.id
            ? <JobOpen key={j.id} job={j} onClose={() => setOpen(null)} onChange={(next) => setJobs((all) => (all ?? []).map((x) => (x.id === next.id ? { ...next, hasText: next.hasText ?? x.hasText } : x)))} onRemoved={() => { setJobs((all) => (all ?? []).filter((x) => x.id !== j.id)); setOpen(null); }} />
            : (
              <Card key={j.id}>
                <Row style={styles.between}>
                  <View style={styles.flex}><T size="lg" bold>{j.title}</T><T size="sm" tone="soft">{[j.company, j.place].filter(Boolean).join(' · ') || 'No company yet'}</T></View>
                  <Pill dot={STATUS[j.status].color}>{statusName(j.status)}</Pill>
                </Row>
                {j.notes !== '' && <T size="sm" tone="soft" numberOfLines={2}>{j.notes}</T>}
                <Row style={styles.between}>
                  <T size="xs" tone="soft">{j.requirements.length > 0 ? `${j.requirements.length} things asked for · ` : ''}saved {new Date(j.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</T>
                  <Button quiet label={`Open ${j.title}`} onPress={() => setOpen(j.id)}>Open</Button>
                </Row>
              </Card>
            ))}
        </>}
      </>}

      {tab === 'Find by link' && <>
        <Card>
          <Label>Paste a link to a job</Label>
          <T size="sm" tone="soft">From a company&apos;s careers page or a job board. We read that one public page and show you what matters. Nothing is saved until you say so.</T>
          <Row style={styles.nowrap}>
            <TextInput value={link} onChangeText={(t) => { setLink(t); setProblem(null); }} placeholder="https://…" placeholderTextColor={theme.textSecondary} accessibilityLabel="Job link" autoCapitalize="none" autoCorrect={false} keyboardType="url" onSubmitEditing={read}
              style={[styles.input, { borderColor: theme.line, color: theme.text, backgroundColor: theme.background }]} />
            <Button onPress={read} disabled={reading}>{reading ? 'Reading.' : 'Read this page'}</Button>
          </Row>
          {problem && <Warn>{problem}</Warn>}
          <Row style={styles.between}>
            <T size="xs" tone="soft" style={styles.flex}>20 pages a day. Pages that need a sign-in cannot be read.</T>
            {!byHand && !page && <Button quiet onPress={() => { setByHand(true); setProblem(null); }}>No link? Add it by hand</Button>}
          </Row>
        </Card>
        {reading && <Notice loading>Reading the page. This can take a few seconds.</Notice>}
        {page && <JobDraft key={page.url} page={page} start={{ ...NO_DRAFT, title: page.job?.title || page.title, company: page.job?.company || page.site, place: page.job?.place ?? '', url: page.url, text: page.text, requirements: (page.job?.requirements ?? []).join('\n') }} onSaved={saved} onCancel={() => setPage(null)} />}
        {byHand && <JobDraft start={{ ...NO_DRAFT, url: /^https?:\/\//i.test(link.trim()) ? link.trim() : '' }} onSaved={saved} onCancel={() => setByHand(false)} />}
      </>}
    </Screen>
  );
}

function Jobs() {
  const theme = useTheme();
  const [tab, setTab] = useView(TABS);
  const [link, setLink] = useState('');
  const [read, setRead] = useState(false);
  const { entries } = useStore();
  const [saved, setSaved] = useState<string[]>([]);
  const all = Object.values(JOBS).flat();
  const matched = OPENINGS.map((job) => ({ ...job, ...matchJob(job.asks, entries) })).sort((a, b) => b.percent - a.percent);
  return (
    <Screen title="Jobs" lede="Every job you are going for, the companies you are aiming at, and the resume made for each." action={<Segmented options={TABS} value={tab} onChange={setTab} />}>
      {tab === 'Board' && <>
        <Row gap={Spacing.three}>
          <Stat label="In play" value={`${all.length}`} />
          <Stat label="Interviews" value={`${JOBS.Interview.length}`} note="next: Thursday" />
          <Stat label="Best match" value={`${Math.max(...all.map((j) => j.match))}%`} />
        </Row>
        <ScrollView horizontal contentContainerStyle={styles.board}>
          {Object.entries(JOBS).map(([stage, jobs]) => (
            <View key={stage} style={[styles.lane, { borderColor: theme.line }]}>
              <Row style={styles.between}><Label>{stage}</Label><T size="xs" tone="soft">{jobs.length}</T></Row>
              {jobs.length === 0 && <T size="sm" tone="soft">Nothing here yet.</T>}
              {jobs.map((j) => (
                <Card key={j.title}>
                  <T bold>{j.title}</T>
                  <T size="sm" tone="soft">{j.company}</T>
                  <Row><Pill dot={j.match >= 75 ? Brand.teal : Brand.sun}>{j.match}% match</Pill></Row>
                  <T size="xs" tone="soft">{j.note}</T>
                </Card>
              ))}
            </View>
          ))}
        </ScrollView>
        <Card>
          <Label>Prepare for Thursday</Label>
          <T bold>{JOBS.Interview[0].title} · {JOBS.Interview[0].company}</T>
          <T size="sm" tone="soft">Likely questions, each with entries from your log that answer it.</T>
          {PREP.map((q, i) => <Check key={q} done={i === 0}>{q}</Check>)}
          <Row><Button>Practise answers</Button><Button quiet>Download documents</Button></Row>
        </Card>
      </>}

      {tab === 'For you' && <>
        <Row style={styles.between}>
          <T tone="soft" style={styles.flex}>Open jobs compared with your log. A skill counts in full when two or more entries show it, and half when one does. Private entries are not counted.</T>
          <Row>{PROFILE.skills.slice(0, 4).map((s) => <Pill key={s} dot={Brand.orange}>{s}</Pill>)}</Row>
        </Row>
        {matched.map((job) => {
          const found = job.rows.filter((r) => r.n > 0);
          const missing = job.rows.filter((r) => r.n === 0);
          const on = saved.includes(job.title);
          return (
            <Card key={job.title}>
              <Row style={styles.between}>
                <View style={styles.flex}><T size="lg" bold>{job.title}</T><T size="sm" tone="soft">{job.company} · {job.place} · posted {job.posted} {job.posted === 1 ? 'day' : 'days'} ago</T></View>
                <View style={styles.right}><T size="xl" bold>{job.percent}%</T><T size="xs" tone="soft">found in your log</T></View>
              </Row>
              <Progress value={job.percent / 100} color={job.percent >= 75 ? Brand.teal : job.percent >= 50 ? Brand.sun : Brand.orange} />
              <View style={styles.cols}>
                <View style={styles.col}>
                  <Label>Why it matches</Label>
                  {found.length === 0 && <T size="sm" tone="soft">Nothing in your log yet.</T>}
                  {found.map((r) => <Check key={r.skill} done>{`${r.skill}  ·  ${r.n} ${r.n === 1 ? 'entry, thin' : 'entries'}`}</Check>)}
                </View>
                <View style={styles.col}>
                  <Label>What is missing</Label>
                  {missing.length === 0 && <T size="sm" tone="soft">Nothing. Your log shows every skill asked for.</T>}
                  {missing.map((r) => <Check key={r.skill} done={false}>{`${r.skill}  ·  ${PROFILE.skills.includes(r.skill) ? 'on your profile, but no entry shows it' : 'not in your log yet'}`}</Check>)}
                </View>
              </View>
              <Row><Button>Tailor a resume for it</Button><Button quiet onPress={() => setSaved(on ? saved.filter((t) => t !== job.title) : [...saved, job.title])}>{on ? 'Saved to the board ✓' : 'Save to the board'}</Button>{missing.length > 0 && <Button quiet>Add the gaps to Learn</Button>}</Row>
            </Card>
          );
        })}
        <T size="xs" tone="soft">Sample jobs. Real ones are fetched for your profile once the server is there.</T>
      </>}

      {tab === 'Find by link' && <>
        <Card>
          <Label>Paste a link to a job</Label>
          <T size="sm" tone="soft">From a company&apos;s careers page or a job board. We read the page and compare it with your log.</T>
          <Row style={styles.nowrap}>
            <TextInput value={link} onChangeText={setLink} placeholder="https://…" placeholderTextColor={theme.textSecondary} accessibilityLabel="Job link" autoCapitalize="none"
              style={[styles.input, { borderColor: theme.line, color: theme.text, backgroundColor: theme.background }]} />
            <Button onPress={() => { if (!link) setLink(FOUND.url); setRead(true); }}>Read this job</Button>
          </Row>
          <T size="xs" tone="soft">No link? Paste the job description as text in Resumes, under &quot;Tailor it from your log&quot;.</T>
        </Card>
        {read && (
          <Card>
            <Row style={styles.between}>
              <View style={styles.flex}><T size="lg" bold>{FOUND.title}</T><T size="sm" tone="soft">{FOUND.company} · {FOUND.place}</T></View>
              <View style={styles.right}><T size="xl" bold>{FOUND.match}%</T><T size="xs" tone="soft">found in your log</T></View>
            </Row>
            <Progress value={FOUND.match / 100} color={Brand.orange} />
            <Label>What it asks for</Label>
            {FOUND.asks.map(([what, has]) => <Check key={what} done={has}>{what}{has ? '' : '  ·  not in your log yet'}</Check>)}
            <Row><Button>Tailor a resume for it</Button><Button quiet>Save to the board</Button><Button quiet>Add the gaps to Learn</Button></Row>
            <T size="xs" tone="soft">Sample result. Reading real pages comes with the server.</T>
          </Card>
        )}
      </>}

      {tab === 'Target companies' && <>
        <Row style={styles.between}><T tone="soft">The companies you most want. We watch their open roles and tell you how ready your log makes you.</T><Button>Add a company</Button></Row>
        <View style={styles.grid}>
          {COMPANIES.map((c, i) => (
            <Card key={c.name} style={styles.company}>
              <Row style={styles.between}><T size="lg" bold>{c.name}</T>{i === 2 && <Pill dot={Brand.orange}>Top choice</Pill>}</Row>
              <T size="sm" tone="soft">{c.why}</T>
              <Row style={styles.between}><T size="sm">Ready</T><T size="sm" bold>{c.ready}%</T></Row>
              <Progress value={c.ready / 100} color={c.ready >= 75 ? Brand.teal : Brand.sun} />
              <Label>Still to show</Label>
              <Row>{c.gap.map((g) => <Pill key={g}>{g}</Pill>)}</Row>
              <T size="xs" tone="soft">{c.open} open {c.open === 1 ? 'role' : 'roles'} that fit · {c.next}</T>
              <Row><Button quiet>See roles</Button><Button quiet>Plan for this company</Button></Row>
            </Card>
          ))}
        </View>
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.three },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end' },
  nowrap: { flexWrap: 'nowrap' },
  paste: { minHeight: 180 },
  pageBox: { maxHeight: 460, borderWidth: 1, borderRadius: 12 },
  pageIn: { padding: Spacing.three },
  input: { flex: 1, borderWidth: 1, borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, fontSize: 14, ...({ outlineStyle: 'none' } as object) },
  board: { gap: Spacing.three, paddingBottom: Spacing.one },
  lane: { width: 272, gap: Spacing.two + 2, borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: Spacing.two + 4, alignSelf: 'flex-start', minHeight: 140 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  col: { flexGrow: 1, flexBasis: 260, gap: Spacing.two },
  company: { flexGrow: 1, flexBasis: 300, maxWidth: 420 },
});

export default liveOr(LiveJobs, Jobs);
