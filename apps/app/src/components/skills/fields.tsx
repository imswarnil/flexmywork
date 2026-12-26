// The four things said about a skill, the same when it is added and when it is changed: how well,
// when it was last used, whether in real work, and whether it is still being learned. A skill being
// learned has no level: the choice is shown but shut, with the reason.
import { Pressable, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { T, Toggle } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { LEVELS, LEVEL_SAYS, cap, thisMonth, type Level } from './model';

/** Four steps. Press one to set it, press the same one again to take it off. Without `onChange` it only shows. */
export function LevelBar({ value, onChange, off, name = '' }: { value: Level | ''; onChange?: (v: Level | '') => void; off?: boolean; name?: string }) {
  const theme = useTheme();
  const at = value ? LEVELS.indexOf(value) : -1;
  const step = (l: Level, i: number) => <View style={[onChange ? styles.stepTall : styles.step, { backgroundColor: i <= at && !off ? Brand.teal : theme.backgroundSelected }]} />;
  return (
    <View accessibilityRole={onChange ? 'radiogroup' : undefined} accessibilityLabel={`${name ? `${name}: ` : ''}${value && !off ? cap(value) : 'no level'}`} style={[styles.bar, off && styles.off]}>
      {LEVELS.map((l, i) => (onChange
        ? <Pressable key={l} disabled={off} onPress={() => onChange(l === value ? '' : l)} accessibilityRole="radio" accessibilityState={{ checked: l === value, disabled: off }} accessibilityLabel={cap(l)} style={[styles.press, l === 'intermediate' && styles.wider]}>{step(l, i)}<T size="xs" bold={l === value && !off} tone={l === value && !off ? 'text' : 'soft'} numberOfLines={1}>{cap(l)}</T></Pressable>
        : <View key={l} style={styles.flex}>{step(l, i)}</View>))}
    </View>
  );
}

export type Values = { level: Level | ''; lastUsed: string; handsOn: boolean; wantToLearn: boolean };
export function SkillFields({ value: v, onChange, logSays }: { value: Values; onChange: (patch: Partial<Values>) => void; logSays?: string }) {
  return (
    <View style={styles.fields}>
      <Toggle icon="book-open" on={v.wantToLearn} onChange={(wantToLearn) => onChange(wantToLearn ? { wantToLearn, level: '' } : { wantToLearn })}>I am learning this</Toggle>
      <View style={styles.group}>
        <T size="sm">How well</T>
        <LevelBar value={v.level} off={v.wantToLearn} onChange={(level) => onChange({ level })} />
        <T size="xs" tone="soft">{v.wantToLearn ? 'No level while you are learning it. Switch learning off to set one.' : v.level ? `${LEVEL_SAYS[v.level]}.` : 'Not set. Press one if you want it shown.'}</T>
      </View>
      <Toggle icon="tool" on={v.handsOn} onChange={(handsOn) => onChange({ handsOn })}>I have used it in real work</Toggle>
      <DateField mode="month" label="Last used" value={v.lastUsed} max={thisMonth()} onChange={(lastUsed) => onChange({ lastUsed })} placeholder={logSays || 'Pick a month'} emptyLabel={logSays ? 'Use what my log says' : 'Clear'} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fields: { gap: Spacing.two + 4 },
  group: { gap: 6 },
  bar: { flexDirection: 'row', gap: 4, minWidth: 0 },
  off: { opacity: 0.45 },
  press: { flex: 1, minWidth: 0, gap: 4, paddingVertical: 4 },
  wider: { flex: 1.35 },
  step: { height: 5, borderRadius: 3 },
  stepTall: { height: 8, borderRadius: 4 },
});
