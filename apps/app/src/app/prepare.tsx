// Prepare for an interview. Pick a saved job: we take the themes from the job's own words, put a
// plain question to each, and show the entries in your own log that answer it. Where nothing in the
// log answers, we say so. No question and no answer is made up. Notes and ticks are kept with the job.
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { DateField } from '@/components/date-field';
import { AddJob } from '@/components/jobs/add';
import { Days } from '@/components/prepare/days';
import { Drop, MenuItem } from '@/components/popover';
import { Button, Card, Field, Label, Notice, Pill, Progress, Row, Screen, Segmented, Split, T, Tick, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useMore, type Prepare as Prep } from '@/data/more';
import { useUpskill } from '@/data/upskill';
import { KIND } from '@/data/sample';
import { whenOf } from '@/data/span';
import { lineOf, useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

const SHOW = ['Everything', 'With proof', 'Gaps'] as const;
const STATUS: Record<string, string> = { saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', closed: 'Closed' };

/** A person's own answer to one question, saved when they press Save. */
function Note({ label, start, placeholder, onSave }: { label: string; start: string; placeholder: string; onSave: (text: string) => Promise<string | null> }) {
  const [text, setText] = useState(start);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | string>('idle');
  const changed = text.trim() !== start.trim();
  const save = async () => { setState('saving'); const said = await onSave(text.trim()); setState(said ?? 'saved'); };
  return (
    <View style={styles.note}>
      <Field label={label} value={text} onChangeText={(t) => { setText(t); setState('idle'); }} tall maxLength={2000} placeholder={placeholder} />
      {(changed || state === 'saved' || state === 'saving') && <Row>{changed && <Button quiet icon="check" onPress={save} disabled={state === 'saving'}>{state === 'saving' ? 'Saving.' : 'Save note'}</Button>}{state === 'saved' && !changed && <T size="xs" tone="soft" accessibilityLiveRegion="polite">Saved.</T>}</Row>}
      {state !== 'idle' && state !== 'saving' && state !== 'saved' && <Warn>{state}</Warn>}
    </View>
  );
}

function Themes({ jobId }: { jobId: string }) {
  const theme = useTheme();
  const more = useMore();
  const router = useRouter();
  const { data, setData, loading, error, reload } = useLoad(() => more.prepare(jobId), jobId);
  const [show, setShow] = useState<(typeof SHOW)[number]>('Everything');
  const [problem, setProblem] = useState<string | null>(null);
  const [learning, setLearning] = useState<string[]>([]);
  const upskill = useUpskill();
  const themes = data?.themes.length ?? -1, gapCount = data?.gaps.length ?? 0;
  useEffect(() => { if (themes >= 0) track('prepare_opened', { themes, gaps: gapCount }); }, [jobId, themes, gapCount]);
  if (loading && !data) return <Notice loading>Reading the job and your log.</Notice>;
  if (!data) return <Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} />;
  const p: Prep = data;
  const note = (themeId: string) => async (text: string) => {
    try { setData(await more.prepareNote({ jobId, themeId, note: text })); track('prepare_note_saved', { general: themeId === 'general' }); return null; }
    catch (e) { return lineOf(e); }
  };
  const tick = async (id: string, done: boolean) => {
    setProblem(null);
    setData({ ...p, checklist: p.checklist.map((c) => (c.id === id ? { ...c, done } : c)) });
    try { setData(await more.prepareNote({ jobId, check: id, done })); track('prepare_check_changed', { done }); }
    catch (e) { setProblem(lineOf(e)); setData(p); }
  };
  const change = async (body: { themeId?: string; ready?: boolean; date?: string }) => { setProblem(null); try { setData(await more.prepareNote({ jobId, ...body })); } catch (e) { setProblem(lineOf(e)); } };
  const learn = async (name: string) => { setProblem(null); try { await upskill.save({ name, reasons: [{ kind: 'job', id: jobId, label: [p.job.title, p.job.company].filter(Boolean).join(', ') }] }); setLearning((l) => [...l, name]); } catch (e) { setProblem(lineOf(e)); } };
  const done = p.checklist.filter((c) => c.done).length, ready = p.themes.filter((t) => t.ready).length;
  const proved = p.themes.length - p.gaps.length;
  const list = p.themes.filter((t) => (show === 'Gaps' ? p.gaps.includes(t.id) : show === 'With proof' ? !p.gaps.includes(t.id) : true));
  return (
    <Split
      side={<>
        <Card>
          <Label>The interview</Label>
          <DateField value={p.date} onChange={(date) => change({ date })} placeholder="No day yet" emptyLabel="No day" />
          {!p.date && <T size="sm" tone="soft">Pick the day and we spread what is left over the days before it.</T>}
          {p.themes.length > 0 && <><T size="sm"><T size="sm" bold>{ready} of {p.themes.length}</T> answers ready</T><Progress value={ready / p.themes.length} color={Brand.teal} /></>}
        </Card>
        <Card>
          <Label>Your log against this job</Label>
          <T size="xl" bold>{proved} of {p.themes.length}</T>
          <T size="sm" tone="soft">themes from the posting have an entry of yours behind them.</T>
          <Progress value={p.themes.length ? proved / p.themes.length : 0} />
          {p.gaps.length > 0 && <T size="xs" tone="soft">{p.gaps.length} {p.gaps.length === 1 ? 'has' : 'have'} nothing in your log yet. Better to know now than in the room.</T>}
        </Card>
        <Card>
          <Row style={styles.between}><Label>Before the interview</Label><T size="xs" tone="soft">{done} of {p.checklist.length}</T></Row>
          {p.checklist.map((c) => <Tick key={c.id} on={c.done} onChange={(on) => tick(c.id, on)} label={c.text}><T size="sm" tone={c.done ? 'soft' : 'text'}>{c.text}</T></Tick>)}
          {problem && <Warn>{problem}</Warn>}
        </Card>
        <Card>
          <Label>Your notes for this job</Label>
          <Note key={jobId} label="Anything to remember" start={p.note} placeholder="Who you are meeting, what to ask, what to bring" onSave={note('general')} />
        </Card>
      </>}>
      {p.themes.length === 0 ? (
        <Notice icon="file-text" title="Add the job text first." action={<Button quiet iconAfter="arrow-right" onPress={() => router.navigate('/jobs')}>Open your jobs</Button>}>This job has no text and no requirements saved, so there is nothing to take themes from. Open it under Jobs and paste the posting.</Notice>
      ) : <>
        {p.days.length > 0 && <Days prep={p} onReady={(themeId, on) => change({ themeId, ready: on })} onCheck={tick} />}
        <Row style={styles.between}>
          <T size="sm" tone="soft" style={styles.flex}>Each question is built from the posting&apos;s own words. Under it are your entries that answer it best.</T>
          <Segmented options={SHOW} value={show} onChange={setShow} />
        </Row>
        {list.length === 0 && <Notice icon="check-circle" title={show === 'Gaps' ? 'No gaps.' : 'Nothing here.'}>{show === 'Gaps' ? 'Every theme has at least one entry of yours behind it.' : 'No theme has an entry behind it yet.'}</Notice>}
        {list.map((t) => {
          const gap = p.gaps.includes(t.id);
          return (
            <Card key={t.id}>
              <Row style={styles.between}>
                <Row><Pill icon={t.kind === 'skill' ? 'award' : 'clipboard'}>{t.kind === 'skill' ? 'Skill' : 'From the posting'}</Pill>{gap ? <Pill dot={Brand.sun}>Gap</Pill> : <Pill dot={Brand.teal}>{t.evidence.length} {t.evidence.length === 1 ? 'entry' : 'entries'}</Pill>}</Row>
              </Row>
              <T size="lg" bold>{t.question}</T>
              {gap ? (
                <View style={[styles.gap, { backgroundColor: theme.warnBg }]}>
                  <Icon name="alert-circle" size={15} color={theme.warnText} />
                  <View style={styles.flex}><T size="sm" style={{ color: theme.warnText }}>Nothing in your log answers this yet. If you have done it, write the entry now. If you have not, decide what you will say.</T></View>
                  <Link href="/log" asChild><Button quiet icon="edit-3">Write an entry</Button></Link>
                  {t.kind === 'skill' && (learning.includes(t.title) ? <Pill icon="check">On Upskill</Pill> : <Button quiet icon="trending-up" label={`Learn ${t.title}`} onPress={() => learn(t.title)}>Learn it</Button>)}
                </View>
              ) : (
                <View style={styles.proofs}>
                  <Label>From your log</Label>
                  {t.evidence.map(({ entry, score }) => (
                    <View key={entry.id} style={[styles.proof, { borderColor: theme.line, backgroundColor: theme.background }]}>
                      <View style={[styles.dot, { backgroundColor: KIND[entry.kind].color }]} />
                      <View style={styles.flex}>
                        <T size="sm">{entry.text}</T>
                        <Row gap={6}><T size="xs" tone="soft">{whenOf(entry)} · {KIND[entry.kind].label}{entry.project ? ` · ${entry.project}` : ''}</T>{entry.sensitive && <Pill icon="lock">Private</Pill>}</Row>
                      </View>
                      <T size="xs" tone="soft" accessibilityLabel={`Fit ${Math.round(score * 100)} out of 100`}>{Math.round(score * 100)}</T>
                    </View>
                  ))}
                </View>
              )}
              <Note key={t.id} label="Your answer, in your own words" start={t.note} placeholder="The situation, what you did, what came of it" onSave={note(t.id)} />
              <Tick on={t.ready} onChange={(on) => change({ themeId: t.id, ready: on })} label={`I can answer this aloud: ${t.title}`}><T size="sm">I can answer this aloud</T></Tick>
            </Card>
          );
        })}
      </>}
    </Split>
  );
}

export default function Prepare() {
  const more = useMore();
  const router = useRouter();
  const params = useLocalSearchParams<{ job?: string }>();
  const { data: jobs, loading, error, reload } = useLoad(() => more.prepJobs());
  const [adding, setAdding] = useState(false);
  const open = (jobs ?? []).filter((j) => j.status !== 'closed');
  const picked = open.find((j) => j.id === params.job) ?? open.find((j) => j.status === 'interview') ?? open[0];
  return (
    <Screen title="Prepare" lede="Get ready for an interview with what you have really done. Pick a job: we show what it asks for and the entries in your log that answer it."
      action={<Row>{picked && open.length > 1 ? (
        <Drop icon="briefcase" hint="Which job" width={340} label={`${picked.title}${picked.company ? `, ${picked.company}` : ''}`.slice(0, 44)} menu={(close) => open.map((j) => (
          <MenuItem key={j.id} selected={j.id === picked.id} note={[j.company, STATUS[j.status] ?? j.status].filter(Boolean).join(' · ')} onPress={() => { close(); router.setParams({ job: j.id }); }}>{j.title}</MenuItem>
        ))} />
      ) : null}<Button quiet={!!picked} icon="plus" onPress={() => setAdding(true)}>Another job</Button></Row>}>
      {adding && <AddJob way="By link" role="" onClose={() => setAdding(false)} onWatch={() => setAdding(false)} onJob={(job) => { setAdding(false); router.setParams({ job: job.id }); reload(); }} />}
      {loading && !jobs ? <Notice loading>Loading your saved jobs.</Notice>
        : error && !jobs ? <Notice error={error} onRetry={reload} />
        : !picked ? <Notice icon="briefcase" title="Save a job first." action={<Button icon="link" onPress={() => setAdding(true)}>Add a job by link</Button>}>Preparation starts from a job you saved. Add one by its link and come back.</Notice>
        : <>
          <Pressable accessibilityRole="header"><Row gap={Spacing.two}><Icon name="briefcase" size={16} tone="soft" /><T bold>{picked.title}</T><T tone="soft">{picked.company}</T><Pill>{STATUS[picked.status] ?? picked.status}</Pill></Row></Pressable>
          <Themes key={picked.id} jobId={picked.id} />
        </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 3 },
  between: { justifyContent: 'space-between', gap: Spacing.two },
  note: { gap: Spacing.two },
  gap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two + 2, borderRadius: 12, padding: Spacing.two + 4 },
  proofs: { gap: Spacing.two },
  proof: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two + 2, borderWidth: 1, borderRadius: 12, padding: Spacing.two + 4 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
});
