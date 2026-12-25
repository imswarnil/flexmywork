// The career roadmap: pick what you want to become and see the path from what your log already
// shows, stage by stage, with a project to start and the technology to use. Sample plans for now.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Check, Label, Pill, Row, Screen, T, useWide , soonInLive } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { ROADMAPS, type Stage } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

const TONES = [Brand.teal, Brand.orange, Brand.sun, '#7a3fb0'];

function StageCard({ stage, tone, n }: { stage: Stage; tone: string; n: number }) {
  const theme = useTheme();
  return (
    <Card style={styles.stage}>
      <View style={[styles.stripe, { backgroundColor: tone }]} />
      <Row style={styles.between}><Label>{stage.when}</Label><T size="xs" tone="soft">{stage.done} of {stage.steps.length} done</T></Row>
      <T size="lg" bold>{n}. {stage.title}</T>
      <T size="sm" tone="soft">{stage.why}</T>
      {stage.proof && <View style={[styles.proof, { borderColor: theme.line }]}><T size="sm">✎ From your log: {stage.proof}</T></View>}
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

function Roadmap() {
  const theme = useTheme();
  const wide = useWide(1000);
  const goals = Object.keys(ROADMAPS);
  const [goal, setGoal] = useState(goals[0]);
  const map = ROADMAPS[goal];
  return (
    <Screen title="Career roadmap" lede="Say what you want to become. The path is drawn from what your log already shows to what the role asks for." action={<Button>Make a new roadmap</Button>}>
      <Row><T size="sm" tone="soft">I want to become</T>{goals.map((g) => <Pill key={g} selected={goal === g} onPress={() => setGoal(g)}>{g}</Pill>)}<Pill>Something else…</Pill></Row>

      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.flex}><T size="xs" mono style={styles.dim}>From</T><T size="xl" bold style={styles.white}>{map.from}</T></View>
          <T size="xl" style={styles.arrow}>→</T>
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
          <View style={[styles.goal, { backgroundColor: theme.text }]}><T size="lg" style={{ color: theme.background }}>★</T></View>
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
  arrow: { color: Brand.orange },
  hero: { backgroundColor: '#14161a', borderRadius: 22, padding: Spacing.four, gap: Spacing.three },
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
  proof: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 10, padding: Spacing.two + 2 },
  project: { borderRadius: 12, padding: Spacing.three, gap: 6 },
  finish: { alignItems: 'center', gap: 4, paddingTop: Spacing.one },
  goal: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Roadmap, 'Career roadmap');
