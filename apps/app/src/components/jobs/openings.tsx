// Every opening that fits you, from all the companies you follow, in one list: the new ones first, then the best fit.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CompanyMark } from '@/components/marks';
import { Select } from '@/components/picker';
import { Button, Card, Field, Notice, Outside, Pill, Row, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { saveOpening, useJobs } from '@/data/jobs';
import type { Job } from '@/data/live';
import type { Finding, Watch } from '@/data/more';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';

import { JobSkills } from './skills';

const DAY = 86400000;
export const isFresh = (f: Finding) => Date.now() - Date.parse(f.firstSeen) < 4 * DAY;
type Item = { f: Finding; w: Watch };

function Opening({ f, w, saved, onApply, onSaved }: Item & { saved?: Job; onApply: (job: Job) => void; onSaved: (job: Job, note: string) => void }) {
  const jobs = useJobs();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Applying saves it first, so that it is in your applications with the resume you sent. */
  const save = async (apply = false) => {
    setBusy(true); setProblem(null);
    try { const { job, note } = await saveOpening(jobs, { title: f.title, company: w.company, url: f.url, place: f.place }); track('job_saved'); onSaved(job, note); if (apply) onApply(job); }
    catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  return (
    <Card>
      <View style={styles.row}>
        <CompanyMark name={w.company} icon={w.icon} size={38} />
        <View style={styles.words}>
          <Row gap={6}><T bold style={styles.shrink}>{f.title}</T>{isFresh(f) && <Pill dot={Brand.orange}>New</Pill>}</Row>
          <T size="sm" tone="soft">{[w.company, f.place, `seen ${new Date(`${f.firstSeen}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`].filter(Boolean).join(' · ')}</T>
        </View>
        <Row style={styles.end}>
          {f.url !== '' && <Outside href={f.url}>Open</Outside>}
          {saved ? <Pill icon="check">In your applications</Pill> : <Button quiet icon="bookmark" label={`Save ${f.title}`} onPress={() => save()} disabled={busy}>{busy ? 'Saving.' : 'Save'}</Button>}
          {(!saved || saved.status === 'saved') && <Button icon="send" label={`Apply for ${f.title}`} onPress={() => (saved ? onApply(saved) : save(true))} disabled={busy}>Apply</Button>}
        </Row>
      </View>
      <JobSkills have={f.have ?? []} missing={f.missing ?? []} reason={{ kind: 'watch', id: w.id, label: `${f.title}, ${w.company}` }} most={5} />
      {!(f.have?.length || f.missing?.length) && f.matched.length > 0 && <T size="sm" tone="soft">Fits by: {f.matched.join(', ')}. Save it and we compare its text with your log.</T>}
      {problem && <Warn>{problem}</Warn>}
    </Card>
  );
}

export function Openings({ watches, jobs, onApply, onSaved, onFollow }: { watches: Watch[]; jobs: Job[]; onApply: (job: Job) => void; onSaved: (job: Job, note: string) => void; onFollow: () => void }) {
  const [company, setCompany] = useState('');
  const [words, setWords] = useState('');
  const [most, setMost] = useState(20);
  const all: Item[] = watches.flatMap((w) => w.findings.filter((f) => f.match).map((f) => ({ f, w }))).sort((a, b) => Number(isFresh(b.f)) - Number(isFresh(a.f)) || b.f.score - a.f.score);
  const wanted = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter(({ f, w }) => (!company || w.id === company) && wanted.every((x) => `${f.title} ${w.company} ${f.place ?? ''} ${(f.have ?? []).join(' ')} ${(f.missing ?? []).join(' ')}`.toLowerCase().includes(x)));
  const listed = watches.reduce((n, w) => n + (w.listed ?? w.findings.length), 0);
  if (!watches.length) return <Notice icon="target" title="Tell us where you want to work." action={<Button icon="plus" onPress={onFollow}>Follow a company</Button>}>Name a company and its website. We read its openings, keep only the ones that fit what you do, and tell you when a new one appears.</Notice>;
  if (!all.length) return <Notice icon="search" title="Nothing fits right now." action={<Button quiet icon="plus" onPress={onFollow}>Follow another company</Button>}>{listed ? `We looked at ${listed} openings and none fit. Try wider titles under Companies.` : 'Add a website to the companies you follow and we can read their openings.'} We look again by ourselves.</Notice>;
  return (
    <>
      <View style={styles.filters}>
        <Field accessibilityLabel="Search the openings" placeholder="Search a title, place or skill" value={words} onChangeText={setWords} box={styles.search} />
        <View style={styles.pick}><Select label="Company" none="Every company" value={company} onChange={setCompany} options={watches.filter((w) => w.findings.length).map((w) => ({ id: w.id, label: w.company, note: `${w.findings.filter((f) => f.match).length} that fit`, mark: <CompanyMark name={w.company} icon={w.icon} size={18} /> }))} /></View>
      </View>
      <T size="sm" tone="soft">{shown.length} {shown.length === 1 ? 'opening fits' : 'openings fit'} you, out of {listed} we read.</T>
      {shown.slice(0, most).map(({ f, w }) => <Opening key={`${w.id} ${f.title}`} f={f} w={w} onSaved={onSaved} onApply={onApply} saved={jobs.find((j) => (f.url && j.url === f.url) || (j.title === f.title && j.company === w.company))} />)}
      {shown.length > most && <Row><Button quiet onPress={() => setMost(most + 20)}>Show more</Button></Row>}
      {!shown.length && <Notice>Nothing matches that search.</Notice>}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2 },
  shrink: { flexShrink: 1 },
  end: { marginLeft: 'auto' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, alignItems: 'flex-end', zIndex: 2 },
  search: { flexGrow: 1, flexBasis: 260 },
  pick: { flexGrow: 0, flexBasis: 260 },
});
