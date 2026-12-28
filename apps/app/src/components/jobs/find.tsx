// Find openings by role: two public job lists are asked at a press (services/app/src/find.mjs), and what fits comes first. Each opening
// says which list it came from and opens there, which is what those lists ask for. Nothing is kept until it is saved.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { CompanyMark } from '@/components/marks';
import { Button, Card, Field, Notice, Outside, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useJobs, type Found, type FoundList } from '@/data/jobs';
import type { Job } from '@/data/live';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

import { JobSkills } from './skills';

type Props = { role: string; /** Where they live, like "Budapest, Hungary": the country is its last part. */ home: string; jobs: Job[]; onApply: (job: Job) => void; onSaved: (job: Job, note: string) => void };
const dayOf = (d: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');

function Opening({ j, saved, onApply, onSaved }: { j: Found; saved?: Job } & Pick<Props, 'onApply' | 'onSaved'>) {
  const jobs = useJobs(), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const save = async (apply = false) => {
    setBusy(true); setProblem(null);
    try { const job = await jobs.save({ title: j.title, company: j.company, url: j.url, place: j.place, text: j.text || undefined }); track('job_saved'); onSaved(job, ''); if (apply) onApply(job); }
    catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  return (
    <Card>
      <View style={styles.row}>
        <CompanyMark name={j.company} size={38} />
        <View style={styles.words}>
          <T bold>{j.title}</T>
          <T size="sm" tone="soft">{[j.company, j.place, j.posted && `posted ${dayOf(j.posted)}`, `from ${j.from}`].filter(Boolean).join(' · ')}</T>
        </View>
        <Row style={styles.end}>
          <Outside href={j.url}>Open</Outside>
          {saved ? <Pill icon="check">In your applications</Pill> : <Button quiet icon="bookmark" label={`Save ${j.title}`} disabled={busy} onPress={() => save()}>{busy ? 'Saving.' : 'Save'}</Button>}
          {(!saved || saved.status === 'saved') && <Button icon="send" label={`Apply for ${j.title}`} disabled={busy} onPress={() => (saved ? onApply(saved) : save(true))}>Apply</Button>}
        </Row>
      </View>
      <JobSkills have={j.have} missing={j.missing} reason={{ kind: 'self', label: `${j.title}, ${j.company}` }} most={5} />
      {problem && <Warn>{problem}</Warn>}
    </Card>
  );
}

export function FindJobs({ role, home, jobs, onApply, onSaved }: Props) {
  const api = useJobs(), live = useLive();
  const [roles, setRoles] = useState(role), [country, setCountry] = useState(home.includes(',') ? home.split(',').pop()!.trim() : ''), [out, setOut] = useState<FoundList | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const titles = roles.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 3);
  const find = async () => {
    if (busy || !titles.length) return;
    setBusy(true); setProblem(null);
    try { const got = await api.find(titles, country.trim()); track('jobs_found', { results: got.jobs.length }); setOut(got); } catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  const quiet = out?.read.filter((s) => !s.ok).map((s) => s.name) ?? [];
  return (
    <>
      <Card>
        <View style={styles.form}>
          <Field label="Role" value={roles} onChangeText={setRoles} onSubmitEditing={find} maxLength={240} placeholder="Like: GTM Engineer, Revenue Operations" hint="Up to three, with commas between them." box={styles.wide} />
          <Field label="Country" value={country} onChangeText={setCountry} onSubmitEditing={find} maxLength={60} placeholder="Any" hint="Where you may work from." box={styles.small} />
        </View>
        <Row><Button icon="search" disabled={busy || !titles.length || !live} onPress={find}>{busy ? 'Looking.' : 'Find openings'}</Button><T size="sm" tone="soft" style={styles.note}>{live ? 'Mostly remote jobs, from Himalayas and Jobicy. They get the role and the country, never who you are.' : 'Sign in to search the job lists.'}</T></Row>
      </Card>
      {problem && <Warn>{problem}</Warn>}
      <SeePro when={problem} />
      {busy ? <Notice loading shape="rows">Asking the job lists.</Notice> : out && <>
        <T size="sm" tone="soft" accessibilityLiveRegion="polite">{out.jobs.length} {out.jobs.length === 1 ? 'opening fits' : 'openings fit'}, the closest first.{quiet.length ? ` ${quiet.join(' and ')} did not answer.` : ''}</T>
        {out.jobs.map((j) => <Opening key={j.url} j={j} onApply={onApply} onSaved={onSaved} saved={jobs.find((x) => x.url === j.url || (x.title === j.title && x.company === j.company))} />)}
        {!out.jobs.length && <Notice icon="search" title="Nothing fits these words.">Try a shorter role, or leave the country empty.</Notice>}
        <Row gap={6}><T size="xs" tone="soft">Jobs by</T>{out.read.filter((s) => s.ok).map((s) => <T key={s.name} size="xs" accessibilityRole="link" style={styles.link} onPress={() => { Linking.openURL(s.site).catch(() => {}); }}>{s.name}</T>)}</Row>
      </>}
    </>
  );
}

const styles = StyleSheet.create({
  form: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  wide: { flexGrow: 3, flexBasis: 300 },
  small: { flexGrow: 1, flexBasis: 160 },
  note: { flexShrink: 1, flexGrow: 1, flexBasis: 220 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2 },
  end: { marginLeft: 'auto' },
  link: { textDecorationLine: 'underline' },
});
