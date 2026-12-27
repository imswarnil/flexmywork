// Skills in their groups. Each line has its evidence under the name; how well is changed right there, and the
// menu at the end moves a skill to another group. Pressing the name opens everything about it.
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { Icon } from '@/components/icon';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Card, Label, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { GROUPS, GROUP_NAME, GROUP_SAYS, savedAs, wayName, wayOf } from '@/data/skill-groups';
import { useTheme } from '@/hooks/use-theme';

import { entriesText, groupOf, lastOf, type Skill, type SkillData, type SkillPatch } from './model';
import { WayDrop } from './way';

function SkillLine({ skill, data, onOpen }: { skill: Skill; data: SkillData; onOpen: () => void }) {
  const theme = useTheme(), [problem, setProblem] = useState<string | null>(null);
  const seen = data.seen(skill), last = lastOf(skill, seen), group = groupOf(skill);
  const way = wayOf(skill), narrow = useWindowDimensions().width < 560;
  const facts = [narrow && way && wayName(way, group), seen.count > 0 ? entriesText(seen.count) : 'Not in your log yet', !narrow && last && `last ${dateLabel(last)}`].filter(Boolean).join(', ');
  const save = async (patch: Omit<SkillPatch, 'name'>) => setProblem(await data.save({ name: skill.name, ...patch }));
  return (
    <View>
      <View style={styles.line}>
        <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${skill.name}. ${facts}. Open`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.name, hovered && { backgroundColor: theme.hover }]}>
          <SkillIcon name={skill.name} icon={skill.icon} size={32} />
          <View style={styles.words}>
            <T size="sm" bold numberOfLines={1}>{skill.name}</T>
            <T size="xs" tone="soft" numberOfLines={1}>{data.reading ? 'Reading your log' : facts}</T>
          </View>
        </Pressable>
        <WayDrop short={narrow} group={group} name={skill.name} way={way} onChange={(to) => save(savedAs(to, skill))} />
        <Drop bare width={250} hint={`More for ${skill.name}`} style={styles.more} label={<Icon name="more-vertical" size={16} tone="soft" />}
          menu={(close) => <>
            <MenuItem icon="maximize-2" onPress={() => { close(); onOpen(); }}>Open</MenuItem>
            <MenuLabel>Move to</MenuLabel>
            {GROUPS.map((g) => <MenuItem key={g} selected={g === group} onPress={() => { close(); if (g !== group) save({ group: g }); }}>{GROUP_NAME[g]}</MenuItem>)}
          </>} />
      </View>
      {problem && <Warn>{problem}</Warn>}
    </View>
  );
}

export function SkillGroups({ skills, data, onOpen }: { skills: Skill[]; data: SkillData; onOpen: (id: string) => void }) {
  const { width } = useWindowDimensions(), wide = width >= 1180;
  const groups = GROUPS.map((g) => ({ g, list: skills.filter((s) => groupOf(s) === g) })).filter((x) => x.list.length > 0);
  // Two columns kept about as long as each other, in the order of the groups.
  const columns: (typeof groups)[] = wide ? [[], []] : [[]], size = columns.map(() => 0);
  for (const x of groups) { const at = size.indexOf(Math.min(...size)); columns[at].push(x); size[at] += x.list.length + 2; }
  return (
    <View style={styles.columns}>
      {columns.map((column, i) => (
        <View key={i} style={styles.column}>
          {column.map(({ g, list }) => (
            <Card key={g} style={styles.card}>
              <View style={styles.head}><Label>{GROUP_NAME[g]}</Label><T size="xs" tone="soft" style={styles.says}>{width < 560 ? '' : GROUP_SAYS[g]}</T><T size="xs" tone="soft" mono>{list.length}</T></View>
              {list.map((s) => <SkillLine key={s.id} skill={s} data={data} onOpen={() => onOpen(s.id)} />)}
            </Card>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0, gap: Spacing.three },
  card: { gap: 4, paddingVertical: 16 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two, marginBottom: 4 },
  says: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4, paddingVertical: 7, paddingHorizontal: 6, marginLeft: -6, borderRadius: Radius.control },
  words: { flex: 1, minWidth: 0 },
  more: { width: 28, height: 34, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
});
