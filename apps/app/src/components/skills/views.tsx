// The two ways to look at skills: a list with what is known about each one, and a cloud where a skill
// is bigger the more the log shows it (then the higher its level).
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { RemoveAsk } from '@/components/forms';
import { Icon } from '@/components/icon';
import { SkillIcon } from '@/components/skill-icon';
import { Pill, T, Warn } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { LevelBar, SkillFields } from './fields';
import { cap, lastOf, rankOf, type Skill, type SkillPatch, type Source } from './model';

const entries = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'} in your log`;

export function SkillRow({ skill, src, open, onOpen }: { skill: Skill; src: Source; open: boolean; onOpen: (open: boolean) => void }) {
  const theme = useTheme(), narrow = useWindowDimensions().width < 560;
  const [problem, setProblem] = useState<string | null>(null);
  const change = async (patch: Omit<SkillPatch, 'name'>) => setProblem(await src.save({ name: skill.name, ...patch }));
  const seen = src.seen(skill.name), last = lastOf(skill, seen);
  const facts = [last && `Last used ${dateLabel(last)}`, seen.count > 0 && entries(seen.count)].filter(Boolean).join(' · ');
  return (
    <View style={[styles.item, { borderColor: theme.line }]}>
      <Pressable onPress={() => onOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${skill.name}. ${open ? 'Close' : 'Change'}`}
        style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.line, hovered && { backgroundColor: theme.hover }]}>
        <SkillIcon name={skill.name} icon={skill.icon} size={38} />
        <View style={styles.words}>
          <View style={styles.name}><T bold>{skill.name}</T>{skill.handsOn && <Pill icon="tool">Hands-on</Pill>}{skill.wantToLearn && <Pill dot={Brand.sun}>Learning</Pill>}</View>
          <T size="sm" tone="soft">{facts || 'Not in your log yet'}</T>
        </View>
        {!skill.wantToLearn && <View style={[styles.level, narrow && styles.levelNarrow]}><T size="xs" tone="soft">{skill.level ? cap(skill.level) : 'No level'}</T><LevelBar name={skill.name} value={skill.level ?? ''} /></View>}
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} tone="soft" />
      </Pressable>
      {open && <View style={styles.edit}>
        <SkillFields value={{ level: skill.level ?? '', lastUsed: skill.lastUsed ?? '', handsOn: !!skill.handsOn, wantToLearn: skill.wantToLearn }} onChange={change} logSays={seen.last ? `${dateLabel(seen.last)}, from your log` : undefined} />
        <RemoveAsk what={skill.name} onRemove={() => src.remove(skill.id)} />
      </View>}
      {problem && <Warn>{problem}</Warn>}
    </View>
  );
}

const SIZES = [14.5, 17, 20, 24, 29];
export function SkillCloud({ skills, src, onPick }: { skills: Skill[]; src: Source; onPick: (id: string) => void }) {
  const theme = useTheme();
  const most = Math.max(1, ...skills.map((s) => src.seen(s.name).count));
  return (
    <View style={styles.cloud} accessibilityRole="list">
      {[...skills].sort((a, b) => a.name.localeCompare(b.name)).map((s) => {
        const { count } = src.seen(s.name);
        const size = SIZES[Math.min(4, Math.round((count / most) * 2.4 + rankOf(s) * 0.4))];
        return (
          <Pressable key={s.id} onPress={() => onPick(s.id)} accessibilityRole="button" accessibilityLabel={`${s.name}, ${count ? entries(count) : 'not in your log yet'}${s.level ? `, ${s.level}` : ''}`} {...({ title: [s.level && cap(s.level), count ? entries(count) : ''].filter(Boolean).join(' · ') } as object)}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.word, { borderColor: s.wantToLearn ? theme.edge : 'transparent', backgroundColor: s.wantToLearn ? 'transparent' : theme.sunken, paddingVertical: size * 0.3, paddingHorizontal: size * 0.6 }, s.wantToLearn && styles.learning, hovered && { backgroundColor: theme.backgroundSelected }]}>
            <SkillIcon name={s.name} icon={s.icon} size={Math.round(size * 1.15)} />
            <T bold={size > 19} style={{ fontSize: size, lineHeight: size * 1.3 }}>{s.name}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { borderTopWidth: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 6, paddingVertical: 12, paddingHorizontal: Spacing.two, marginHorizontal: -Spacing.two, borderRadius: Radius.control },
  words: { flex: 1, minWidth: 0, gap: 2 },
  name: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  level: { width: 112, gap: 5 },
  levelNarrow: { width: 76 },
  edit: { gap: Spacing.three, paddingTop: Spacing.two, paddingBottom: Spacing.three, maxWidth: 460 },
  cloud: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: Spacing.two + 2, paddingVertical: Spacing.three },
  word: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: Radius.card, maxWidth: '100%' },
  learning: { borderStyle: 'dashed' },
});
