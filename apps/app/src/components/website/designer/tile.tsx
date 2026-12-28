// A choice in the designer: a drawing or a sample with its name under it. Several of them with one heading are a group,
// where one is on. Used by the dock and by the bar of a section.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { say } from '../design';
import { Glyph, type GlyphKind, type Paint } from './glyph';

export function Tile({ label, on, onPress, width = 78, children, tip }: { label: string; on: boolean; onPress: () => void; width?: number; children: ReactNode; /** Said in place of the name by a screen reader. */ tip?: string }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={tip ?? label} style={({ pressed }) => [styles.tile, { width }, pressed && styles.pressed]}>
      {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
        <>
          <View style={[styles.frame, { borderColor: on ? Brand.orange : hovered ? theme.faint : theme.edge }]}>{children}</View>
          <T size="xs" bold={on} tone={on ? 'text' : 'soft'} numberOfLines={1} style={styles.name}>{label}</T>
        </>
      )}
    </Pressable>
  );
}
export function Group({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <View style={styles.group}>
      <T size="xs" bold>{label}</T>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>{children}</View>
      {note && <T size="xs" tone="soft" style={styles.note}>{note}</T>}
    </View>
  );
}
/** A list of names, each with its drawing. The first is what happens by itself. */
export function Choices({ label, kind, names, value, onChange, paint, note, says = say, width }: { label: string; kind: GlyphKind; names: readonly string[]; value?: string; onChange: (name: string) => void; paint: Paint; note?: string; says?: (name: string) => string; width?: number }) {
  return (
    <Group label={label} note={note}>
      {names.map((n) => <Tile key={n} label={says(n)} tip={`${label}: ${says(n)}`} width={width} on={(value ?? names[0]) === n} onPress={() => onChange(n)}><Glyph kind={kind} name={n} paint={paint} /></Tile>)}
    </Group>
  );
}

const styles = StyleSheet.create({
  tile: { gap: 4 },
  pressed: { opacity: 0.7 },
  frame: { borderWidth: 2, borderRadius: 10, overflow: 'hidden' },
  name: { textAlign: 'center' },
  group: { gap: 7 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { maxWidth: 420 },
});
