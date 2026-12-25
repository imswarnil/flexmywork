// Goals: a skill to learn, a certificate to earn, a company to aim for or a role to reach. Each has
// a date and steps, and progress is the steps done. Sample data; nothing is saved.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Check, Field, Label, Pill, Progress, Row, Screen, Split, Stat, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { GOALS, GOAL_TYPES, type Goal } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

const TONE: Record<Goal['type'], string> = { 'Learn a skill': Brand.teal, 'Earn a certificate': Brand.sun, 'Target a company': Brand.orange, 'Reach a role': '#7a3fb0' };
const HINT: Record<Goal['type'], string> = { 'Learn a skill': 'The skill, like "Go"', 'Earn a certificate': 'The certificate, like "Cloud architect, associate"', 'Target a company': 'The company you want to work at', 'Reach a role': 'The role, like "Senior backend engineer"' };
const done = (g: Goal) => g.steps.filter((s) => s.done).length;
const part = (g: Goal) => (g.steps.length ? done(g) / g.steps.length : 0);

export default function Goals() {
  const theme = useTheme();
  const [goals, setGoals] = useState(GOALS);
  const [open, setOpen] = useState<string | null>(GOALS[0].id);
  const [type, setType] = useState<Goal['type']>('Learn a skill');
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [steps, setSteps] = useState('');
  const one = goals.find((g) => g.id === open);
  const tick = (id: string, i: number) => setGoals(goals.map((g) => (g.id === id ? { ...g, steps: g.steps.map((s, k) => (k === i ? { ...s, done: !s.done } : s)) } : g)));
  const save = () => {
    if (!title.trim()) return;
    const id = `g${goals.length + 1}`;
    setGoals([{ id, type, title: title.trim(), due: due.trim() || 'No date yet', why: 'A goal you set yourself.', steps: steps.split('\n').map((s) => s.trim()).filter(Boolean).map((text) => ({ text, done: false })) }, ...goals]);
    setTitle(''); setDue(''); setSteps(''); setOpen(id);
  };
  const reached = goals.filter((g) => part(g) === 1).length;
  const best = [...goals].sort((a, b) => part(b) - part(a))[0] as Goal | undefined;

  return (
    <Screen title="Goals" lede="Pick what you are working towards. Each goal has a date and steps, and your log shows the proof." action={<Button onPress={() => setOpen(null)}>New goal</Button>}>
      <Row gap={Spacing.three}>
        <Stat label="Goals" value={`${goals.length}`} note={`${reached} reached`} />
        <Stat label="Steps done" value={`${goals.reduce((n, g) => n + done(g), 0)} of ${goals.reduce((n, g) => n + g.steps.length, 0)}`} />
        <Stat label="Furthest along" value={best ? `${Math.round(part(best) * 100)}%` : 'None'} note={best?.title} />
      </Row>
      <Split sideWidth={360}
        side={<>
          {goals.map((g) => (
            <Pressable key={g.id} onPress={() => setOpen(g.id)} accessibilityRole="button" accessibilityLabel={`Open goal ${g.title}`}>
              <Card style={g.id === open && { borderColor: theme.text }}>
                <Row style={styles.between}><Pill dot={TONE[g.type]}>{g.type}</Pill><T size="xs" tone="soft">by {g.due}</T></Row>
                <T bold>{g.title}</T>
                <Progress value={part(g)} color={TONE[g.type]} />
                <T size="xs" tone="soft">{done(g)} of {g.steps.length} steps</T>
              </Card>
            </Pressable>
          ))}
        </>}>
        {one ? (
          <Card>
            <Row style={styles.between}><Pill dot={TONE[one.type]}>{one.type}</Pill><Row><Button quiet>Change date</Button><Button quiet onPress={() => { setGoals(goals.filter((g) => g.id !== one.id)); setOpen(null); }}>Remove</Button></Row></Row>
            <T size="xl" bold>{one.title}</T>
            <T size="sm" tone="soft">{one.why}</T>
            <Row style={styles.between}><T size="sm">Target date: <T size="sm" bold>{one.due}</T></T><T size="sm" bold>{Math.round(part(one) * 100)}%</T></Row>
            <Progress value={part(one)} color={TONE[one.type]} />
            <Label>Steps</Label>
            {one.steps.length === 0 && <T size="sm" tone="soft">No steps yet.</T>}
            {one.steps.map((s, i) => (
              <Pressable key={s.text} onPress={() => tick(one.id, i)} accessibilityRole="checkbox" accessibilityState={{ checked: s.done }}><Check done={s.done}>{s.text}</Check></Pressable>
            ))}
            <T size="xs" tone="soft">Tick a step when it is done, then write a line about it in your log. That entry is the proof a resume can use.</T>
          </Card>
        ) : (
          <Card>
            <Label>New goal</Label>
            <T size="sm" tone="soft">What kind of goal is it?</T>
            <Row>{GOAL_TYPES.map((t) => <Pill key={t} dot={TONE[t]} selected={type === t} onPress={() => setType(t)}>{t}</Pill>)}</Row>
            <View style={styles.form}>
              <Field label="Goal" value={title} onChangeText={setTitle} placeholder={HINT[type]} box={styles.wide} />
              <Field label="Target date" value={due} onChangeText={setDue} placeholder="Like: 30 Jun 2027" box={styles.date} />
            </View>
            <Field label="Steps, one per line" tall value={steps} onChangeText={setSteps} placeholder={'First step\nSecond step'} />
            <Row><Button onPress={save}>Save goal</Button>{goals.length > 0 && <Button quiet onPress={() => setOpen(goals[0].id)}>Cancel</Button>}<T size="xs" tone="soft">Sample screen: kept until the page is reloaded.</T></Row>
          </Card>
        )}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.three },
  form: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  wide: { flexGrow: 1, flexBasis: 260 },
  date: { flexGrow: 1, flexBasis: 160, maxWidth: 240 },
});
