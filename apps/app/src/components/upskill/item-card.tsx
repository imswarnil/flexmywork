// One thing being learned, as a card: how far it is, the date, the next step to tick, and why.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Pill, Progress, Row, T, Tick, Tile, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { type UpskillItem } from '@/data/upskill';
import { daysTo, inDays, nextOf, progressOf } from '@/data/upskill-plan';
import { useTheme } from '@/hooks/use-theme';

import { Reasons } from './reasons';
import type { UpskillList } from './use-list';

/** "Exam in 37 days", "Target Mar 2027", or "Passed, 4 Dec 2026". */
export function whenOf(i: UpskillItem) {
  if (i.status === 'done') return [i.result === 'passed' ? 'Passed' : 'Done', i.doneAt && dateLabel(i.doneAt.slice(0, 10))].filter(Boolean).join(', ');
  const date = i.examDate || i.target, n = daysTo(date), word = i.examDate ? 'Exam' : 'Target';
  return !date ? (i.kind === 'certificate' ? 'No exam date yet' : 'No target date') : n === null ? `${word} ${dateLabel(date)}` : `${word} ${inDays(n)}`;
}
export const Face = ({ item, size = 38 }: { item: UpskillItem; size?: number }) => (item.kind === 'certificate' ? <Tile icon="award" tone="accent" size={size} /> : <SkillIcon name={item.name} icon={item.icon} size={size} />);

export function ItemCard({ item, list, onOpen }: { item: UpskillItem; list: UpskillList; onOpen: () => void }) {
  const theme = useTheme(), [problem, setProblem] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const { done, all, share } = progressOf(item), next = nextOf(item), late = item.status !== 'done' && (daysTo(item.examDate || item.target) ?? 0) < 0;
  const save = async (d: Parameters<UpskillList['save']>[0]) => { setBusy(true); const out = await list.save({ id: item.id, ...d }); setBusy(false); setProblem(typeof out === 'string' ? out : null); };
  const tickNext = () => { const key = item.steps.some((s) => s.id === next!.id) ? 'steps' : 'topics'; return save({ [key]: item[key].map((s) => ({ id: s.id, text: s.text, done: s.done || s.id === next!.id })) }); };
  return (
    <Card style={styles.card}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${item.name}. ${whenOf(item)}. Open`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.head, hovered && { backgroundColor: theme.hover }]}>
        <Face item={item} />
        <View style={styles.flex}><T bold>{item.name}</T><T size="xs" style={late ? { color: theme.danger } : undefined} tone="soft">{[item.kind === 'certificate' ? item.provider || 'Certificate' : 'Skill', whenOf(item)].join(' · ')}</T></View>
      </Pressable>
      {all > 0 && item.status !== 'done' && <View style={styles.bar}><View style={styles.flex}><Progress value={share} /></View><T size="xs" tone="soft" mono>{done} of {all}</T></View>}
      {item.status === 'doing' && next && <View style={[styles.next, { backgroundColor: theme.sunken }]}><T size="xs" tone="soft">Next step</T><Tick on={false} disabled={busy} label={`Done: ${next.text}`} onChange={tickNext}><T size="sm">{next.text}</T></Tick></View>}
      {item.status === 'doing' && !next && <T size="sm" tone="soft">{all ? 'Every step is ticked. Open it to finish.' : 'No steps yet. Open it and write the first one.'}</T>}
      <Reasons reasons={item.reasons} most={2} />
      {problem && <Warn>{problem}</Warn>}
      <Row>{item.status === 'planned' && <Button quiet icon="play" disabled={busy} label={`Start ${item.name}`} onPress={() => save({ status: 'doing' })}>Start</Button>}<Button quiet label={`Open ${item.name}`} onPress={onOpen}>Open</Button>{item.result === 'failed' && <Pill>Not passed last time</Pill>}</Row>
    </Card>
  );
}
const styles = StyleSheet.create({
  card: { gap: Spacing.two + 4 },
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4, padding: 6, margin: -6, borderRadius: Radius.control },
  bar: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2 },
  next: { borderRadius: Radius.control, padding: Spacing.two + 2, gap: 2 },
});
