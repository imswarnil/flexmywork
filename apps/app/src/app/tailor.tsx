// Tailor: one job, and the resume for it. Pick the job, see what it asks for next to what you have, and make a version of the best resume
// you have with one press. It opens in the editor with the job beside it.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Go } from '@/components/go-row';
import { JobWindows, Said, useBoard } from '@/components/jobs/board';
import { JobSkills } from '@/components/jobs/skills';
import { CompanyMark } from '@/components/marks';
import { Select } from '@/components/picker';
import { useResumes } from '@/components/resume/use-resumes';
import { Button, Card, Done, Label, Meter, Notice, Panel, Pill, Row, Screen, Split, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useJobs } from '@/data/jobs';
import type { Job } from '@/data/live';
import { matchJob } from '@/data/resume-advice';
import { docFromLog, versionFor, type Doc, type ForJob } from '@/data/resume-doc';
import { useLoad } from '@/data/use-load';

const LOG = 'log';
function Against({ job, onOther }: { job: Job; onOther: () => void }) {
  const router = useRouter(), jobs = useJobs(), r = useResumes(), [picked, setPicked] = useState('');
  const { data, loading, error, reload } = useLoad(() => jobs.one(job.id), job.id), { list } = r.state;
  const text = [data?.text ?? '', ...(data?.requirements ?? [])].join('\n').trim(), made = list.find((d) => d.job?.id === job.id);
  const all = useMemo(() => {
    const ask = { text, asks: data?.requirements }, fresh = docFromLog(r.source, undefined, 'My resume');
    return [...list.filter((d) => d.job?.id !== job.id).map((doc) => ({ id: doc.id, doc })), { id: LOG, doc: fresh }].map((x) => ({ ...x, match: matchJob(ask, x.doc, r.source.entries, r.source.skills) })).sort((a, b) => b.match.percent - a.match.percent);
  }, [text, data, list, r.source, job.id]);
  if (!data) return <Notice loading={loading} error={error} onRetry={reload}>Reading the posting.</Notice>;
  const base = all.find((x) => x.id === picked) ?? all[0], m = base.match, asked = m.covered.length + m.support.length + m.missing.length;
  const open = (id: string) => router.navigate({ pathname: '/resume', params: { open: id, panel: 'tailor' } });
  const make = () => { const one: ForJob = { id: job.id, title: job.title, company: job.company, text, asks: data.requirements }, doc: Doc = versionFor(base.doc, one); r.store.add(doc); open(doc.id); };
  return (
    <Split sideWidth={330} side={<>
      <Panel icon="file-text" title="Start from" note="The one that says the most of it is picked.">
        <Select label="Resume" value={base.id} onChange={(v) => setPicked(v)} options={all.map((x) => ({ id: x.id, label: x.id === LOG ? 'A new one from my log' : x.doc.name, note: asked ? `${x.match.covered.length} of ${asked} things they ask for` : undefined }))} />
      </Panel>
      <Panel icon="info" title="What happens"><T size="sm" tone="soft">We copy that resume and keep the copy under the name of this job. Your first one stays as it is. In the editor you add lines from your log with a press. Nothing is made up.</T></Panel>
    </>}>
      <Card>
        <View style={styles.head}>
          <CompanyMark name={job.company || job.title} size={44} />
          <View style={styles.words}><T size="xl" bold accessibilityRole="header">{job.title}</T><T tone="soft">{[job.company, job.place].filter(Boolean).join(' · ')}</T></View>
          <Button quiet onPress={onOther}>Another job</Button>
        </View>
        {made && <Done>You made a resume for this job.</Done>}
        {text.length < 40 ? <Notice icon="clipboard" title="We have only its title." action={<Button quiet onPress={() => router.navigate({ pathname: '/jobs', params: { job: job.id } })}>Paste the description</Button>}>With its description we can see what they ask for.</Notice> : <View style={styles.head}>
          <Meter value={m.percent / 100} size={76} label={`${m.percent}% of it is on the page`} />
          <View style={styles.words}><T bold>{m.covered.length} of {asked} things they ask for are on this resume</T><T size="sm" tone="soft">{m.support.length ? `${m.support.length} more ${m.support.length === 1 ? 'is' : 'are'} in your log and can be added.` : 'Your log holds nothing more for it yet.'}</T></View>
        </View>}
        <Row><Button icon="scissors" onPress={made ? () => open(made.id) : make}>{made ? 'Open it' : 'Make the resume for this job'}</Button>{made && <Button quiet icon="copy" onPress={make}>Make another</Button>}</Row>
      </Card>
      {m.support.length > 0 && <Card>
        <Label>In your log, not on this resume</Label>
        {m.support.slice(0, 8).map((t) => <View key={t.term} style={styles.term}><Row gap={6}><Pill dot={Brand.sun}>{t.term}</Pill>{t.entries.length > 0 ? <T size="xs" tone="soft">{t.entries.length} {t.entries.length === 1 ? 'entry' : 'entries'}</T> : <T size="xs" tone="soft">on your skills list</T>}</Row>{t.entries[0] && <T size="sm" tone="soft" numberOfLines={2}>{t.entries[0].text}</T>}</View>)}
      </Card>}
      {(m.covered.length > 0 || m.missing.length > 0) && <Card><Label>What they ask for</Label><JobSkills have={m.covered.map((t) => t.term)} missing={m.missing.filter((t) => t.asked).map((t) => t.term)} most={10} reason={{ kind: 'job', id: job.id, label: [job.title, job.company].filter(Boolean).join(', ') }} /></Card>}
    </Split>
  );
}

export default function Tailor() {
  const router = useRouter(), { job: want } = useLocalSearchParams<{ job?: string }>(), b = useBoard(), r = useResumes(), job = b.jobs.find((j) => j.id === want);
  const pick = (id?: string) => router.navigate({ pathname: '/tailor', params: id ? { job: id } : {} }), open = b.jobs.filter((j) => j.status !== 'closed');
  return (
    <Screen title="Tailor" lede="A resume for one job, from what you already have." action={job ? undefined : <Button icon="link" onPress={() => b.setAdding('By link')}>Add a job by link</Button>}>
      <Said board={b} />
      {b.loading ? <Notice loading shape="cards">Opening your jobs.</Notice> : b.error ? <Notice error={b.error} onRetry={b.reload} />
        : job ? <Against key={job.id} job={job} onOther={() => pick()} />
        : open.length ? <Panel icon="target" title="Which job is it for?" note="Your saved jobs. Or add one by its link.">
          <View>{open.map((j) => { const fit = b.fits.find((f) => f.id === j.id), made = r.state.list.some((d) => d.job?.id === j.id); return <Go key={j.id} icon="briefcase" done={made} title={j.title} note={[j.company, made ? 'you have a resume for it' : '', fit?.percent != null ? `your log shows ${fit.have.length} of ${fit.have.length + fit.missing.length} skills` : j.hasText ? '' : 'only its title is saved'].filter(Boolean).join(' · ')} onPress={() => pick(j.id)} />; })}</View>
        </Panel>
        : <Notice icon="scissors" title="Bring the job first." action={<Row><Button icon="link" onPress={() => b.setAdding('By link')}>Add a job by link</Button><Button quiet icon="compass" onPress={() => router.navigate('/discover')}>Discover jobs</Button></Row>}>Paste the link of a posting. We hold it against your log and your resumes, and make the version that fits.</Notice>}
      <JobWindows board={b} onJob={(one) => pick(one.id)} />
    </Screen>
  );
}
const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2 },
  term: { gap: 3 },
});
