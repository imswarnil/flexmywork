// Where something is: a box that offers places while a person types. Anything may be typed; the list only saves the typing.
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius } from '@/constants/theme';
import { findPlaces, landOf, lastPart } from '@/data/find-places';
import { usePlaces } from '@/data/places';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

import { Float } from './float';
import { Icon } from './icon';
import { Field, T } from './ui';

type Props = { id?: string; label: string; value: string; onChange: (place: string) => void; placeholder?: string; hint?: string; maxLength?: number; box?: StyleProp<ViewStyle>; /** Offers Remote too. */ remote?: boolean; /** Several, with commas between them: only the city is filled in. */ many?: boolean };
type Keys = { nativeEvent: { key: string }; preventDefault?: () => void };
export function PlaceField({ id, label, value, onChange, placeholder, hint, maxLength = 80, box, remote, many }: Props) {
  const theme = useTheme(), under = useRef<ComponentRef<typeof View>>(null), { profile } = useStore();
  const [on, setOn] = useState(false), [at, setAt] = useState(-1), places = usePlaces(on);
  const { before, now } = many ? lastPart(value) : { before: '', now: value };
  const found = findPlaces(places, now, landOf(profile.place ?? '')).map((p) => (many ? p.city : p.name)), typed = now.trim().toLowerCase();
  const all = [...(remote && typed && 'remote'.startsWith(typed) ? ['Remote'] : []), ...new Set(found)], list = on && !all.some((p) => p.toLowerCase() === typed) ? all : [];
  const pick = (name: string) => { onChange(`${before}${before ? ' ' : ''}${name}`.slice(0, maxLength)); setAt(-1); if (!many) setOn(false); };
  const keys = (e: Keys) => {
    const { key } = e.nativeEvent;
    if (!list.length) return;
    if (key === 'ArrowDown' || key === 'ArrowUp') { e.preventDefault?.(); setAt((i) => (key === 'ArrowDown' ? (i + 1) % list.length : i <= 0 ? list.length - 1 : i - 1)); }
    else if (key === 'Enter' && at >= 0) { e.preventDefault?.(); pick(list[at]); }
    else if (key === 'Escape') { (e as unknown as { stopPropagation?: () => void }).stopPropagation?.(); setOn(false); }
  };
  return (
    <View ref={under} style={box}>
      <Field id={id} label={label} value={value} onChangeText={(v) => { onChange(v); setOn(true); setAt(-1); }} onFocus={() => setOn(true)} onBlur={() => setOn(false)} onKeyPress={keys as never} maxLength={maxLength} placeholder={placeholder} hint={hint} autoComplete="off" autoCorrect={false}
        {...({ role: 'combobox', 'aria-expanded': list.length > 0, 'aria-autocomplete': 'list' } as object)} />
      {list.length > 0 && <Float under={under}>
        <View accessibilityRole="list" aria-label="Places" style={[styles.list, { backgroundColor: theme.raised, borderColor: theme.line, boxShadow: theme.float }]}>
          {list.map((name, i) => (
            <Pressable key={name} onPress={() => pick(name)} tabIndex={-1} accessibilityLabel={name} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.row, (hovered || i === at) && { backgroundColor: theme.hover }]}>
              <Icon name={name === 'Remote' ? 'wifi' : 'map-pin'} size={14} tone="soft" /><T size="sm" numberOfLines={1} style={styles.name}>{name}</T>
            </Pressable>
          ))}
          <T size="xs" tone="soft" style={styles.from}>Places from GeoNames, CC BY 4.0</T>
        </View>
      </Float>}
    </View>
  );
}
const styles = StyleSheet.create({
  list: { borderWidth: 1, borderRadius: Radius.control, padding: 5, gap: 1, minWidth: 220 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 38, borderRadius: 8, paddingHorizontal: 9 },
  name: { flex: 1 },
  from: { paddingHorizontal: 9, paddingTop: 5, paddingBottom: 3 },
});
