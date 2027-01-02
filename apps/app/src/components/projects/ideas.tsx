// "Ideas for you": projects that fit what a person logs, learns and wants, each with its reasons. Picked by fixed rules
// (services/app/src/project-ideas.mjs), and the page says so.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Label, Notice, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { KIND_NAME } from '@/data/project';
import { useProjectPlan, type Aim, type ProjectIdea } from '@/data/project-plan';
import { useStore } from '@/data/store';
import { lineOf, useLoad } from '@/data/use-load';

const WHY: Record<ProjectIdea['why'][number]['kind'], IconName> = { job: 'bookmark', learning: 'trending-up', skill: 'award', industry: 'globe', role: 'target' };
const FIRST = 3;

function IdeaCard({ idea, busy, onStart, onHide }: { idea: ProjectIdea; busy: boolean; onStart: () => void; onHide: () => void }) {
  return (
    <Card style={styles.card}>
      <View style={styles.words}><Row><Pill>{KIND_NAME[idea.kind]}</Pill></Row><T bold>{idea.name}</T><T size="sm" tone="soft">{idea.about}</T></View>
      <View style={styles.words}>{idea.why.map((w) => <View key={w.text} style={styles.why}><Icon name={WHY[w.kind]} size={14} tone="soft" style={styles.icon} /><T size="sm" style={styles.flex}>{w.text}</T></View>)}</View>
      {idea.learn.length > 0 && <Row gap={6}><T size="xs" tone="soft">You would practise</T>{idea.learn.map((s) => <Pill key={s} lead={<SkillIcon name={s} size={13} />}>{s}</Pill>)}</Row>}
      <View style={styles.flex} />
      <Row><Button icon="plus" disabled={busy} label={`Start this: ${idea.name}`} onPress={onStart}>Start this</Button><Button quiet disabled={busy} label={`Not for me: ${idea.name}`} onPress={onHide}>Not for me</Button></Row>
    </Card>
  );
}

export function ProjectIdeas({ onStarted, aim }: { onStarted: (projectId: string) => void; /** What they are for; empty: everything the person has. */ aim: Aim }) {
  const { profile } = useStore(), plan = useProjectPlan(profile.industries);
  const { data, loading, error, reload } = useLoad(() => plan.ideas(aim), `ideas ${aim.watch ?? ''} ${aim.role ?? ''} ${(profile.industries ?? []).join()}`);
  const [every, setEvery] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const act = async (run: () => Promise<void>) => { setBusy(true); setProblem(null); try { await run(); } catch (e) { setProblem(lineOf(e)); } setBusy(false); };
  const ideas = data?.ideas ?? [], shown = every ? ideas : ideas.slice(0, FIRST);
  return (
    <View style={styles.part}>
      <View style={styles.head}><Label>Known ideas that fit you</Label><T size="sm" tone="soft">From a fixed list, matched by simple rules to your log, your skills and the jobs you saved.</T></View>
      {problem && <Warn>{problem}</Warn>}
      {loading && !data ? <Notice loading shape="cards">Looking for ideas.</Notice>
        : !data ? <Notice error={error} onRetry={reload} />
        : ideas.length === 0 ? <Notice icon="zap" title={data.hidden ? 'That was all of them.' : 'No ideas yet.'}>{data.hidden ? 'New ones come as your log grows.' : aim.watch || aim.role ? 'Nothing in our list fits that. Try another role, or ask for ideas written for you above.' : 'Write a few entries, add your skills or save a job, and ideas that fit them show up here.'}</Notice>
        : <View style={styles.grid}>{shown.map((i) => <IdeaCard key={i.id} idea={i} busy={busy} onStart={() => act(async () => { onStarted(await plan.start(i, aim)); })} onHide={() => act(async () => { await plan.hide(i.id); reload(); })} />)}</View>}
      <Row>
        {ideas.length > FIRST && <Button quiet onPress={() => setEvery(!every)}>{every ? 'Show fewer' : `Show ${ideas.length - FIRST} more`}</Button>}
        {!!data?.hidden && <Pill icon="rotate-ccw" onPress={() => act(async () => { await plan.showHidden(); reload(); })}>Bring back the {data.hidden} you hid</Pill>}
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: Spacing.three, marginTop: Spacing.three },
  head: { gap: 2 },
  flex: { flex: 1, minWidth: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  card: { flexGrow: 1, flexBasis: 290, maxWidth: 480, gap: Spacing.three },
  words: { gap: 6 },
  why: { flexDirection: 'row', gap: Spacing.two },
  icon: { marginTop: 4 },
});
