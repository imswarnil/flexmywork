// Your plan: built from your own log, your saved jobs and your dream roles, the same way every time.
// Each step says where it came from. A signed-in person's comes from the API (`GET plan`); a guest's
// is made up. The sample build also keeps the designed "Roadmap" picture: stages from today to the
// role, with a project to start at each. It is sample data and is not shown to a signed-in person.
import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { Icon, type IconName } from '@/components/icon';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Check, Label, Notice, Pill, Progress, Row, Screen, Segmented, Split, T, Tick, Warn, useWide } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useMore, type Plan, type StepKind } from '@/data/more';
import { ROADMAPS, type Stage } from '@/data/sample';
import { lineOf, useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

const TONES = [Brand.teal, Brand.orange, Brand.sun, '#7a3fb0'];

function StageCard({ stage, tone, n }: { stage: Stage; tone: string; n: number }) {
  const theme = useTheme();
  return (
    <Card style={styles.stage}>
      <View style={[styles.stripe, { backgroundColor: tone }]} />
      <Row style={styles.between}><Label>{stage.when}</Label><T size="xs" tone="soft">{stage.done} of {stage.steps.length} done</T></Row>
      <T size="lg" bold>{n}. {stage.title}</T>
      <T size="sm" tone="soft">{stage.why}</T>
      {stage.proof && <View style={[styles.proof, { borderColor: theme.line }]}><Icon name="edit-3" size={13} tone="soft" /><T size="sm" style={styles.flex}>From your log: {stage.proof}</T></View>}
      <Row>{stage.skills.map((s) => <Pill key={s} dot={tone}>{s}</Pill>)}</Row>
      {stage.project && (
        <View style={[styles.project, { backgroundColor: theme.background }]}>
          <Label>Project to start</Label>
          <T bold>{stage.project.name}</T>
          <T size="sm" tone="soft">{stage.project.what}</T>
          <Row>{stage.project.tech.map((t) => <Pill key={t}>{t}</Pill>)}</Row>
        </View>
      )}
      {stage.steps.map((s, i) => <Check key={s} done={i < stage.done}>{s}</Check>)}
    </Card>
  );
}

const STEP: Record<StepKind, { icon: IconName; name: string; go: Href; act: string }> = {
  goal: { icon: 'flag', name: 'Goal', go: { pathname: '/you', params: { view: 'account', field: 'targetRole' } }, act: 'Set it in your profile' },
  learn: { icon: 'book-open', name: 'Learn', go: '/skills', act: 'Open your skills' },
  refresh: { icon: 'rotate-cw', name: 'Refresh', go: '/log', act: 'Write an entry' },
  prove: { icon: 'edit-3', name: 'Show it', go: '/log', act: 'Write an entry' },
  log: { icon: 'clock', name: 'Log', go: '/log', act: 'Write an entry' },
  apply: { icon: 'send', name: 'Apply', go: '/jobs', act: 'Open your jobs' },
};
const short = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '');
const FROM = { profile: 'the role you want, from your profile', goal: 'your nearest goal', watch: 'your newest dream role', job: 'your newest saved job', '': '' };

function PlanView() {
  const theme = useTheme();
  const more = useMore();
  const { data, setData, loading, error, reload } = useLoad(() => more.plan());
  const [problem, setProblem] = useState<string | null>(null);
  if (loading && !data) return <Notice loading>Building your plan from your log.</Notice>;
  if (!data) return <Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} />;
  const plan: Plan = data;
  const tick = async (id: string, kind: StepKind, done: boolean) => {
    setProblem(null);
    setData({ ...plan, steps: plan.steps.map((s) => (s.id === id ? { ...s, done } : s)) });
    try { setData(await more.planStep(id, done)); track('plan_step_changed', { kind, done }); }
    catch (e) { setProblem(lineOf(e)); setData(plan); }
  };
  const done = plan.steps.filter((s) => s.done).length;
  const most = Math.max(1, ...plan.have.map((h) => h.count));
  return (
    <Split
      side={<>
        <Card>
          <Label>What your log shows</Label>
          {plan.have.length === 0 && <T size="sm" tone="soft">No skill has shown up in your log yet. Pick skills on an entry, or name the tools you used in its text.</T>}
          {plan.have.slice(0, 10).map((h) => (
            <View key={h.name} style={styles.have}>
              <Row style={styles.between}><Row gap={6}><SkillIcon name={h.name} icon={h.icon} size={15} /><T size="sm">{h.name}</T>{h.asked > 0 && <Icon name="target" size={12} color={Brand.orange} />}</Row><T size="xs" tone="soft">{h.count} {h.count === 1 ? 'entry' : 'entries'} · last {short(h.lastUsed)}</T></Row>
              <Progress value={h.count / most} color={h.asked > 0 ? Brand.orange : Brand.teal} />
            </View>
          ))}
          {plan.have.some((h) => h.asked > 0) && <Row gap={5}><Icon name="target" size={12} color={Brand.orange} /><T size="xs" tone="soft">asked for by a saved job or a dream role</T></Row>}
        </Card>
        <Card>
          <Label>Not in your log yet</Label>
          {plan.missing.length === 0 && <T size="sm" tone="soft">Nothing your jobs or dream roles ask for is missing from your log.</T>}
          {plan.missing.map((m) => (
            <Row key={m.name} style={styles.between}>
              <Row gap={6}><SkillIcon name={m.name} icon={m.icon} size={15} /><T size="sm">{m.name}</T></Row>
              <T size="xs" tone="soft">{[m.jobs ? `${m.jobs} ${m.jobs === 1 ? 'job' : 'jobs'}` : '', m.watches ? `${m.watches} dream ${m.watches === 1 ? 'role' : 'roles'}` : '', m.wantToLearn ? 'you want to learn it' : ''].filter(Boolean).join(' · ')}</T>
            </Row>
          ))}
        </Card>
        <Card>
          <Label>Built from</Label>
          <T size="sm" tone="soft">{plan.basis.entries} {plan.basis.entries === 1 ? 'entry' : 'entries'}{plan.basis.firstEntry ? `, ${short(plan.basis.firstEntry)} to ${short(plan.basis.lastEntry)}` : ''}, {plan.basis.jobs} saved {plan.basis.jobs === 1 ? 'job' : 'jobs'} and {plan.basis.watches} dream {plan.basis.watches === 1 ? 'role' : 'roles'}. Plain counting, nothing guessed: change any of them and the plan changes.</T>
        </Card>
      </>}>
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.flex}>
            <T size="xs" mono style={styles.dim}>{plan.goal.title ? 'Where you are heading' : 'No goal yet'}</T>
            <T size="xl" bold style={styles.white}>{plan.goal.title || 'Say what you want next'}</T>
            <T size="sm" style={styles.dim}>{plan.goal.title ? [plan.goal.company, `Taken from ${FROM[plan.goal.from] ?? 'what you saved'}`, plan.goal.from === 'goal' && plan.goal.target ? `by ${dateLabel(plan.goal.target)}` : '', plan.goal.from === 'goal' && plan.goal.steps?.total ? `${plan.goal.steps.done} of ${plan.goal.steps.total} of its own steps done` : ''].filter(Boolean).join(' · ') : 'Set the role you want in your profile, add a goal or a dream role, and the plan aims at it.'}</T>
          </View>
          <View style={styles.heroMeter}><T size="xxl" bold style={styles.white}>{done}<T size="lg" style={styles.dim}> of {plan.steps.length}</T></T><T size="xs" style={styles.dim}>steps done</T></View>
        </View>
        <View style={styles.track}><View style={[styles.trackFill, { width: `${plan.steps.length ? (done / plan.steps.length) * 100 : 0}%` }]} /></View>
      </View>
      {problem && <Warn>{problem}</Warn>}
      {plan.steps.length === 0 && <Notice icon="check-circle" title="Nothing to do right now.">Your log covers what your saved jobs and dream roles ask for. Save another job or add a dream role, and the plan grows.</Notice>}
      {plan.steps.map((s, i) => {
        const meta = STEP[s.kind] ?? STEP.log;
        return (
          <Card key={s.id} style={s.done && styles.doneStep}>
            <Tick on={s.done} onChange={(on) => tick(s.id, s.kind, on)} label={`${s.title}. Done`}>
              <Row gap={6}><Pill icon={meta.icon}>{meta.name}</Pill><T size="xs" tone="soft">Step {i + 1}</T>{s.done && s.doneAt !== '' && <T size="xs" tone="soft">· done {short(s.doneAt.slice(0, 10))}</T>}</Row>
              <T size="lg" bold style={s.done && { color: theme.textSecondary }}>{s.title}</T>
              <Row gap={6} style={styles.why}><Icon name="info" size={13} tone="soft" style={styles.whyIcon} /><T size="sm" tone="soft" style={styles.flex}>{s.reason}</T></Row>
              {!s.done && <Row><Link href={meta.go} asChild><Button quiet iconAfter="arrow-right">{meta.act}</Button></Link></Row>}
            </Tick>
          </Card>
        );
      })}
    </Split>
  );
}

const VIEWS = ['Your plan', 'Roadmap'] as const;
export default function PlanPage() {
  const isLive = useLive();
  const [view, setView] = useState<(typeof VIEWS)[number]>('Your plan');
  if (!isLive && view === 'Roadmap') return <Roadmap action={<Segmented options={VIEWS} value={view} onChange={setView} icons={{ 'Your plan': 'check-square', Roadmap: 'map' }} />} />;
  return (
    <Screen title="Your plan" lede="What to do next, worked out from your own log, your saved jobs and your dream roles. Every step says why it is there."
      action={isLive ? undefined : <Segmented options={VIEWS} value={view} onChange={setView} icons={{ 'Your plan': 'check-square', Roadmap: 'map' }} />}>
      <PlanView />
    </Screen>
  );
}

function Roadmap({ action }: { action: React.ReactNode }) {
  const theme = useTheme();
  const wide = useWide(1000);
  const goals = Object.keys(ROADMAPS);
  const [goal, setGoal] = useState(goals[0]);
  const map = ROADMAPS[goal];
  return (
    <Screen title="Career roadmap" lede="Say what you want to become. The path is drawn from what your log already shows to what the role asks for." action={action}>
      <Row><T size="sm" tone="soft">I want to become</T>{goals.map((g) => <Pill key={g} selected={goal === g} onPress={() => setGoal(g)}>{g}</Pill>)}</Row>

      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.flex}><T size="xs" mono style={styles.dim}>From</T><T size="xl" bold style={styles.white}>{map.from}</T></View>
          <Icon name="arrow-right" size={22} color={Brand.orange} />
          <View style={[styles.flex, styles.end]}><T size="xs" mono style={styles.dim}>To</T><T size="xl" bold style={styles.white}>{goal}</T></View>
        </View>
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: `${map.ready}%` }]} />
          {map.stages.map((s, i) => <View key={s.title} style={[styles.stop, { left: `${(i / (map.stages.length - 1)) * 100}%`, backgroundColor: (i / (map.stages.length - 1)) * 100 <= map.ready ? Brand.orange : '#3a3e47' }]} />)}
        </View>
        <Row style={styles.between}>{map.stages.map((s) => <T key={s.title} size="xs" style={styles.dim}>{s.when}</T>)}</Row>
        <Row gap={Spacing.five} style={styles.numbers}>
          <View><T size="xxl" bold style={styles.white}>{map.ready}%</T><T size="xs" style={styles.dim}>of the way, by your log</T></View>
          <View><T size="xxl" bold style={styles.white}>{map.months}</T><T size="xs" style={styles.dim}>months at an hour a day</T></View>
          <View><T size="xxl" bold style={styles.white}>{map.stages.filter((s) => s.project).length}</T><T size="xs" style={styles.dim}>projects to build</T></View>
        </Row>
      </View>

      <View>
        {map.stages.map((stage, i) => {
          const tone = TONES[i % TONES.length];
          const card = <StageCard stage={stage} tone={tone} n={i + 1} />;
          const rail = (
            <View style={styles.rail}>
              <View style={[styles.node, { backgroundColor: tone, borderColor: theme.background }]}><T size="sm" bold style={styles.white}>{i + 1}</T></View>
              <View style={[styles.line, { backgroundColor: theme.line }]} />
            </View>
          );
          return wide ? (
            <View key={stage.title} style={styles.step}>
              <View style={styles.half}>{i % 2 === 0 && card}</View>{rail}<View style={styles.half}>{i % 2 === 1 && card}</View>
            </View>
          ) : <View key={stage.title} style={styles.step}>{rail}<View style={styles.flex}>{card}</View></View>;
        })}
        <View style={styles.finish}>
          <View style={[styles.goal, { backgroundColor: theme.text }]}><Icon name="star" size={22} color={theme.background} /></View>
          <T size="lg" bold>{goal}</T>
          <T size="sm" tone="soft">With a log that shows every step you took to get here.</T>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  end: { alignItems: 'flex-end' },
  between: { justifyContent: 'space-between' },
  white: { color: '#fff' },
  dim: { color: 'rgba(255,255,255,0.6)' },
  have: { gap: 5 },
  heroMeter: { alignItems: 'flex-end' },
  doneStep: { opacity: 0.75 },
  why: { alignItems: 'flex-start', flexWrap: 'nowrap' },
  whyIcon: { marginTop: 3 },
  hero: { backgroundColor: '#14161a', borderRadius: 22, borderWidth: 1, borderColor: '#343943', padding: Spacing.four, gap: Spacing.three },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  track: { height: 8, borderRadius: 4, backgroundColor: '#2c3038', marginHorizontal: 8, marginTop: Spacing.two },
  trackFill: { height: 8, borderRadius: 4, backgroundColor: Brand.orange },
  stop: { position: 'absolute', top: -5, width: 18, height: 18, borderRadius: 9, marginLeft: -9, borderWidth: 3, borderColor: '#14161a' },
  numbers: { marginTop: Spacing.two },
  step: { flexDirection: 'row', gap: Spacing.three },
  half: { flex: 1, paddingBottom: Spacing.four },
  rail: { alignItems: 'center', width: 40 },
  node: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 4 },
  line: { flex: 1, width: 3, borderRadius: 2 },
  stage: { overflow: 'hidden', paddingTop: Spacing.three + 6, marginBottom: Spacing.four },
  stripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 5 },
  proof: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 10, padding: Spacing.two + 2, flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  project: { borderRadius: 12, padding: Spacing.three, gap: 6 },
  finish: { alignItems: 'center', gap: 4, paddingTop: Spacing.one },
  goal: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});

