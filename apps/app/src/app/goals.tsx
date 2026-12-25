// Goals, in four kinds: a job switch, a target company, a certification, a new skill. Each kind has
// its own fields. Every goal shows its steps, its target date, what in the log supports it and what
// is still missing. A new goal starts by picking the kind. Sample data; nothing is saved.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Drop, MenuItem } from '@/components/popover';
import { Button, Card, Check, Field, Label, Pill, Progress, Row, Screen, Segmented, Split, Stat, T, useView , soonInLive } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { GOALS, GOAL_KINDS, KIND, shortDay, type Goal, type GoalKind } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** What each kind asks for. The first field is the goal's name. */
const KINDS: Record<GoalKind, { icon: IconName; tone: string; what: string; date: string; fields: [string, string][]; steps: string[] }> = {
  'Job switch': { icon: 'send', tone: Brand.orange, what: 'Move to a new role. Track the resume, the applications and the interviews.', date: 'Ready to move by',
    fields: [['Role you want', 'Like: Staff Engineer, Platform'], ['Where', 'A city, or remote'], ['Kind of company', 'Size, field, what the team does'], ['Notice period', 'Like: 2 months']],
    steps: ['Bring the general resume up to date from the log', 'Tailor a resume for the role', 'Save five jobs that match', 'Apply to three of them', 'Practise the likely interview questions', 'First interview'] },
  'Target company': { icon: 'target', tone: '#7a3fb0', what: 'One company you want to work at. See how ready your log makes you and close the gap.', date: 'Apply by',
    fields: [['Company', 'The company you want to work at'], ['Role there', 'The job you would apply for'], ['Why this company', 'One line, in your own words'], ['Someone you know there', 'A name, or nobody yet']],
    steps: ['Add it to target companies', 'Follow their open roles', 'Close the biggest gap in your log', 'Tailor a resume when a role opens', 'Apply'] },
  Certification: { icon: 'award', tone: Brand.sun, what: 'An exam to pass. Plan the study, book the date, keep the certificate in Documents.', date: 'Exam by',
    fields: [['Certification', 'Its full name'], ['Given by', 'Who runs the exam'], ['Study material', 'Course, book or notes'], ['Exam booked', 'A date, or not yet']],
    steps: ['Read the exam guide', 'Finish the course', 'Two practice exams', 'Book and sit the exam', 'Add the certificate to Documents'] },
  'Learn a new skill': { icon: 'book-open', tone: Brand.teal, what: 'Something new to be good at. Small steps, and a way to prove it in your log.', date: 'Reach it by',
    fields: [['Skill', 'Like: Kubernetes'], ['Level to reach', 'Like: used every week at work'], ['Hours a week', 'Like: 3'], ['How you will prove it', 'Something you will build or ship']],
    steps: ['Learn the basics', 'Build one small thing with it', 'Use it once at work', 'Write it up in your log'] },
};
const VIEWS = ['All goals', ...GOAL_KINDS] as const;
const done = (g: Goal) => g.steps.filter((s) => s.done).length;
const part = (g: Goal) => (g.steps.length ? done(g) / g.steps.length : 0);
/** Months from now until "Mon YYYY". */
function monthsLeft(due: string) {
  const [m, y] = due.split(' ');
  const now = new Date();
  return (Number(y) - now.getFullYear()) * 12 + MONTHS.indexOf(m) - now.getMonth();
}
const leftText = (due: string) => { const n = monthsLeft(due); return Number.isNaN(n) ? 'no date yet' : n < 0 ? 'the date has passed' : n === 0 ? 'this month' : `${n} ${n === 1 ? 'month' : 'months'} left`; };

/** Month and year as two simple drop-downs. */
function DueSelect({ due, onChange }: { due: string; onChange: (due: string) => void }) {
  const [m, y] = due.split(' ');
  const year = new Date().getFullYear();
  return (
    <Row>
      <Drop width={140} hint="Month" label={m} menu={(close) => MONTHS.map((x) => <MenuItem key={x} selected={x === m} onPress={() => { onChange(`${x} ${y}`); close(); }}>{x}</MenuItem>)} />
      <Drop width={140} hint="Year" label={y} menu={(close) => [0, 1, 2, 3].map((n) => `${year + n}`).map((x) => <MenuItem key={x} selected={x === y} onPress={() => { onChange(`${m} ${x}`); close(); }}>{x}</MenuItem>)} />
    </Row>
  );
}

function Goals() {
  const theme = useTheme();
  const router = useRouter();
  const { entries, askCompose } = useStore();
  const [view, setView] = useView(VIEWS);
  const [goals, setGoals] = useState(GOALS);
  const [open, setOpen] = useState<string | null>(GOALS[0].id);
  // Adding: first 'pick' (choose a kind), then the kind itself (fill it in).
  const [adding, setAdding] = useState<null | 'pick' | GoalKind>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [due, setDue] = useState(`Jun ${new Date().getFullYear() + 1}`);
  const [plan, setPlan] = useState<string[]>([]);
  const [step, setStep] = useState('');

  const shown = view === 'All goals' ? goals : goals.filter((g) => g.kind === view);
  const one = adding ? undefined : shown.find((g) => g.id === open) ?? shown[0];
  const change = (id: string, fn: (g: Goal) => Goal) => setGoals(goals.map((g) => (g.id === id ? fn(g) : g)));
  const start = (kind: GoalKind) => { setAdding(kind); setForm({}); setPlan(KINDS[kind].steps); };
  const begin = () => (view === 'All goals' ? setAdding('pick') : start(view));
  const save = (kind: GoalKind) => {
    const title = (form[KINDS[kind].fields[0][0]] ?? '').trim();
    if (!title) return;
    const id = `g${Date.now()}`;
    setGoals([{ id, kind, title, due, why: 'A goal you set yourself.', fields: Object.fromEntries(KINDS[kind].fields.map(([name]) => [name, (form[name] ?? '').trim()])), steps: plan.map((s) => s.trim()).filter(Boolean).map((text) => ({ text, done: false })), proof: [], missing: [] }, ...goals]);
    setAdding(null); setOpen(id);
  };
  const reached = goals.filter((g) => part(g) === 1).length;
  const next = [...goals].sort((a, b) => monthsLeft(a.due) - monthsLeft(b.due))[0] as Goal | undefined;

  return (
    <Screen title="Goals" lede="What you are working towards, in four kinds. Each goal has a date and steps, and your log shows the proof." action={<Button onPress={begin}>+ New goal</Button>}>
      <Segmented options={VIEWS} value={view} onChange={(v) => { setView(v); setAdding(null); }} />
      <Row gap={Spacing.three}>
        {GOAL_KINDS.map((k) => {
          const mine = goals.filter((g) => g.kind === k);
          const all = mine.reduce((n, g) => n + g.steps.length, 0);
          return <Stat key={k} label={k} value={`${mine.length}`} note={all ? `${mine.reduce((n, g) => n + done(g), 0)} of ${all} steps done` : 'none yet'} />;
        })}
        <Stat label="Next date" value={next ? next.due : 'None'} note={next ? `${next.title} · ${reached} reached so far` : undefined} />
      </Row>

      {adding === 'pick' && (
        <Card>
          <Row style={styles.between}><View><Label>New goal · step 1 of 2</Label><T size="lg" bold>What kind of goal is it?</T></View><Button quiet onPress={() => setAdding(null)}>Cancel</Button></Row>
          <View style={styles.kinds}>
            {GOAL_KINDS.map((k) => (
              <Pressable key={k} onPress={() => start(k)} accessibilityRole="button" accessibilityLabel={`New goal: ${k}`} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.kind, { borderColor: hovered || pressed ? theme.text : theme.line, backgroundColor: theme.background }]}>
                <View style={[styles.badge, { backgroundColor: KINDS[k].tone }]}><Icon name={KINDS[k].icon} size={20} color="#fff" /></View>
                <T size="lg" bold>{k}</T>
                <T size="sm" tone="soft">{KINDS[k].what}</T>
                <T size="xs" tone="soft">Asks for: {KINDS[k].fields.map(([name]) => name.toLowerCase()).join(', ')}</T>
              </Pressable>
            ))}
          </View>
        </Card>
      )}

      {adding && adding !== 'pick' && (
        <Card>
          <Row style={styles.between}>
            <Row gap={Spacing.three}><View style={[styles.badge, { backgroundColor: KINDS[adding].tone }]}><Icon name={KINDS[adding].icon} size={20} color="#fff" /></View><View><Label>New goal · step 2 of 2</Label><T size="lg" bold>{adding}</T></View></Row>
            <Row><Button quiet icon="arrow-left" onPress={() => setAdding('pick')}>Change kind</Button><Button quiet onPress={() => setAdding(null)}>Cancel</Button></Row>
          </Row>
          <View style={styles.form}>
            {KINDS[adding].fields.map(([name, hint]) => <Field key={name} label={name} placeholder={hint} value={form[name] ?? ''} onChangeText={(t) => setForm({ ...form, [name]: t })} box={styles.half} />)}
          </View>
          <Row gap={Spacing.three}><T size="sm" tone="soft">{KINDS[adding].date}</T><DueSelect due={due} onChange={setDue} /><T size="xs" tone="soft">{leftText(due)}</T></Row>
          <Label>Steps · a usual plan for this kind, change it as you like</Label>
          {plan.map((s, i) => (
            <Row key={i} style={styles.nowrap}>
              <T size="sm" tone="soft" style={styles.num}>{i + 1}</T>
              <Field accessibilityLabel={`Step ${i + 1}`} value={s} onChangeText={(t) => setPlan(plan.map((x, k) => (k === i ? t : x)))} box={styles.flex} />
              <Pill onPress={() => setPlan(plan.filter((_, k) => k !== i))}>Remove</Pill>
            </Row>
          ))}
          <Row><Pill dot={Brand.teal} onPress={() => setPlan([...plan, ''])}>+ Add a step</Pill></Row>
          <Row><Button onPress={() => save(adding)}>Save goal</Button><T size="xs" tone="soft">Needs the first field. Sample screen: kept until the page is reloaded.</T></Row>
        </Card>
      )}

      {!adding && (
        <Split sideWidth={340}
          side={<>
            {shown.map((g) => (
              <Pressable key={g.id} onPress={() => setOpen(g.id)} accessibilityRole="button" accessibilityLabel={`Open goal ${g.title}`}>
                <Card style={g.id === one?.id && { borderColor: theme.text }}>
                  <Row style={styles.between}><Pill dot={KINDS[g.kind].tone}>{g.kind}</Pill><T size="xs" tone="soft">{g.due}</T></Row>
                  <T bold>{g.title}</T>
                  <Progress value={part(g)} color={KINDS[g.kind].tone} />
                  <T size="xs" tone="soft">{done(g)} of {g.steps.length} steps · {leftText(g.due)}</T>
                </Card>
              </Pressable>
            ))}
            <Pressable onPress={begin} accessibilityRole="button" style={[styles.add, { borderColor: theme.textSecondary }]}><T size="sm" bold>+ New {view === 'All goals' ? 'goal' : view.toLowerCase()}</T></Pressable>
          </>}>
          {one ? (
            <>
              <Card>
                <Row style={styles.between}>
                  <Row gap={Spacing.three} style={styles.flex}>
                    <View style={[styles.badge, { backgroundColor: KINDS[one.kind].tone }]}><Icon name={KINDS[one.kind].icon} size={20} color="#fff" /></View>
                    <View style={styles.flex}><Label>{one.kind}</Label><T size="xl" bold>{one.title}</T></View>
                  </Row>
                  <Button quiet onPress={() => { setGoals(goals.filter((g) => g.id !== one.id)); setOpen(null); }}>Remove</Button>
                </Row>
                <T size="sm" tone="soft">{one.why}</T>
                <View style={styles.form}>
                  {KINDS[one.kind].fields.map(([name, hint]) => <Field key={name} label={name} placeholder={hint} value={one.fields[name] ?? ''} onChangeText={(t) => change(one.id, (g) => ({ ...g, fields: { ...g.fields, [name]: t }, title: name === KINDS[g.kind].fields[0][0] && t.trim() ? t : g.title }))} box={styles.half} />)}
                </View>
              </Card>
              <View style={styles.pair}>
                <Card style={styles.grow}>
                  <Label>Progress</Label>
                  <Row style={styles.between}><T size="xxl" bold>{Math.round(part(one) * 100)}%</T><T size="sm" tone="soft">{done(one)} of {one.steps.length} steps</T></Row>
                  <Progress value={part(one)} color={KINDS[one.kind].tone} />
                </Card>
                <Card style={styles.grow}>
                  <Label>{KINDS[one.kind].date}</Label>
                  <DueSelect due={one.due} onChange={(d) => change(one.id, (g) => ({ ...g, due: d }))} />
                  <T size="sm" tone="soft">{leftText(one.due)}</T>
                </Card>
              </View>
              <Card>
                <Label>Steps</Label>
                {one.steps.length === 0 && <T size="sm" tone="soft">No steps yet. Add the first one below.</T>}
                {one.steps.map((s, i) => (
                  <Row key={`${i}${s.text}`} style={styles.nowrap}>
                    <Pressable style={styles.flex} onPress={() => change(one.id, (g) => ({ ...g, steps: g.steps.map((x, k) => (k === i ? { ...x, done: !x.done } : x)) }))} accessibilityRole="checkbox" accessibilityState={{ checked: s.done }}><Check done={s.done}>{s.text}</Check></Pressable>
                    <Pill onPress={() => change(one.id, (g) => ({ ...g, steps: g.steps.filter((_, k) => k !== i) }))} icon="x" label="Remove this step" />
                  </Row>
                ))}
                <Row style={styles.nowrap}>
                  <Field accessibilityLabel="New step" placeholder="Add a step" value={step} onChangeText={setStep} box={styles.flex} />
                  <Button quiet onPress={() => { if (!step.trim()) return; change(one.id, (g) => ({ ...g, steps: [...g.steps, { text: step.trim(), done: false }] })); setStep(''); }}>Add</Button>
                </Row>
              </Card>
              <View style={styles.pair}>
                <Card style={styles.grow}>
                  <Row style={styles.between}><Label>What in your log supports it</Label><T size="xs" tone="soft">{one.proof.length} {one.proof.length === 1 ? 'entry' : 'entries'}</T></Row>
                  {one.proof.map((id) => {
                    const e = entries.find((x) => x.id === id);
                    return e ? <View key={id} style={styles.proof}><Row><Pill dot={KIND[e.kind].color}>{KIND[e.kind].label}</Pill><T size="xs" tone="soft">{shortDay(e.daysAgo)} · {e.project}</T></Row><T size="sm">{e.text}</T></View> : null;
                  })}
                  {one.proof.length === 0 && <T size="sm" tone="soft">Nothing yet. Write a line in your log each time you finish a step, and it shows up here.</T>}
                  <Row><Button quiet onPress={() => { router.navigate('/log'); askCompose(); }}>Write an entry for this goal</Button></Row>
                </Card>
                <Card style={styles.grow}>
                  <Row style={styles.between}><Label>What is missing</Label><T size="xs" tone="soft">not shown in your log yet</T></Row>
                  {one.missing.map((m) => <Row key={m} style={styles.nowrap}><View style={styles.gap} /><T size="sm" style={styles.flex}>{m}</T><Pill onPress={() => change(one.id, (g) => ({ ...g, missing: g.missing.filter((x) => x !== m), steps: [...g.steps, { text: `Close the gap: ${m}`, done: false }] }))}>Make it a step</Pill></Row>)}
                  {one.missing.length === 0 && <T size="sm" tone="soft">Nothing is listed as missing. Gaps appear here when a matched job asks for something your log does not show.</T>}
                </Card>
              </View>
            </>
          ) : (
            <Card>
              <T size="lg" bold>No {view === 'All goals' ? 'goals' : `"${view.toLowerCase()}" goals`} yet</T>
              <T size="sm" tone="soft">{view === 'All goals' ? 'Start with one thing you want in the next six months.' : KINDS[view].what}</T>
              <Row><Button onPress={begin}>+ New {view === 'All goals' ? 'goal' : view.toLowerCase()}</Button></Row>
            </Card>
          )}
        </Split>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  white: { color: '#fff' },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  nowrap: { flexWrap: 'nowrap' },
  num: { width: 16, textAlign: 'right' },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  kind: { flexGrow: 1, flexBasis: 220, borderWidth: 1.5, borderRadius: 16, padding: Spacing.three, gap: Spacing.two },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  form: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  half: { flexGrow: 1, flexBasis: 260 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, alignItems: 'stretch' },
  grow: { flexGrow: 1, flexBasis: 300 },
  proof: { gap: 4 },
  gap: { width: 8, height: 8, borderRadius: 4, backgroundColor: Brand.orange },
  add: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 18, padding: Spacing.three, alignItems: 'center' },
});

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Goals, 'Goals');
