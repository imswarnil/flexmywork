// A plan that is running: how far it is, what to do now, the whole way as a line with its parts and days, and what the
// jobs you follow ask for that is not in it yet.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField, dateLabel } from '@/components/date-field';
import { RemoveAsk } from '@/components/forms';
import { Icon } from '@/components/icon';
import { Drop, MenuItem } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Done, Field, Label, Meter, Row, Split, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { bare, daysTo, finished, lateSteps, nextUp, respread, usePlans, type Asked, type PlanGoal, type PlanStep } from '@/data/journey';
import type { GoalDraft } from '@/data/next';
import { useUpskill } from '@/data/upskill';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { StepRow } from './step';

export function PlanView({ goal: g, missing, onChanged, onRemoved }: { goal: PlanGoal; missing: Asked[]; onChanged: () => void; onRemoved: () => void }) {
  const theme = useTheme();
  const plans = usePlans(), upskill = useUpskill();
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [adding, setAdding] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [folded, setFolded] = useState<number[]>(() => (g.phases ?? []).flatMap((_, i) => { const own = g.steps.filter((s) => (s.phase ?? 0) === i); return own.length && own.every((s) => s.done) ? [i] : []; }));
  const phases = g.phases?.length ? g.phases : ['Steps'];
  const save = async (patch: GoalDraft, note?: string) => {
    setProblem(null); setSaid(null);
    try { await plans.save({ id: g.id, ...patch }); if (note) setSaid(note); onChanged(); return null; }
    catch (e) { const line = lineOf(e); setProblem(line); return line; }
  };
  const steps = (list: PlanStep[], note?: string) => save({ steps: list.map(bare) }, note);
  const tick = async (s: PlanStep, done: boolean) => {
    setProblem(null);
    try { await plans.tick(g.id, s.id, done); track('goal_step_changed', { done }); onChanged(); } catch (e) { setProblem(lineOf(e)); }
  };
  const inPhase = (i: number) => g.steps.filter((s) => (s.phase ?? 0) === i);
  const change = (s: PlanStep, patch: Partial<PlanStep>) => steps(g.steps.map((x) => (x.id === s.id ? { ...x, ...patch } : x)));
  const move = (s: PlanStep, by: -1 | 1) => {
    const own = inPhase(s.phase ?? 0), other = own[own.indexOf(s) + by];
    if (!other) return;
    const list = [...g.steps], a = list.indexOf(s), b = list.indexOf(other);
    // the days stay where they are in the line, and the steps change places
    list[a] = { ...other, due: s.due }; list[b] = { ...s, due: other.due };
    steps(list);
  };
  const add = async (phase: number) => {
    const words = text.trim();
    if (!words) return;
    const own = inPhase(phase), at = own.length ? g.steps.indexOf(own[own.length - 1]) + 1 : g.steps.length, list = g.steps.map(bare);
    if (!(await save({ steps: [...list.slice(0, at), { text: words, phase, due: own[own.length - 1]?.due || g.target }, ...list.slice(at)] as GoalDraft['steps'] }))) { setText(''); setAdding(null); }
  };
  const learn = async (m: Asked) => {
    setProblem(null);
    try { await upskill.save({ name: m.name, reasons: m.where.slice(0, 3).map((label) => ({ kind: 'job' as const, label })) }); setSaid(`${m.name} is on your Upskill page, with the jobs that ask for it.`); }
    catch (e) { setProblem(lineOf(e)); }
  };
  const late = lateSteps(g), now = nextUp(g), done = finished(g), left = g.target ? daysTo(g.target) : 0;
  const more = missing.filter((m) => !g.steps.some((s) => s.measure?.of?.toLowerCase() === m.name.toLowerCase()) && !g.skills.includes(m.name)).slice(0, 6);
  const setStatus = (status: 'open' | 'paused' | 'done') => { track('goal_status_changed', { status }); return save({ status }, status === 'done' ? 'Well done. This plan is finished.' : undefined); };

  return (
    <Split sideWidth={320} side={<>
      <Card>
        <Label>The day you chose</Label>
        <DateField value={g.target} onChange={(target) => { if (target && daysTo(target) > 0) save({ target, steps: respread(g, target).map(bare) }, 'The steps you have left are spread up to the new day.'); }} />
        <T size="xs" tone="soft">Change it and the steps you have left move with it.</T>
      </Card>
      {more.length > 0 && <Card>
        <Label>Asked for, not in your plan</Label>
        <T size="sm" tone="soft">From your saved jobs, the openings that fit you and your skills list. Your log does not show them.</T>
        {more.map((m) => (
          <Row key={m.name} style={styles.between}>
            <Row gap={Spacing.two} style={styles.shrink}><SkillIcon name={m.name} size={15} /><View style={styles.shrink}><T size="sm" bold>{m.name}</T><T size="xs" tone="soft" numberOfLines={1}>{m.where.length ? `${m.where.length} ${m.where.length === 1 ? 'job' : 'jobs'}: ${m.where[0]}` : 'You said you want to learn it'}</T></View></Row>
            <Button quiet icon="plus" label={`Add ${m.name} to Upskill`} onPress={() => learn(m)}>Learn</Button>
          </Row>
        ))}
      </Card>}
      <Card>
        <Label>This plan</Label>
        <T size="sm" tone="soft">{g.hours ? `${g.hours} hours a week. ` : ''}Counted steps fill in by themselves from your log, resumes, jobs and projects.</T>
        <RemoveAsk what="this plan" note="Your log, jobs and resumes stay." onRemove={async () => { try { await plans.remove(g.id); track('goal_removed'); onRemoved(); return null; } catch (e) { return lineOf(e); } }} />
      </Card>
    </>}>
      <Card>
        <View style={styles.top}>
          <Meter value={done} size={76} label={`${Math.round(done * 100)}% done`} />
          <View style={styles.title}>
            <T size="xl" bold accessibilityRole="header">{g.title}</T>
            <T tone="soft">{g.steps.filter((s) => s.done).length} of {g.steps.length} steps done. {g.status === 'done' ? 'Finished.' : g.status === 'paused' ? 'Paused.' : left > 0 ? `${left} ${left === 1 ? 'day' : 'days'} to ${dateLabel(g.target)}.` : 'The day has passed.'}</T>
          </View>
          <Drop hint="Where it stands" width={210} label={g.status === 'open' ? 'Running' : g.status === 'paused' ? 'Paused' : 'Finished'} menu={(close) => <>
            <MenuItem icon="play" selected={g.status === 'open'} onPress={() => { close(); setStatus('open'); }}>Running</MenuItem>
            <MenuItem icon="pause" selected={g.status === 'paused'} onPress={() => { close(); setStatus('paused'); }}>Paused</MenuItem>
            <MenuItem icon="check-circle" selected={g.status === 'done'} onPress={() => { close(); setStatus('done'); }}>Finished, I got there</MenuItem>
          </>} />
        </View>
        {problem && <Warn>{problem}</Warn>}
        {said && <Done>{said}</Done>}
      </Card>

      {g.status === 'open' && now.length > 0 && (
        <Card style={{ borderColor: theme.accent }}>
          <Row style={styles.between}>
            <Row gap={Spacing.two}><Icon name="zap" size={16} color={theme.accent} /><T size="lg" bold accessibilityRole="header">Do these now</T></Row>
            {late.length > 1 && <Button quiet icon="refresh-cw" onPress={() => steps(respread(g), 'The steps you have left are spread again from today.')}>{late.length} are late. Move the days</Button>}
          </Row>
          {now.map((s) => <StepRow key={s.id} step={s} brief onTick={(d) => tick(s, d)} />)}
        </Card>
      )}

      <Card>
        <T size="lg" bold accessibilityRole="header">The whole way</T>
        {phases.map((name, i) => {
          const own = inPhase(i), ready = own.filter((s) => s.done).length, all = own.length > 0 && ready === own.length, open = !folded.includes(i), days = own.map((s) => s.due).filter(Boolean).sort() as string[];
          const at = !all && phases.slice(0, i).every((_, k) => inPhase(k).every((s) => s.done));
          return (
            <View key={name} style={styles.phase}>
              <View style={styles.rail}>
                <View style={[styles.dot, { borderColor: all ? Brand.teal : at ? theme.accent : theme.line, backgroundColor: all ? Brand.teal : theme.backgroundElement }]}>{all ? <Icon name="check" size={13} color="#fff" /> : <T size="xs" bold>{i + 1}</T>}</View>
                {i < phases.length - 1 && <View style={[styles.line, { backgroundColor: all ? Brand.teal : theme.line }]} />}
              </View>
              <View style={styles.body}>
                <Row style={styles.between}>
                  <View style={styles.shrink}><T bold accessibilityRole="header">{name}</T><T size="xs" tone="soft">{ready} of {own.length} done{days.length ? ` · ${days[0] === days[days.length - 1] ? '' : `${dateLabel(days[0])} to `}${dateLabel(days[days.length - 1])}` : ''}</T></View>
                  <Button quiet icon={open ? 'chevron-up' : 'chevron-down'} label={`${open ? 'Hide' : 'Show'} the steps of ${name}`} onPress={() => setFolded(open ? [...folded, i] : folded.filter((x) => x !== i))}>{open ? 'Hide' : 'Show'}</Button>
                </Row>
                {open && own.map((s, n) => <StepRow key={s.id} step={s} first={n === 0} last={n === own.length - 1} onTick={(d) => tick(s, d)} onChange={(patch) => change(s, patch)} onMove={(by) => move(s, by)} onRemove={() => steps(g.steps.filter((x) => x.id !== s.id))} />)}
                {open && (adding === i
                  ? <Row style={styles.nowrap}><Field accessibilityLabel={`A new step in ${name}`} placeholder="What needs doing" value={text} onChangeText={setText} onSubmitEditing={() => add(i)} maxLength={200} autoFocus box={styles.shrinkGrow} /><Button onPress={() => add(i)} disabled={!text.trim()}>Add</Button><Button quiet onPress={() => { setAdding(null); setText(''); }}>Cancel</Button></Row>
                  : g.steps.length < 60 && <Row><Button quiet icon="plus" onPress={() => { setAdding(i); setText(''); }}>Add a step</Button></Row>)}
              </View>
            </View>
          );
        })}
      </Card>
    </Split>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.two },
  shrink: { flexShrink: 1, minWidth: 0 },
  shrinkGrow: { flex: 1, minWidth: 0 },
  nowrap: { flexWrap: 'nowrap' },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 240, gap: 2 },
  phase: { flexDirection: 'row', gap: Spacing.three },
  rail: { width: 28, alignItems: 'center' },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flexGrow: 1, marginVertical: Spacing.one, borderRadius: 1 },
  body: { flex: 1, minWidth: 0, paddingBottom: Spacing.four, gap: Spacing.one },
});
