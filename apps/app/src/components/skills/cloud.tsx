// The skills as words, bigger the more the log shows each one. One look says what the log is really about.
import { Pressable, StyleSheet, View } from 'react-native';

import { SkillIcon } from '@/components/skill-icon';
import { Card, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { wayName, wayOf } from '@/data/skill-groups';
import { useTheme } from '@/hooks/use-theme';

import { entriesText, groupOf, type Skill, type SkillData } from './model';

const SIZES = [14.5, 17, 20, 24, 29];
export function SkillCloud({ skills, data, onOpen }: { skills: Skill[]; data: SkillData; onOpen: (id: string) => void }) {
  const theme = useTheme(), most = Math.max(1, ...skills.map((s) => data.seen(s).count));
  return (
    <Card>
      <View style={styles.cloud} accessibilityRole="list">
        {[...skills].sort((a, b) => a.name.localeCompare(b.name)).map((s) => {
          const { count } = data.seen(s), way = wayOf(s), size = SIZES[Math.round((count / most) * 4)];
          return (
            <Pressable key={s.id} onPress={() => onOpen(s.id)} accessibilityRole="button" accessibilityLabel={`${s.name}, ${count ? entriesText(count) : 'not in your log yet'}`} {...({ title: [way && wayName(way, groupOf(s)), count ? entriesText(count) : ''].filter(Boolean).join(' · ') } as object)}
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.word, { borderColor: s.wantToLearn ? theme.edge : 'transparent', backgroundColor: s.wantToLearn ? 'transparent' : theme.sunken, paddingVertical: size * 0.3, paddingHorizontal: size * 0.6 }, s.wantToLearn && styles.learning, hovered && { backgroundColor: theme.backgroundSelected }]}>
              <SkillIcon name={s.name} icon={s.icon} size={Math.round(size * 1.15)} />
              <T bold={size > 19} style={{ fontSize: size, lineHeight: size * 1.3 }}>{s.name}</T>
            </Pressable>
          );
        })}
      </View>
      <T size="xs" tone="soft" style={styles.center}>Bigger means your log shows it more. A dashed line means you are learning it.</T>
    </Card>
  );
}
const styles = StyleSheet.create({
  cloud: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: Spacing.two + 2, paddingVertical: Spacing.three },
  word: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: Radius.card, maxWidth: '100%' },
  learning: { borderStyle: 'dashed' },
  center: { textAlign: 'center' },
});
