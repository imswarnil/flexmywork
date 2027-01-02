// Setting a plan up: where you start from, the role, the day, the time you have. Then the plan we propose, which you can
// cut and change before it is kept (review.tsx).
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { formStyles } from '@/components/forms';
import { Icon } from '@/components/icon';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Field, Label, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { SITUATIONS, todayIso, usePlans, type Asked } from '@/data/journey';
import type { Situation } from '@/data/next';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';

import { Review, type Made } from './review';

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
  const [made, setMade] = useState<Made | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const names = [...missing.slice(0, 10).map((m) => m.name), ...learn.filter((n) => !missing.slice(0, 10).some((m) => m.name === n))];
  const pick = (name: string) => setLearn(learn.includes(name) ? learn.filter((n) => n !== name) : [...learn, name].slice(0, 6));
  const addOther = () => { const name = other.trim(); if (name && !learn.some((n) => n.toLowerCase() === name.toLowerCase())) setLearn([...learn, name].slice(0, 6)); setOther(''); };

  const propose = async () => {
    if (!situation) return setProblem('Pick where you are starting from.');
    setBusy(true); setProblem(null);
    try { setMade(await plans.draft({ situation, role: role.trim(), target, hours, learn })); }
    catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  if (made) return <Review made={made} onMade={setMade} ask={{ situation: made.draft.situation, role: role.trim(), target, hours, learn }} onDone={onDone} onCancel={() => setMade(null)} />;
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
  nowrap: { flexWrap: 'nowrap' },
  other: { width: 240, flexGrow: 0 },
});
