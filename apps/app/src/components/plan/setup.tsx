// Setting a plan up: where you start from, the role, the day, the time you have. Then the plan we propose, which you can
// cut and change before it is kept. Nothing is saved until "Start this plan".
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { DateField, dateLabel } from '@/components/date-field';
import { FormBar, formStyles } from '@/components/forms';
import { Icon } from '@/components/icon';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Field, Label, Pill, Row, T, Tick, Warn } from '@/components/ui';
import { FirstTime, Spent, useWriting } from '@/components/writer/improve';
import { Spacing } from '@/constants/theme';
import { SITUATIONS, todayIso, usePlans, type Asked, type Basis, type Draft } from '@/data/journey';
import type { Situation } from '@/data/next';
import { lineOf } from '@/data/use-load';
import { saidYes, useWriter } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

const HOURS = [3, 6, 10, 20] as const;

export function Setup({ missing, role: start, onDone, onCancel }: { missing: Asked[]; role: string; onDone: (id: string) => void; onCancel?: () => void }) {
  const theme = useTheme();
  const plans = usePlans();
  const [situation, setSituation] = useState<Situation | ''>('');
  const [role, setRole] = useState(start);
  const [target, setTarget] = useState('');
  const [hours, setHours] = useState<number>(6);
  const [learn, setLearn] = useState<string[]>([]);
  const [other, setOther] = useState('');
  const [made, setMade] = useState<{ draft: Draft; basis: Basis } | null>(null);
  const [off, setOff] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const names = [...missing.slice(0, 10).map((m) => m.name), ...learn.filter((n) => !missing.slice(0, 10).some((m) => m.name === n))];
  // The same plan, with reasons for this person and a few steps of their own (data/writer.ts).
  const writer = useWriter(), mine = useWriting('roadmap');
  const [okay, setOkay] = useState(saidYes), [first, setFirst] = useState(false), [fitted, setFitted] = useState(false);
  const fit = async () => {
    const got = await mine.run({ situation, role: role.trim(), target, hours, learn });
    if (got) { setMade({ draft: got.draft, basis: got.basis }); setOff([]); setFitted(true); track('writing_taken', { task: 'roadmap' }); }
  };
  const pick = (name: string) => setLearn(learn.includes(name) ? learn.filter((n) => n !== name) : [...learn, name].slice(0, 6));
  const addOther = () => { const name = other.trim(); if (name && !learn.some((n) => n.toLowerCase() === name.toLowerCase())) setLearn([...learn, name].slice(0, 6)); setOther(''); };

  const propose = async () => {
    if (!situation) return setProblem('Pick where you are starting from.');
    setBusy(true); setProblem(null);
    try { setMade(await plans.draft({ situation, role: role.trim(), target, hours, learn })); setOff([]); setFitted(false); }
    catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  const save = async () => {
    if (!made) return;
    setBusy(true); setProblem(null);
    const steps = made.draft.steps.filter((_, i) => !off.includes(i));
    try {
      const g = await plans.save({ ...made.draft, steps });
      track('goal_saved', { is_new: true, steps: steps.length, with_date: true, linked: 'none' });
      onDone(g.id);
    } catch (e) { setProblem(lineOf(e)); setBusy(false); }
  };

  if (made) {
    const { draft, basis } = made;
    return (
      <Card>
        <Label>Your plan, before you start it</Label>
        <T size="xl" bold accessibilityRole="header">{draft.title}</T>
        <T tone="soft">{draft.steps.length - off.length} steps up to {dateLabel(draft.target)}. Untick what is not for you. You can change words, days and order later.</T>
        <View style={[styles.basis, { backgroundColor: theme.backgroundSelected }]}>
          <Icon name="info" size={15} tone="soft" />
          <T size="sm" tone="soft" style={styles.flex}>
            Made from {basis.entries} log {basis.entries === 1 ? 'entry' : 'entries'}, {basis.jobs} saved {basis.jobs === 1 ? 'job' : 'jobs'} and {basis.openings} {basis.openings === 1 ? 'opening' : 'openings'} that fit you.
            {draft.skills.length > 0 ? ` In ${draft.hours} hours a week we planned ${draft.skills.length} ${draft.skills.length === 1 ? 'skill' : 'skills'}, counting about ${basis.hoursASkill} hours for each.` : ''}
            {basis.later.length > 0 ? ` For later: ${basis.later.join(', ')}.` : ''}
            {basis.jobs + basis.openings === 0 ? ' Save a few real postings first and we can name the skills they ask for.' : ''}
          </T>
        </View>
        {writer.on && (first && !okay
          ? <FirstTime onYes={() => { setOkay(true); fit(); }}><Button quiet onPress={() => setFirst(false)}>Not now</Button></FirstTime>
          : <View style={styles.set}>
            <Row><Button quiet icon="feather" disabled={mine.busy || busy || fitted} onPress={() => { if (okay) fit(); else setFirst(true); }}>{mine.busy ? 'Reading your log.' : fitted ? 'Made for you' : 'Fit it to me'}</Button></Row>
            <T size="xs" tone="soft">{mine.busy ? 'This takes up to twenty seconds.' : fitted ? 'Reasons and extra steps now come from your own entries. Check them before you start.' : `Adds reasons from your log and a few steps this list misses. Uses about 15 to ${writer.costs.roadmap ?? 32} credits.`}</T>
            {fitted && mine.out && <Spent used={mine.out.credits} />}
            {mine.problem && <><Warn>{mine.problem}</Warn><SeePro when={mine.problem} /></>}
          </View>)}
        {draft.phases.map((name, phase) => (
          <View key={name} style={styles.phase}>
            <T bold>{phase + 1}. {name}</T>
            {draft.steps.map((s, i) => s.phase !== phase ? null : (
              <Tick key={i} on={!off.includes(i)} onChange={(on) => setOff(on ? off.filter((x) => x !== i) : [...off, i])} label={s.text}>
                <View style={styles.flex}><T size="sm" tone={off.includes(i) ? 'soft' : 'text'}>{s.text}</T><T size="xs" tone="soft">by {dateLabel(s.due)}{s.note ? `. ${s.note}` : ''}</T></View>
              </Tick>
            ))}
          </View>
        ))}
        <FormBar onSave={save} onCancel={() => setMade(null)} saving={busy} problem={problem} saveLabel="Start this plan" />
      </Card>
    );
  }
  return (
    <Card>
      <Label>Make a plan</Label>
      <T size="xl" bold accessibilityRole="header">Where are you starting from?</T>
      <View style={styles.grid} role="radiogroup" aria-label="Where you are starting from">
        {SITUATIONS.map((s) => {
          const on = s.id === situation;
          return (
            <Pressable key={s.id} onPress={() => { setSituation(s.id); setProblem(null); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.choice, { borderColor: on ? theme.text : theme.line, backgroundColor: on || hovered ? theme.backgroundSelected : theme.background }]}>
              <Icon name={s.icon} size={18} color={on ? theme.accent : undefined} tone="soft" />
              <View style={styles.flex}><T size="sm" bold>{s.name}</T><T size="xs" tone="soft">{s.line}</T></View>
            </Pressable>
          );
        })}
      </View>
      <View style={formStyles.grid}>
        <Field label="The role you want" value={role} onChangeText={setRole} maxLength={120} placeholder="Backend engineer" box={formStyles.half} />
        <DateField label="By when" value={target} onChange={(v) => setTarget(v && v <= todayIso() ? '' : v)} placeholder="We suggest a day" emptyLabel="Suggest one" box={formStyles.half} />
      </View>
      <View style={styles.set}>
        <T size="sm" bold>Time you can give it each week</T>
        <Row>{HOURS.map((h) => <Pill key={h} selected={hours === h} onPress={() => setHours(h)}>{h === 20 ? '20 hours or more' : `${h} hours`}</Pill>)}</Row>
      </View>
      <View style={styles.set}>
        <T size="sm" bold>Skills to work on (up to 6)</T>
        <T size="xs" tone="soft">{missing.length ? 'These are asked for in your saved jobs and openings, and your log does not show them yet. Pick none and we choose the most asked.' : 'Name the ones you know you need, or leave it. Saved jobs would let us suggest some.'}</T>
        <Row>{names.map((n) => <Pill key={n} selected={learn.includes(n)} onPress={() => pick(n)} lead={<SkillIcon name={n} size={13} />}>{n}</Pill>)}</Row>
        <Row style={styles.nowrap}><Field accessibilityLabel="Another skill" placeholder="Another skill" value={other} onChangeText={setOther} onSubmitEditing={addOther} maxLength={40} box={styles.other} /><Button quiet icon="plus" onPress={addOther} disabled={!other.trim()}>Add</Button></Row>
      </View>
      {problem && <Warn>{problem}</Warn>}
      <Row><Button iconAfter="arrow-right" onPress={propose} disabled={busy}>{busy ? 'Making it.' : 'Show me the plan'}</Button>{onCancel && <Button quiet onPress={onCancel}>Cancel</Button>}</Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: { flexGrow: 1, flexBasis: 230, flexDirection: 'row', gap: Spacing.two + 4, alignItems: 'center', borderWidth: 1, borderRadius: 12, padding: Spacing.three },
  set: { gap: Spacing.two },
  basis: { flexDirection: 'row', gap: Spacing.two, borderRadius: 12, padding: Spacing.two + 4 },
  phase: { gap: Spacing.two, paddingTop: Spacing.two },
  nowrap: { flexWrap: 'nowrap' },
  other: { width: 240, flexGrow: 0 },
});
