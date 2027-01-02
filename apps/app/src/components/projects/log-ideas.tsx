// "From your log": projects this person could build next, written from their own entries and the role they want
// (services/app/src/writer-tasks.mjs, `ideas`). Starting one makes the project with its first steps as cards. Nothing is kept before that.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Label, Notice, Pill, Row, T, Warn } from '@/components/ui';
import { FirstTime, Spent, useWriting } from '@/components/writer/improve';
import { Spacing } from '@/constants/theme';
import { useWorkData } from '@/data/next';
import { useProjectPlan, type Aim } from '@/data/project-plan';
import { lineOf } from '@/data/use-load';
import { saidYes, useWriter, type LogIdea } from '@/data/writer';
import { track } from '@/lib/analytics';

export function LogIdeas({ onStarted, aim }: { onStarted: (projectId: string) => void; /** What they are for; empty: the role on the profile. */ aim: Aim }) {
  const { on, costs } = useWriter(), work = useWorkData(), plan = useProjectPlan(), { out, busy, problem, run } = useWriting('ideas');
  const [first, setFirst] = useState(false), [seen, setSeen] = useState<string[]>([]), [starting, setStarting] = useState(''), [failed, setFailed] = useState<string | null>(null);
  if (!on) return null;
  // what was shown before is named, so that asking again brings others
  const ask = async () => { setFirst(false); const got = await run({ not: seen.slice(-20), ...aim }); if (got) setSeen((all) => [...all, ...got.ideas.map((i) => i.name)]); };
  const start = async (idea: LogIdea) => {
    if (starting) return;
    setStarting(idea.name); setFailed(null);
    const made = await work.saveProject({ name: idea.name, about: idea.about, kind: 'side', status: 'idea', tech: idea.uses });
    if (typeof made === 'string') { setFailed(made); setStarting(''); return; }
    try { for (const title of idea.first) await plan.save({ projectId: made.id, title, column: 'planned' }); } catch (e) { setFailed(`The project is there, but not all of its cards. ${lineOf(e)}`); }
    track('writing_taken', { task: 'ideas' });
    setStarting('');
    onStarted(made.id);
  };
  return (
    <View style={styles.part}>
      <Row style={styles.between}>
        <View style={styles.head}><Label>Written for you</Label><T size="sm" tone="soft">{aim.watch ? 'From your log, towards what they ask for.' : aim.role ? 'From your log, towards that role.' : 'Projects that grow out of what you log and the role you want.'}</T></View>
        <Button quiet={!!out} icon="feather" disabled={busy} onPress={() => (saidYes() ? ask() : setFirst(true))}>{busy ? 'Thinking.' : out ? 'Others' : 'Suggest projects'}</Button>
      </Row>
      {first && <Card><FirstTime onYes={ask}><Button quiet onPress={() => setFirst(false)}>Not now</Button></FirstTime></Card>}
      {busy && <Notice loading shape="cards">Reading your log. This takes about fifteen seconds.</Notice>}
      {(problem || failed) && <Warn>{problem ?? failed}</Warn>}
      <SeePro when={problem} />
      {out && !busy && <View style={styles.grid}>{out.ideas.map((i) => (
        <Card key={i.name} style={styles.card}>
          <T bold>{i.name}</T>
          <T size="sm">{i.about}</T>
          <T size="sm" tone="soft">{i.why}</T>
          {i.uses.length > 0 && <Row gap={6}>{i.uses.map((s) => <Pill key={s} lead={<SkillIcon name={s} size={13} />}>{s}</Pill>)}</Row>}
          {i.first.length > 0 && <View style={styles.steps}><T size="xs" tone="soft">Start with</T>{i.first.map((s, n) => <T key={s} size="sm">{n + 1}. {s}</T>)}</View>}
          <View style={styles.flex} />
          <Row><Button icon="plus" disabled={!!starting} label={`Start this: ${i.name}`} onPress={() => start(i)}>{starting === i.name ? 'Making it.' : 'Start this'}</Button></Row>
        </Card>
      ))}</View>}
      {out && !busy ? <Spent used={out.credits} /> : !busy && <T size="xs" tone="soft">Uses up to {costs.ideas ?? 14} credits.</T>}
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: Spacing.three, marginTop: Spacing.three },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  head: { gap: 2, flexShrink: 1, flexGrow: 1, flexBasis: 260 },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  card: { flexGrow: 1, flexBasis: 290, maxWidth: 480, gap: Spacing.two + 2 },
  steps: { gap: 2 },
});
