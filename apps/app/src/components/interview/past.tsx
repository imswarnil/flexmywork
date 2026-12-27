// The practice interviews that are kept, with the day each one goes, to open or remove.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/popover';
import { Card, Label, T, Warn } from '@/components/ui';
import { Radius } from '@/constants/theme';
import type { InterviewMeta } from '@/data/interview';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';

import { useInterviews } from './use-interviews';

const day = (at: string) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function Past({ list, onOpen, onRemoved }: { list: InterviewMeta[]; onOpen: (id: string) => void; onRemoved: () => void }) {
  const theme = useTheme(), interviews = useInterviews();
  const [problem, setProblem] = useState<string | null>(null);
  const remove = async (id: string) => { setProblem(null); try { await interviews.remove(id); onRemoved(); } catch (e) { setProblem(lineOf(e)); } };
  return (
    <Card>
      <Label>Earlier practice</Label>
      {list.length === 0 && <T size="sm" tone="soft">Nothing yet. The first one is the hardest.</T>}
      {list.map((x) => (
        <View key={x.id} style={styles.one}>
          <Pressable onPress={() => onOpen(x.id)} accessibilityRole="button" accessibilityLabel={`Open the practice for ${x.job.title} of ${day(x.createdAt)}`}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.open, hovered && { backgroundColor: theme.hover }]}>
            <T size="sm" bold numberOfLines={1}>{x.job.title}</T>
            <T size="xs" tone="soft" numberOfLines={2}>{[x.job.company, `${x.count} questions`, day(x.createdAt)].filter(Boolean).join(' · ')}. Deleted on {day(x.goesAt)}</T>
          </Pressable>
          <IconButton icon="trash-2" label="Remove this practice" tone="soft" onPress={() => remove(x.id)} />
        </View>
      ))}
      {problem && <Warn>{problem}</Warn>}
      {list.length > 0 && <T size="xs" tone="soft">The last ten are kept. A new one after that lets the oldest go.</T>}
    </Card>
  );
}

const styles = StyleSheet.create({
  one: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  open: { flex: 1, minWidth: 0, borderRadius: Radius.control, paddingVertical: 6, paddingHorizontal: 8, marginLeft: -8 },
});
