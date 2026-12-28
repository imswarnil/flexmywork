// Prepare for the next interview. At the top: which one, when, and the one thing to do now, which is often a practice
// interview. Under it six small parts, one open at a time. Questions are written for the job when the person
// asks, else they come from the posting and a short fixed list; answers come from the person's own log and projects, and every number is a count of what is there.
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AddJob } from '@/components/jobs/add';
import { Drop, MenuItem } from '@/components/popover';
import { After } from '@/components/prepare/after';
import { AskThem } from '@/components/prepare/ask-them';
import { Days } from '@/components/prepare/days';
import { Hero } from '@/components/prepare/hero';
import type { SaveNote } from '@/components/prepare/note';
import { Parts } from '@/components/prepare/parts';
import { Questions } from '@/components/prepare/questions';
import { WriteQuestions } from '@/components/prepare/write-questions';
import { Role } from '@/components/prepare/role';
import { Start } from '@/components/prepare/start';
import { Stories } from '@/components/prepare/stories';
import { useInterviews } from '@/components/interview/use-interviews';
import { Button, Notice, Row, Screen, useView, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useJobs } from '@/data/jobs';
import { useMore, type PrepJob } from '@/data/more';
import { useWorkData } from '@/data/next';
import { daysTo, inDays, linesOf, nextJob, nextThing, PARTS, questionsOf, storiesOf, whole, type Part } from '@/data/prepare-next';
import { useStore } from '@/data/store';
import { lineOf, useLoad } from '@/data/use-load';
import { track } from '@/lib/analytics';

const STATUS: Record<string, string> = { saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', closed: 'Closed' };
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function One({ job, onPosting }: { job: PrepJob; onPosting: () => void }) {
  const more = useMore(), jobs = useJobs(), interviews = useInterviews(), router = useRouter(), here = useIsFocused(), work = useWorkData(), { entries } = useStore();
  const { data: p, setData, loading, error, reload } = useLoad(() => more.prepare(job.id), `${job.id} ${here}`);   // read again on the way back from a practice
  const side = useLoad(async () => { const [all, one] = await Promise.all([interviews.list(), jobs.one(job.id).catch(() => null)]); return { practised: all.filter((x) => x.job.id === job.id).length, url: one?.url ?? '' }; }, `${job.id} ${here}`);
  const [part, setPart] = useView(PARTS), [open, setOpen] = useState<string | null>(null), [problem, setProblem] = useState<string | null>(null);
  const themes = p?.themes.length ?? -1, gaps = p?.gaps.length ?? 0;
  useEffect(() => { if (themes >= 0) track('prepare_opened', { themes, gaps }); }, [job.id, themes, gaps]);
  if (!p) return loading ? <Notice loading shape="page">Reading the job and your log.</Notice> : <Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} />;

  const today = localDay(), questions = questionsOf(p, open ?? ''), stories = storiesOf(work.projects, entries, p.themes, p.stories), done = questions.filter((q) => q.ready).length;
  const practised = side.data?.practised ?? 0, next = nextThing(p, practised, today), asks = linesOf(p.ask).length, n = p.date ? daysTo(p.date, today) : null;
  const save: SaveNote = async (themeId, note) => { try { setData(await more.prepareNote({ jobId: job.id, themeId, note })); track('prepare_note_saved', { general: themeId === 'general' }); return null; } catch (e) { return lineOf(e); } };
  const change = async (body: { themeId?: string; ready?: boolean; date?: string; check?: string; done?: boolean }) => { setProblem(null); try { setData(await more.prepareNote({ jobId: job.id, ...body })); if (body.check) track('prepare_check_changed', { done: body.done === true }); } catch (e) { setProblem(lineOf(e)); } };
  const practise = () => router.navigate({ pathname: '/interview', params: { job: job.id } });
  const question = (id: string) => { setOpen(id); setPart('Questions'); };
  const notes: Record<Part, string> = {
    Questions: `${done} of ${questions.length} ready`, 'Your stories': stories.length ? `${stories.filter(whole).length} of ${stories.length} complete` : 'None yet', 'The role': themes ? `${themes - gaps} of ${themes} in your log` : 'No posting yet',
    'Day by day': n === null || n < 0 ? 'No day ahead' : inDays(n).replace(/^i/, 'I').replace(/^t/, 'T'), 'Ask them': asks ? `${asks} written` : 'None yet', After: p.after ? 'Written' : 'Not yet',
  };
  return (
    <View style={styles.page}>
      <Hero prep={p} today={today} status={STATUS[p.job.status] ?? p.job.status} next={next} ready={{ done, of: questions.length }} practised={practised} onDate={(date) => change({ date })} onPractice={practise}
        onGo={() => { if (next.go === 'practice') practise(); else if (next.id) question(next.id); else setPart(next.part); }} />
      {problem && <Warn>{problem}</Warn>}
      <Parts open={part} notes={notes} onOpen={setPart} />
      {part === 'Questions' && <WriteQuestions jobId={job.id} hasText={p.job.hasText} had={!!p.written?.length} onWritten={(next) => { setData(next); setOpen(null); }} />}
      {part === 'Questions' && <Questions list={questions} job={p.job} open={open ?? questions.find((q) => !q.ready)?.id ?? ''} onOpen={setOpen} onSave={save} onReady={(themeId, ready) => { setOpen(themeId); change({ themeId, ready }); }} />}
      {part === 'Your stories' && <Stories list={stories} />}
      {part === 'The role' && <Role prep={p} url={side.data?.url ?? ''} onSave={save} onQuestion={question} onText={onPosting} />}
      {part === 'Day by day' && <Days prep={p} onReady={(themeId, ready) => change({ themeId, ready })} onCheck={(check, on) => change({ check, done: on })} />}
      {part === 'Ask them' && <AskThem text={p.ask} onSave={save} />}
      {part === 'After' && <After prep={p} onSave={save} />}
    </View>
  );
}

export default function Prepare() {
  const more = useMore(), router = useRouter(), { profile } = useStore(), params = useLocalSearchParams<{ job?: string }>();
  const { data, loading, error, reload } = useLoad(async () => { const [jobs, dates] = await Promise.all([more.prepJobs(), more.prepDates()]); return { open: jobs.filter((j) => j.status !== 'closed'), dates }; });
  const [adding, setAdding] = useState(false);
  const open = data?.open ?? [], picked = open.find((j) => j.id === params.job) ?? nextJob(open, data?.dates ?? {}, localDay());
  const go = (id: string) => { setAdding(false); router.setParams({ job: id }); reload(); };
  return (
    <Screen title="Prepare" lede="One interview at a time, with what you have really done." action={picked && (
      <Row style={styles.actions}>
        {open.length > 1 && <Drop icon="briefcase" hint="Which job" width={320} label="Change the job" menu={(close) => open.map((j) => (
          <MenuItem key={j.id} selected={j.id === picked.id} note={[j.company, STATUS[j.status] ?? j.status].filter(Boolean).join(' · ')} onPress={() => { close(); router.setParams({ job: j.id }); }}>{j.title}</MenuItem>
        ))} />}
        <Button quiet icon="plus" onPress={() => setAdding(true)}>Another job</Button>
      </Row>
    )}>
      {adding && <AddJob way="By link" role="" onClose={() => setAdding(false)} onWatch={() => setAdding(false)} onJob={(job) => go(job.id)} />}
      {!data ? (loading ? <Notice loading shape="page">Loading your saved jobs.</Notice> : <Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} />)
        : picked ? <One key={picked.id} job={picked} onPosting={() => router.navigate({ pathname: '/jobs', params: { view: 'applications', job: picked.id } })} />
          : <Start role={profile.targetRole ?? ''} onJob={go} onPosting={() => setAdding(true)} />}
    </Screen>
  );
}

const styles = StyleSheet.create({ page: { gap: Spacing.three }, actions: { flexShrink: 1 } });
