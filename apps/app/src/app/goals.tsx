// Goals: what the person is working towards. Each has a line that names it, why it matters, a target
// date, steps to tick, the skills it needs, and the saved job or dream role it is for. The plan
// (Your plan) aims at the nearest open goal when the profile names no role. A signed-in person's
// goals are saved through the API; a guest changes the made-up ones, in memory.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DateField, dateLabel } from '@/components/date-field';
import { Choice, FormBar, RemoveAsk, formStyles, listOf } from '@/components/forms';
import { Icon, type IconName } from '@/components/icon';
import { Drop, IconButton, MenuItem } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Check, Field, Label, Notice, Pill, Progress, Row, Screen, Segmented, Split, T, Warn, useWide } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useMore } from '@/data/more';
import { GOAL_STATUS, GOAL_STATUS_NAME, useNext, type Goal, type GoalStatus } from '@/data/next';
import { lineOf, useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

const VIEWS = ['Open', 'All'] as const;
const STATUS_TONE: Record<GoalStatus, string> = { open: Brand.orange, paused: '#8b8f98', done: Brand.teal, dropped: '#8b8f98' };
const STATUS_ICON: Record<GoalStatus, IconName> = { open: 'target', paused: 'pause', done: 'check-circle', dropped: 'x-circle' };
const doneOf = (g: Goal) => g.steps.filter((s) => s.done).length;
const part = (g: Goal) => (g.steps.length ? doneOf(g) / g.steps.length : 0);
/** "3 months left", "12 days left", "the date has passed"; "" with no date. */
function left(target: string) {
  if (!target) return '';
  const end = target.length === 7 ? new Date(Number(target.slice(0, 4)), Number(target.slice(5, 7)), 0) : new Date(`${target}T00:00:00`);
  const days = Math.ceil((end.getTime() - Date.now()) / 86400000);
  if (!Number.isFinite(days)) return '';
  if (days < 0) return 'the date has passed';
  if (days === 0) return 'today';
  if (days < 60) return `${days} ${days === 1 ? 'day' : 'days'} left`;
  return `${Math.round(days / 30)} months left`;
}

type Linkable = { id: string; label: string };
type Draft = { title: string; why: string; target: string; status: GoalStatus; steps: { id?: string; text: string }[]; skills: string; jobId: string; watchId: string };
const draftOf = (g?: Goal): Draft => ({ title: g?.title ?? '', why: g?.why ?? '', target: g?.target ?? '', status: g?.status ?? 'open', steps: g?.steps.map((s) => ({ id: s.id, text: s.text })) ?? [{ text: '' }], skills: (g?.skills ?? []).join(', '), jobId: g?.jobId ?? '', watchId: g?.watchId ?? '' });

function GoalForm({ goal, jobs, watches, onSave, onCancel }: { goal?: Goal; jobs: Linkable[]; watches: Linkable[]; onSave: (d: Draft) => Promise<string | null>; onCancel: () => void }) {
  const live = useLive();
  const [f, setF] = useState(() => draftOf(goal));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setF((now) => ({ ...now, ...patch }));
  const save = async () => {
    if (!f.title.trim()) return setProblem('Say what the goal is, in one line.');
    setSaving(true); setProblem(null);
    const said = await onSave(f);
    if (said) { setProblem(said); setSaving(false); }
  };
  return (
    <Card>
      <Label>{goal ? 'Change this goal' : 'A new goal'}</Label>
      <Field label="The goal, in one line" value={f.title} onChangeText={(title) => set({ title })} maxLength={120} placeholder="Like: Move to a staff engineer role" autoFocus={!goal} />
      <Field label="Why it matters to you" tall value={f.why} onChangeText={(why) => set({ why })} maxLength={1000} placeholder="A few plain sentences, for the day you wonder why you started" />
      <View style={formStyles.grid}>
        <DateField label="Target date" value={f.target} onChange={(target) => set({ target })} box={formStyles.third} placeholder="No date" emptyLabel="No date" />
        <Field label="Skills it needs, separated by commas" value={f.skills} onChangeText={(skills) => set({ skills })} box={formStyles.half} hint="Each one is also added to your skills." />
      </View>
      {goal && <Choice label="Where it stands" options={GOAL_STATUS} names={(s) => GOAL_STATUS_NAME[s]} value={f.status} onChange={(status) => set({ status: status || 'open' })} />}
      <View style={styles.steps}>
        <T size="xs" tone="soft">Steps ({f.steps.filter((s) => s.text.trim()).length} of 20)</T>
        {f.steps.map((s, i) => (
          <Row key={i} style={styles.nowrap}>
            <T size="sm" tone="soft" style={styles.num}>{i + 1}</T>
            <Field accessibilityLabel={`Step ${i + 1}`} value={s.text} onChangeText={(text) => set({ steps: f.steps.map((x, k) => (k === i ? { ...x, text } : x)) })} maxLength={200} placeholder="One thing to do" box={styles.flex} />
            <IconButton icon="trash-2" size={32} label={`Remove step ${i + 1}`} onPress={() => set({ steps: f.steps.filter((_, k) => k !== i) })} />
          </Row>
        ))}
        {f.steps.length < 20 && <Row><Pill icon="plus" onPress={() => set({ steps: [...f.steps, { text: '' }] })}>Add a step</Pill></Row>}
      </View>
      <View style={styles.steps}>
        <T size="xs" tone="soft">What it is for (optional)</T>
        <Row>
          <Drop icon="briefcase" hint="A saved job" width={300} label={jobs.find((j) => j.id === f.jobId)?.label ?? 'No saved job'} menu={(close) => <>
            <MenuItem selected={!f.jobId} onPress={() => { set({ jobId: '' }); close(); }}>No saved job</MenuItem>
            {jobs.map((j) => <MenuItem key={j.id} selected={f.jobId === j.id} onPress={() => { set({ jobId: j.id }); close(); }}>{j.label}</MenuItem>)}
            {jobs.length === 0 && <T size="xs" tone="soft" style={styles.menuNote}>You have no saved jobs yet. Save one in Jobs.</T>}
          </>} />
          <Drop icon="star" hint="A dream role" width={300} label={watches.find((w) => w.id === f.watchId)?.label ?? 'No dream role'} menu={(close) => <>
            <MenuItem selected={!f.watchId} onPress={() => { set({ watchId: '' }); close(); }}>No dream role</MenuItem>
            {watches.map((w) => <MenuItem key={w.id} selected={f.watchId === w.id} onPress={() => { set({ watchId: w.id }); close(); }}>{w.label}</MenuItem>)}
            {watches.length === 0 && <T size="xs" tone="soft" style={styles.menuNote}>You have no dream roles yet. Add one in Dream roles.</T>}
          </>} />
        </Row>
      </View>
      <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel={goal ? 'Save' : 'Add goal'} note={!live ? <T size="xs" tone="soft">Guest mode: kept until the page is reloaded.</T> : undefined} />
    </Card>
  );
}

export default function Goals() {
  const theme = useTheme();
  const router = useRouter();
  const next = useNext();
  const more = useMore();
  const { data, setData, loading, error, reload } = useLoad(() => next.goals());
  const links = useLoad(async () => {
    const [jobs, w] = await Promise.all([more.prepJobs().catch(() => []), more.watches().catch(() => ({ watches: [] }))]);
    return { jobs: jobs.map((j) => ({ id: j.id, label: [j.title, j.company].filter(Boolean).join(', ') })), watches: w.watches.map((x) => ({ id: x.id, label: [x.titles[0], x.company].filter(Boolean).join(', ') })) };
  });
  const plan = useLoad(() => more.plan());
  const wide = useWide();
  const [view, setView] = useState<(typeof VIEWS)[number]>('Open');
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState<null | 'new' | 'edit'>(null);
  const [step, setStep] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const goals = data ?? [];
  const jobs = links.data?.jobs ?? [], watches = links.data?.watches ?? [];
  const shown = view === 'Open' ? goals.filter((g) => g.status === 'open') : goals;
  // On a wide window a goal is always open beside the list. On a phone the list comes first, and a goal opens on its own.
  const one = form === 'new' ? undefined : shown.find((g) => g.id === open) ?? (wide ? shown[0] : undefined);
  const put = (g: Goal) => { setData(goals.some((x) => x.id === g.id) ? goals.map((x) => (x.id === g.id ? g : x)) : [g, ...goals]); plan.reload(); };
  const act = async (run: () => Promise<Goal>) => { setProblem(null); try { put(await run()); return true; } catch (e) { setProblem(lineOf(e)); return false; } };

  const save = async (d: Draft) => {
    const steps = d.steps.map((s) => ({ id: s.id, text: s.text.trim() })).filter((s) => s.text).slice(0, 20);
    try {
      const g = await next.saveGoal({ id: form === 'edit' ? one?.id : undefined, title: d.title.trim(), why: d.why.trim(), target: d.target, status: form === 'edit' ? d.status : undefined, steps, skills: listOf(d.skills).slice(0, 10), jobId: d.jobId, watchId: d.watchId });
      put(g); setOpen(g.id); if (g.status !== 'open') setView('All');
      track('goal_saved', { is_new: form === 'new', steps: g.steps.length, with_date: !!g.target, linked: g.jobId ? 'job' : g.watchId ? 'watch' : 'none' });
      setForm(null);
      return null;
    } catch (e) { return lineOf(e); }
  };
  const tick = (g: Goal, stepId: string, done: boolean) => act(async () => { const out = await next.tickStep(g.id, stepId, done); track('goal_step_changed', { done }); return out; });
  const setStatus = (g: Goal, status: GoalStatus) => act(async () => { const out = await next.saveGoal({ id: g.id, status }); track('goal_status_changed', { status }); if (status !== 'open') setView('All'); return out; });
  const addStep = async (g: Goal) => {
    const text = step.trim();
    if (!text) return;
    if (await act(() => next.saveGoal({ id: g.id, steps: [...g.steps.map((s) => ({ id: s.id, text: s.text })), { text }] }))) setStep('');
  };
  const remove = async (g: Goal) => { try { await next.removeGoal(g.id); setData(goals.filter((x) => x.id !== g.id)); setOpen(null); plan.reload(); track('goal_removed'); return null; } catch (e) { return lineOf(e); } };

  const aim = plan.data?.goal;
  const aimed = !!one && aim?.from === 'goal' && aim.goalId === one.id;
  const begin = <Button icon="plus" onPress={() => setForm('new')}>New goal</Button>;

  return (
    <Screen title="Goals" lede="What you are working towards: a date, the steps, and what it is for. Your plan aims at the nearest one." action={form ? undefined : begin}>
      {loading && !data ? <Notice loading>Loading your goals.</Notice> : error && !data ? <Notice error={error} onRetry={reload} /> : form === 'new' ? (
        <GoalForm jobs={jobs} watches={watches} onSave={save} onCancel={() => setForm(null)} />
      ) : goals.length === 0 ? (
        <Notice flexa="happy" icon="target" title="No goals yet." action={begin}>Start with one thing you want in the next six months. Give it a date and a few steps, and tick them off as you go.</Notice>
      ) : (
        <Split sideWidth={340}
          side={!wide && one ? null : <>
            <Segmented options={VIEWS} value={view} onChange={(v) => { setView(v); setForm(null); }} />
            {shown.map((g) => (
              <Pressable key={g.id} onPress={() => { setOpen(g.id); setForm(null); }} accessibilityRole="button" accessibilityState={{ selected: g.id === one?.id }} accessibilityLabel={`Open the goal ${g.title}`}>
                <Card style={g.id === one?.id && { borderColor: theme.text }}>
                  <Row style={styles.between}><Pill dot={STATUS_TONE[g.status]}>{GOAL_STATUS_NAME[g.status]}</Pill><T size="xs" tone="soft">{g.target ? dateLabel(g.target) : 'No date'}</T></Row>
                  <T bold>{g.title}</T>
                  <Progress value={part(g)} color={STATUS_TONE[g.status]} />
                  <T size="xs" tone="soft">{g.steps.length ? `${doneOf(g)} of ${g.steps.length} ${g.steps.length === 1 ? 'step' : 'steps'}` : 'No steps yet'}{g.target && g.status === 'open' ? ` · ${left(g.target)}` : ''}</T>
                </Card>
              </Pressable>
            ))}
            {shown.length === 0 && <Notice icon="inbox" title="No open goals." action={<Button quiet onPress={() => setView('All')}>Show every goal</Button>} />}
          </>}>
          {!wide && one && <Row><Button quiet icon="arrow-left" onPress={() => { setOpen(null); setForm(null); }}>All goals</Button></Row>}
          {problem && <Warn>{problem}</Warn>}
          {one && form === 'edit' && <GoalForm key={one.id} goal={one} jobs={jobs} watches={watches} onSave={save} onCancel={() => setForm(null)} />}
          {one && form !== 'edit' && <>
            <Card>
              <Row style={styles.between}>
                <Row gap={Spacing.three} style={styles.head}>
                  <View style={[styles.badge, { backgroundColor: STATUS_TONE[one.status] }]}><Icon name={STATUS_ICON[one.status]} size={20} color="#fff" /></View>
                  <View style={styles.flex}><Label>Goal</Label><T size="xl" bold>{one.title}</T></View>
                </Row>
                <Row>
                  <Drop hint="Where it stands" width={200} label={GOAL_STATUS_NAME[one.status]} menu={(close) => GOAL_STATUS.map((s) => <MenuItem key={s} icon={STATUS_ICON[s]} selected={one.status === s} onPress={() => { close(); if (s !== one.status) setStatus(one, s); }}>{GOAL_STATUS_NAME[s]}</MenuItem>)} />
                  <Button quiet icon="edit-2" onPress={() => setForm('edit')}>Edit</Button>
                </Row>
              </Row>
              {one.why !== '' ? <T tone="soft">{one.why}</T> : <T size="sm" tone="soft">No reason written yet. Edit the goal to say why it matters.</T>}
              <Row gap={Spacing.three}>
                <Row gap={6}><Icon name="calendar" size={14} tone="soft" /><T size="sm">{one.target ? dateLabel(one.target) : 'No target date'}</T>{one.target !== '' && one.status === 'open' && <T size="sm" tone="soft">{left(one.target)}</T>}</Row>
                {one.jobId && <Pill icon="briefcase" onPress={() => router.navigate('/jobs')}>{jobs.find((j) => j.id === one.jobId)?.label ?? 'A saved job'}</Pill>}
                {one.watchId && <Pill icon="star" onPress={() => router.navigate('/dream')}>{watches.find((w) => w.id === one.watchId)?.label ?? 'A dream role'}</Pill>}
              </Row>
            </Card>
            <Card>
              <Row style={styles.between}><Label>Steps</Label><T size="sm" tone="soft">{doneOf(one)} of {one.steps.length} done</T></Row>
              {one.steps.length > 0 && <Progress value={part(one)} color={Brand.teal} />}
              {one.steps.length === 0 && <T size="sm" tone="soft">No steps yet. Add the first one below.</T>}
              {one.steps.map((s) => (
                <Pressable key={s.id} onPress={() => tick(one, s.id, !s.done)} accessibilityRole="checkbox" accessibilityState={{ checked: s.done }} accessibilityLabel={s.text}>
                  <Check done={s.done}>{s.text}{s.done && s.doneAt ? <T size="xs" tone="soft">{`  ${dateLabel(s.doneAt.slice(0, 10))}`}</T> : null}</Check>
                </Pressable>
              ))}
              {one.steps.length < 20 && (
                <Row style={styles.nowrap}>
                  <Field accessibilityLabel="New step" placeholder="Add a step" value={step} onChangeText={setStep} onSubmitEditing={() => addStep(one)} maxLength={200} box={styles.flex} />
                  <Button quiet icon="plus" onPress={() => addStep(one)} disabled={!step.trim()}>Add</Button>
                </Row>
              )}
            </Card>
            <View style={styles.pair}>
              <Card style={styles.grow}>
                <Label>Skills it needs</Label>
                {one.skills.length ? <Row gap={6}>{one.skills.map((s) => <Pill key={s} lead={<SkillIcon name={s} size={12} />}>{s}</Pill>)}</Row> : <T size="sm" tone="soft">None listed. Edit the goal to add them.</T>}
                <Row><Button quiet icon="zap" onPress={() => router.navigate('/skills')}>Open your skills</Button></Row>
              </Card>
              <Card style={styles.grow}>
                <Row gap={6}><Icon name="map" size={14} tone="soft" /><Label>In your plan</Label></Row>
                <T size="sm" tone="soft">{aimed ? 'Your plan aims at this goal now.' : aim?.from === 'profile' ? `Your plan aims at the role in your profile first: ${aim.title}. With no role there, it aims at your nearest open goal.` : aim?.from === 'goal' ? `Your plan aims at your nearest open goal: ${aim.title}.` : 'Your plan aims at your nearest open goal when your profile names no role.'}</T>
                <Row><Button quiet icon="arrow-right" onPress={() => router.navigate('/roadmap')}>Open your plan</Button></Row>
              </Card>
            </View>
            <Card><RemoveAsk key={one.id} what={`the goal ${one.title}`} onRemove={() => remove(one)} /></Card>
          </>}
        </Split>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  head: { flex: 1, minWidth: 200, flexWrap: 'nowrap' },
  nowrap: { flexWrap: 'nowrap' },
  num: { width: 18, textAlign: 'right' },
  steps: { gap: Spacing.two },
  menuNote: { padding: Spacing.two + 2 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, alignItems: 'stretch' },
  grow: { flexGrow: 1, flexBasis: 280 },
});
