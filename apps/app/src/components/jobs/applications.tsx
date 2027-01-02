// The jobs you are going for, as a board from saved to offer. On a phone it is a list, one place at a time. A card opens a
// panel with everything about that job.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Choice, RemoveAsk } from '@/components/forms';
import { CompanyMark } from '@/components/marks';
import { Icon } from '@/components/icon';
import { PageText } from '@/components/page-text';
import { Cols, Drop, MenuItem, Sheet } from '@/components/popover';
import { Button, Card, Field, Label, Notice, Outside, Pill, Row, T, Warn, useWide } from '@/components/ui';
import { Letter } from '@/components/writer/long';
import { isOpen } from '@/constants/tabs';
import { Brand, Spacing } from '@/constants/theme';
import { useJobs, type JobFit } from '@/data/jobs';
import { JOB_STATUS, type Job, type JobStatus } from '@/data/live';
import { lineOf, useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { JobSkills } from './skills';
import { STATUS } from './status';

const FitPill = ({ fit }: { fit?: JobFit }) => (fit?.percent == null ? null : <Pill dot={fit.percent >= 70 ? Brand.teal : Brand.sun}>{fit.have.length} of {fit.have.length + fit.missing.length} skills</Pill>);

export function JobPanel({ job, fit, icon, onApply, onChange, onRemoved, onClose }: { job: Job; fit?: JobFit; icon?: string; onApply: () => void; onChange: (job: Job) => void; onRemoved: () => void; onClose: () => void }) {
  const jobs = useJobs(), router = useRouter();
  const full = useLoad(() => (job.hasText ? jobs.one(job.id) : Promise.resolve(job)), `${job.id} ${job.hasText}`);
  const [notes, setNotes] = useState(job.notes);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (patch: Partial<Job>) => { setProblem(null); try { onChange(await jobs.save({ id: job.id, ...patch })); return true; } catch (e) { setProblem(lineOf(e)); return false; } };
  const go = (to: () => void) => { onClose(); to(); };
  return (
    <Sheet open onClose={onClose} title={job.title} icon="briefcase" width={960} foot={<>{problem && <Warn>{problem}</Warn>}<Row>{job.status === 'saved' && <Button icon="send" onPress={() => go(onApply)}>Apply</Button>}<Button quiet={job.status === 'saved'} icon="scissors" onPress={() => go(() => router.navigate({ pathname: '/tailor', params: { job: job.id } }))}>Tailor resume</Button><Button quiet icon="map" onPress={() => go(() => router.navigate({ pathname: '/dream', params: { make: '1', job: job.id } }))}>Plan for it</Button>{job.status === 'offer' && isOpen('/pay') && <Button quiet icon="credit-card" onPress={() => go(() => router.navigate({ pathname: '/pay', params: { view: 'next-package' } }))}>Compare the offer</Button>}</Row></>}>
      <View style={styles.panel}>
        <Cols sideWidth={360} side={<>
          <Field label="Your notes" tall value={notes} onChangeText={setNotes} maxLength={2000} placeholder="Who you spoke to, what to ask, when to follow up" />
          {notes.trim() !== job.notes && <Row><Button quiet icon="check" onPress={() => save({ notes: notes.trim() })}>Save notes</Button></Row>}
          <Letter job={{ title: job.title, company: job.company, text: full.data?.text ?? '' }} />
          <RemoveAsk what="this job" onRemove={async () => { try { await jobs.remove(job.id); track('job_removed'); onRemoved(); return null; } catch (e) { return lineOf(e); } }} />
        </>}>
          <Row gap={Spacing.three}><CompanyMark name={job.company || job.title} icon={icon} size={40} /><View style={styles.words}><T bold>{job.company || 'No company'}</T><T size="sm" tone="soft">{[job.place, `saved ${new Date(job.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`].filter(Boolean).join(' · ')}</T></View>{job.url !== '' && <Outside href={job.url}>Open the posting</Outside>}</Row>
          <Choice label="Where it stands" options={JOB_STATUS} names={(s) => STATUS[s].label} value={job.status} onChange={(status) => { if (status && status !== job.status) save({ status }).then((ok) => { if (ok) track('job_status_changed', { status }); }); }} />
          {!!job.appliedAt && <T size="sm" tone="soft">You applied on {new Date(job.appliedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.</T>}
          {fit && <JobSkills have={fit.have} missing={fit.missing} most={12} reason={{ kind: 'job', id: job.id, label: [job.title, job.company].filter(Boolean).join(', ') }} />}
          {job.hasText ? <><Label>The posting, as saved</Label>{full.data?.text ? <PageText text={full.data.text} /> : <T size="sm" tone="soft">{full.error ?? 'Loading the text.'}</T>}</>
            : <><Field label="The job description" tall value={text} onChangeText={setText} maxLength={12000} placeholder="Paste it here, so we can compare it with your log." />{text.trim() !== '' && <Row><Button onPress={() => save({ text: text.trim() })}>Save the text</Button></Row>}</>}
        </Cols>
      </View>
    </Sheet>
  );
}

function JobCard({ job, fit, icon, onOpen, onApply, onMove }: { job: Job; fit?: JobFit; icon?: string; onOpen: () => void; onApply: () => void; onMove: (s: JobStatus) => void }) {
  const router = useRouter(), tailor = () => router.navigate({ pathname: '/tailor', params: { job: job.id } });
  return (
    <Card style={styles.card}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open ${job.title}${job.company ? ` at ${job.company}` : ''}`} style={styles.cardIn}>
        <Row gap={Spacing.two} style={styles.nowrap}><CompanyMark name={job.company || job.title} icon={icon} size={26} /><T size="sm" tone="soft" numberOfLines={1} style={styles.words}>{job.company || 'No company'}</T></Row>
        <T bold>{job.title}</T>
      </Pressable>
      <Row style={styles.between}>
        <FitPill fit={fit} />
        <Drop bare label={<View style={styles.dots}><Icon name="more-horizontal" size={18} tone="soft" /></View>} hint={`Move ${job.title}`} width={190} menu={(close) => <>{job.status !== 'saved' && <MenuItem icon="scissors" onPress={() => { close(); tailor(); }}>Tailor resume</MenuItem>}{JOB_STATUS.map((s) => <MenuItem key={s} selected={s === job.status} onPress={() => { close(); onMove(s); }}>{STATUS[s].label}</MenuItem>)}</>} />
      </Row>
      {job.status === 'saved' && <Row gap={6}><Button quiet icon="scissors" label={`Tailor a resume for ${job.title}`} onPress={tailor}>Tailor resume</Button><Button quiet icon="send" label={`Apply for ${job.title}`} onPress={onApply}>Apply</Button></Row>}
    </Card>
  );
}

export function Applications({ jobs, fits, icons, open, setOpen, onApply, onDetails, onChange, onRemoved, onAdd }: {
  jobs: Job[]; fits: JobFit[]; icons: Record<string, string>; open: string; setOpen: (id: string) => void; onChange: (job: Job) => void; onRemoved: (id: string) => void; onAdd: () => void; onApply: (id: string) => void; onDetails: () => void;
}) {
  const theme = useTheme(), api = useJobs(), wide = useWide(1180);
  const [at, setAt] = useState<JobStatus>('saved');
  const [problem, setProblem] = useState<string | null>(null);
  const move = async (job: Job, status: JobStatus) => { setProblem(null); try { onChange(await api.save({ id: job.id, status })); track('job_status_changed', { status }); } catch (e) { setProblem(lineOf(e)); } };
  const one = jobs.find((j) => j.id === open), iconOf = (j: Job) => icons[j.company.toLowerCase()];
  const of = (s: JobStatus) => jobs.filter((j) => j.status === s);
  const card = (j: Job) => <JobCard key={j.id} job={j} fit={fits.find((f) => f.id === j.id)} icon={iconOf(j)} onOpen={() => setOpen(j.id)} onApply={() => onApply(j.id)} onMove={(s) => move(j, s)} />;
  if (!jobs.length) return <Notice icon="bookmark" title="No jobs saved yet." action={<Button icon="link" onPress={onAdd}>Add a job by link</Button>}>Save an opening, or paste the link of a job you found. Then follow it from saved to offer here.</Notice>;
  return (
    <>
      <Row>{of('saved').length > 0 && <Button icon="send" onPress={() => onApply(of('saved')[0].id)}>{of('saved').length === 1 ? 'Apply to your saved job' : `Apply to your ${of('saved').length} saved jobs`}</Button>}<Button quiet icon="user" onPress={onDetails}>Application details</Button></Row>
      {problem && <Warn>{problem}</Warn>}
      {wide ? (
        <View style={styles.board}>
          {JOB_STATUS.map((s) => (
            <View key={s} style={[styles.lane, { backgroundColor: theme.backgroundSelected }]}>
              <Row style={styles.between}><Row gap={6}><View style={[styles.dot, { backgroundColor: STATUS[s].color }]} /><T size="sm" bold accessibilityRole="header">{STATUS[s].label}</T></Row><T size="sm" tone="soft">{of(s).length}</T></Row>
              {of(s).map(card)}
            </View>
          ))}
        </View>
      ) : <>
        <Choice label="Show" options={JOB_STATUS} names={(s) => `${STATUS[s].label} ${of(s).length}`} value={at} onChange={(s) => { if (s) setAt(s); }} />
        {of(at).map(card)}
        {!of(at).length && <T size="sm" tone="soft">Nothing here.</T>}
      </>}
      {one && <JobPanel key={one.id} job={one} fit={fits.find((f) => f.id === one.id)} icon={iconOf(one)} onClose={() => setOpen('')} onApply={() => onApply(one.id)} onChange={onChange} onRemoved={() => { setOpen(''); onRemoved(one.id); }} />}
    </>
  );
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.three, padding: Spacing.three + 4 },
  words: { flex: 1, minWidth: 0, gap: 1 },
  nowrap: { flexWrap: 'nowrap' },
  between: { justifyContent: 'space-between', gap: Spacing.two },
  board: { flexDirection: 'row', gap: Spacing.two + 2 },
  lane: { flex: 1, minWidth: 0, gap: Spacing.two + 2, borderRadius: 14, padding: Spacing.two, minHeight: 180 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  card: { gap: Spacing.two, padding: Spacing.three },
  dots: { width: 32, height: 28, alignItems: 'center', justifyContent: 'center' },
  cardIn: { gap: Spacing.two },
});
