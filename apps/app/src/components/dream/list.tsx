// The companies a person dreams of working at, as cards: what we look for there, what fits now, and how far the plan is.
import { Pressable, StyleSheet, View } from 'react-native';

import { CompanyMark } from '@/components/marks';
import { ago } from '@/components/shell';
import { Button, Card, Meter, Notice, Pill, Row, T } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { finished, nextUp, type PlanGoal } from '@/data/journey';
import type { Job } from '@/data/live';
import type { Watch } from '@/data/more';
import { useTheme } from '@/hooks/use-theme';

import { isFresh } from '../jobs/opening';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Nothing says what the person is after, so every opening is kept, without a score. */
export const keepsAll = (w: Watch) => { const kept = w.findings.filter((f) => f.match); return kept.length > 0 && !w.titles.length && !w.keywords.length && kept.every((f) => !f.score); };
/** The plans for this company, or for a job there. */
export const plansOf = (w: Watch, plans: PlanGoal[], jobs: Job[]) => plans.filter((g) => g.watchId === w.id || jobs.some((j) => j.id === g.jobId && same(j.company, w.company)));

/** A plan as one line to press: how far, and the next step. */
export function PlanCard({ plan: g, onPress }: { plan: PlanGoal; onPress: () => void }) {
  const theme = useTheme(), done = finished(g), next = nextUp(g, 1)[0];
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`${g.title}, ${Math.round(done * 100)}% done`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.plan, { borderColor: theme.line, backgroundColor: hovered ? theme.hover : theme.raised }]}>
      <Meter value={done} size={46} label={`${Math.round(done * 100)}% done`} />
      <View style={styles.words}><T bold numberOfLines={1}>{g.title}</T><T size="sm" tone="soft" numberOfLines={2}>{g.status === 'done' ? 'Finished' : next ? `Next: ${next.text}` : 'Every step is done'}</T></View>
    </Pressable>
  );
}

type Props = { watches: Watch[]; plans: PlanGoal[]; jobs: Job[]; role: string; onOpen: (id: string) => void; onPlan: (id: string) => void; onAdd: () => void };
export function DreamList({ watches, plans, jobs, role, onOpen, onPlan, onAdd }: Props) {
  const theme = useTheme();
  return (
    <>
      {plans.length > 0 && <View style={styles.part}>
        <T size="lg" bold accessibilityRole="header">Your plans</T>
        <View style={styles.grid}>{plans.map((g) => <View key={g.id} style={styles.cell}><PlanCard plan={g} onPress={() => onPlan(g.id)} /></View>)}</View>
      </View>}
      {!watches.length ? <Notice icon="star" title="Where would you love to work?" action={<Button icon="plus" onPress={onAdd}>Add a dream company</Button>}>Name the company and its website. We read its openings, keep the ones that fit you, and help you plan what to learn to get there.</Notice> : <View style={styles.part}>
        {plans.length > 0 && <T size="lg" bold accessibilityRole="header">Companies</T>}
        <View style={styles.grid}>
          {watches.map((w) => {
            const fits = w.findings.filter((f) => f.match), all = keepsAll(w), fresh = fits.filter(isFresh).length, plan = plansOf(w, plans, jobs)[0];
            return (
              <Pressable key={w.id} onPress={() => onOpen(w.id)} accessibilityRole="link" accessibilityLabel={`${w.company}, ${fits.length} openings${all ? '' : ' fit'}`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.cell, styles.round, hovered && { boxShadow: theme.float }]}>
                <Card style={styles.card}>
                  <Row gap={Spacing.three} style={styles.head}>
                    <CompanyMark name={w.company} icon={w.icon} size={44} />
                    <View style={styles.words}><T size="lg" bold numberOfLines={1}>{w.company}</T><T size="sm" tone="soft" numberOfLines={1}>{w.titles.length ? w.titles.join(', ') : (!all && role) || 'Any role'}</T></View>
                  </Row>
                  <Row gap={6}>
                    {fits.length > 0 ? <Pill dot={Brand.teal}>{fits.length} {all ? (fits.length === 1 ? 'opening' : 'openings') : fits.length === 1 ? 'opening fits' : 'openings fit'}</Pill> : <Pill>{!w.url ? 'No website yet' : w.lastChecked ? 'Nothing fits now' : 'Not read yet'}</Pill>}
                    {fresh > 0 && <Pill dot={Brand.orange}>{fresh} new</Pill>}
                    {plan && <Pill icon="map">{Math.round(finished(plan) * 100)}% of your plan</Pill>}
                  </Row>
                  <T size="xs" tone="soft">{w.lastChecked ? `Read ${ago(w.lastChecked)}` : 'Add its website and we read its openings'}</T>
                </Card>
              </Pressable>
            );
          })}
        </View>
      </View>}
    </>
  );
}

const styles = StyleSheet.create({
  part: { gap: Spacing.three },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  cell: { flexGrow: 1, flexShrink: 1, flexBasis: 300, maxWidth: 520 },
  round: { borderRadius: Radius.card },
  card: { gap: Spacing.three, height: '100%' },
  head: { flexWrap: 'nowrap' },
  words: { flex: 1, minWidth: 0, gap: 1 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three },
});
