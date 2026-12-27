// The same skills as a table of what the log shows. A heading sorts by its column.
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { Icon } from '@/components/icon';
import { SkillIcon } from '@/components/skill-icon';
import { Card, Progress, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { wayName, wayOf, wayRank } from '@/data/skill-groups';
import { useTheme } from '@/hooks/use-theme';

import { groupOf, lastOf, type Skill, type SkillData } from './model';
import { WayMark } from './way';

const COLUMNS = ['Skill', 'How well', 'Entries', 'Last in your log', 'Projects'] as const;
type Column = (typeof COLUMNS)[number];

export function EvidenceTable({ skills, data, onOpen }: { skills: Skill[]; data: SkillData; onOpen: (id: string) => void }) {
  const theme = useTheme(), narrow = useWindowDimensions().width < 760;
  const [by, setBy] = useState<Column>('Entries');
  const most = Math.max(1, ...skills.map((s) => data.seen(s).count));
  const rows = [...skills].sort((a, b) => {
    const x = data.seen(a), y = data.seen(b), name = a.name.localeCompare(b.name);
    return (by === 'Skill' ? 0 : by === 'How well' ? wayRank(wayOf(b)) - wayRank(wayOf(a)) : by === 'Entries' ? y.count - x.count : by === 'Projects' ? y.projects.length - x.projects.length : lastOf(b, y).localeCompare(lastOf(a, x))) || name;
  });
  const cell = { Skill: styles.skill, 'How well': styles.way, Entries: styles.entries, 'Last in your log': styles.last, Projects: styles.projects };
  return (
    <Card style={styles.card}>
      {!narrow && <View style={[styles.row, styles.headRow, { borderColor: theme.line }]}>
        {COLUMNS.map((c) => <Pressable key={c} onPress={() => setBy(c)} accessibilityRole="button" accessibilityState={{ selected: c === by }} accessibilityLabel={`Sort by ${c.toLowerCase()}`} style={[cell[c], styles.heading]}><T size="xs" bold={c === by} tone={c === by ? 'text' : 'soft'}>{c}</T>{c === by && <Icon name="arrow-down" size={12} />}</Pressable>)}
      </View>}
      {rows.map((s) => {
        const seen = data.seen(s), way = wayOf(s), last = lastOf(s, seen), projects = seen.projects.map((p) => p.name).join(', ');
        return (
          <Pressable key={s.id} onPress={() => onOpen(s.id)} accessibilityRole="button" accessibilityLabel={`${s.name}. ${seen.count} entries. Open`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.row, narrow && styles.rowNarrow, { borderColor: theme.line }, hovered && { backgroundColor: theme.hover }]}>
            <View style={[styles.skill, styles.inline]}><SkillIcon name={s.name} icon={s.icon} size={24} /><T size="sm" bold numberOfLines={1} style={styles.flex}>{s.name}</T>{narrow && <T size="xs" mono>{seen.count}</T>}</View>
            {!narrow && <View style={[styles.way, styles.inline]}>{way !== '' && <WayMark way={way} />}<T size="xs" tone={way ? 'text' : 'soft'}>{way ? wayName(way, groupOf(s)) : 'Not said'}</T></View>}
            {narrow
              ? <T size="xs" tone="soft">{[way && wayName(way, groupOf(s)), last ? `last ${dateLabel(last)}` : 'not in your log yet', projects].filter(Boolean).join(' · ')}</T>
              : <>
                <View style={[styles.entries, styles.inline]}><T size="sm" mono style={styles.number}>{seen.count}</T><View style={styles.flex}><Progress value={seen.count / most} color={Brand.teal} /></View></View>
                <T size="sm" tone={last ? 'text' : 'soft'} style={styles.last}>{last ? dateLabel(last) : 'Not yet'}</T>
                <T size="sm" tone="soft" numberOfLines={1} style={styles.projects}>{projects || 'None'}</T>
              </>}
          </Pressable>
        );
      })}
      <T size="xs" tone="soft" style={styles.note}>Counted from your entries and projects each time you open this page. Only you see it.</T>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 0, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderBottomWidth: 1, paddingVertical: 10, paddingHorizontal: Spacing.two, marginHorizontal: -Spacing.two },
  rowNarrow: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
  headRow: { paddingVertical: 6 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1, minWidth: 0 },
  skill: { flex: 2.2, minWidth: 0 },
  way: { flex: 1.5, minWidth: 0 },
  entries: { flex: 1.4, minWidth: 0 },
  last: { flex: 1.2, minWidth: 0 },
  projects: { flex: 2, minWidth: 0 },
  number: { width: 24 },
  note: { paddingTop: Spacing.two + 4 },
});
