// How well a person knows a skill: one choice, changed where it is shown. `WayDrop` is the small button on a
// skill that opens the four choices; `WayPick` shows them all, for a form.
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Chevron, Drop, MenuItem } from '@/components/popover';
import { T } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { WAYS, wayName, waySays, wayRank, type SkillGroup, type Way } from '@/data/skill-groups';
import { useTheme } from '@/hooks/use-theme';

import { STEPS } from './model';

/** Three small bars, or an open book while it is being learned. */
export function WayMark({ way }: { way: Way | '' }) {
  const theme = useTheme(), rank = wayRank(way);
  if (way === 'learning') return <Icon name="book-open" size={13} color={theme.accent} />;
  return <View aria-hidden style={styles.bars}>{STEPS.map((n) => <View key={n} style={[styles.bar, { height: 4 + n * 3, backgroundColor: n <= rank ? Brand.teal : theme.edge }]} />)}</View>;
}

/** `short` leaves the words to the line beside it, for a phone. */
export function WayDrop({ way, onChange, name, group, short }: { short?: boolean; group?: SkillGroup; way: Way | ''; onChange: (way: Way | '') => void; name: string }) {
  const theme = useTheme();
  return (
    <Drop bare width={270} hint={`${name}: ${way ? wayName(way, group) : 'how well is not said'}. Change`}
      label={(open) => (
        <View style={[styles.drop, { borderColor: open ? theme.text : way ? 'transparent' : theme.edge, backgroundColor: way ? theme.sunken : 'transparent' }, !way && styles.empty]}>
          {way !== '' && <WayMark way={way} />}
          {!(short && way) && <T size="xs" tone={way ? 'text' : 'soft'} numberOfLines={1}>{way ? wayName(way, group) : 'How well?'}</T>}
          <Chevron open={open} size={12} />
        </View>
      )}
      menu={(close) => <>
        {WAYS.map((w) => <MenuItem key={w} selected={w === way} note={waySays(w, group)} onPress={() => { close(); if (w !== way) onChange(w); }}>{wayName(w, group)}</MenuItem>)}
        {way !== '' && <MenuItem icon="x" onPress={() => { close(); onChange(''); }}>Take this off</MenuItem>}
      </>} />
  );
}

export function WayPick({ way, onChange, label = 'How well do you know it?', group }: { group?: SkillGroup; way: Way | ''; onChange: (way: Way | '') => void; label?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.pick} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <T size="sm" style={styles.label}>{label}</T>
      <View style={styles.grid}>
        {WAYS.map((w) => {
          const on = w === way;
          return (
            <Pressable key={w} onPress={() => onChange(on ? '' : w)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${wayName(w, group)}. ${waySays(w, group)}`}
              style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.choice, { borderColor: on ? theme.text : hovered ? theme.faint : theme.edge, backgroundColor: on ? theme.sunken : theme.raised }]}>
              <View style={styles.head}><WayMark way={w} /><T size="sm" bold={on}>{wayName(w, group)}</T></View>
              <T size="xs" tone="soft">{waySays(w, group)}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 13 },
  bar: { width: 4, borderRadius: 1.5 },
  drop: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 9 },
  empty: { borderStyle: 'dashed' },
  pick: { gap: 6 },
  label: { fontWeight: 500 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: { flexGrow: 1, flexBasis: 165, borderWidth: 1, borderRadius: Radius.control, paddingVertical: 9, paddingHorizontal: 11, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 7 },
});
