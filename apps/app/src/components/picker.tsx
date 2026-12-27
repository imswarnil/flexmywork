// A button that opens a list to pick from, with a box to search it. `Picker` is the small one in a row of
// buttons (the box you write an entry in); `Select` is as wide as the form it stands in. Long names are
// cut inside the button and shown whole in the list.
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon, type IconName } from './icon';
import { Chevron, Drop } from './popover';
import { SkillIcon } from './skill-icon';
import { Button, T, Warn } from './ui';

export type Option = { id: string; label: string; note?: string; icon?: string; /** A small picture before the words (components/marks). */ mark?: ReactNode };

/** A button that opens a list to pick from, with a box to search it and, when `onAdd` is given, a row
 *  that makes a new one from what was typed. `many` keeps it open so several can be ticked. */
export function Picker({ icon, label, hint, value, options, onPick, onAdd, empty, many, skills, width = 300, lead }: {
  icon: IconName; label: string; hint: string; value: string[]; options: Option[]; onPick: (id: string) => void;
  onAdd?: (name: string) => Promise<string | null> | void; empty: string; many?: boolean; skills?: boolean; width?: number; /** The picture on the button, in place of the icon. */ lead?: ReactNode;
}) {
  const theme = useTheme();
  const on = value.length > 0;
  return (
    <Drop bare scroll={false} width={width} hint={hint}
      label={(open) => (
        <View style={[styles.chip, { borderColor: open || on ? theme.text : theme.line, backgroundColor: theme.backgroundElement }]}>
          {lead ?? <Icon name={icon} size={13} tone={on ? 'text' : 'soft'} />}
          <T size="xs" bold={on} numberOfLines={1} style={styles.chipText}>{label}</T>
          <Chevron open={open} size={13} />
        </View>
      )}
      menu={(close) => <PickerList options={options} value={value} empty={empty} many={many} skills={skills} onAdd={onAdd} onPick={(id) => { onPick(id); if (!many) close(); }} close={close} />} />
  );
}

/** The list itself, for a menu with a button of its own. */
export function PickerList({ options, value, onPick, onAdd, empty, many, skills, close }: { options: Option[]; value: string[]; onPick: (id: string) => void; onAdd?: (name: string) => Promise<string | null> | void; empty: string; many?: boolean; skills?: boolean; close: () => void }) {
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const words = q.trim().toLowerCase();
  const shown = options.filter((o) => !words || `${o.label} ${o.note ?? ''}`.toLowerCase().includes(words));
  const exact = options.some((o) => o.label.toLowerCase() === words);
  const add = async () => {
    if (!onAdd || !words || busy) return;
    setBusy(true); setProblem(null);
    const said = await onAdd(q.trim());
    setBusy(false);
    if (said) { setProblem(said); return; }
    setQ('');
    if (!many) close();
  };
  const find = !!onAdd || options.length > 7;
  return (
    <View style={styles.picker}>
      {find && <View style={[styles.pickerSearch, { borderColor: theme.line }]}>
        <Icon name="search" size={14} tone="soft" />
        <TextInput value={q} onChangeText={setQ} autoFocus placeholder={onAdd ? 'Search, or type a new one' : 'Search'} placeholderTextColor={theme.textSecondary} accessibilityLabel="Search this list" maxLength={80}
          onSubmitEditing={() => { if (shown.length === 1) onPick(shown[0].id); else if (!exact) add(); }} style={[styles.pickerInput, { color: theme.text }]} />
      </View>}
      <ScrollView style={styles.pickerList} contentContainerStyle={styles.pickerInner} keyboardShouldPersistTaps="handled">
        {shown.map((o) => {
          const picked = value.includes(o.id);
          return (
            <Pressable key={o.id} onPress={() => onPick(o.id)} accessibilityRole="menuitem" accessibilityState={{ selected: picked }}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.option, (hovered || pressed || picked) && { backgroundColor: theme.backgroundSelected }]}>
              {o.mark}
              {skills && <SkillIcon name={o.label} icon={o.icon} size={16} />}
              <View style={styles.optionText}><T size="sm" bold={picked} numberOfLines={2}>{o.label}</T>{!!o.note && <T size="xs" tone="soft" numberOfLines={1}>{o.note}</T>}</View>
              {picked && <Icon name="check" size={15} color={Brand.teal} />}
            </Pressable>
          );
        })}
        {shown.length === 0 && !words && <T size="xs" tone="soft" style={styles.pickerNote}>{empty}</T>}
        {shown.length === 0 && !!words && !onAdd && <T size="xs" tone="soft" style={styles.pickerNote}>Nothing matches that.</T>}
        {onAdd && !!words && !exact && (
          <Pressable onPress={add} disabled={busy} accessibilityRole="menuitem" style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.option, (hovered || pressed) && { backgroundColor: theme.backgroundSelected }]}>
            <Icon name="plus" size={15} color={Brand.orange} />
            <T size="sm" bold style={styles.optionText} numberOfLines={1}>{busy ? 'Adding.' : `Add "${q.trim()}"`}</T>
          </Pressable>
        )}
        {problem && <Warn>{problem}</Warn>}
      </ScrollView>
      {many && <View style={[styles.pickerFoot, { borderColor: theme.line }]}><T size="xs" tone="soft" style={styles.optionText}>{value.length} picked</T><Button quiet onPress={close}>Done</Button></View>}
    </View>
  );
}

/** One of a list, as wide as the space it stands in. `none` is the first row and means no choice. */
export function Select({ label, value, options, onChange, onAdd, none, icon, placeholder = 'Choose one', empty = 'Nothing here yet.', lead }: {
  label?: string; value: string; options: Option[]; onChange: (id: string) => void; /** Lets a person type one that is not in the list. */ onAdd?: (name: string) => Promise<string | null> | void; none?: string; icon?: IconName; placeholder?: string; empty?: string; lead?: ReactNode;
}) {
  const theme = useTheme();
  const one = options.find((o) => o.id === value), said = one?.label ?? none ?? placeholder;
  return (
    <View style={styles.field}>
      {label && <T size="sm">{label}</T>}
      <Drop bare scroll={false} width={220} hint={`${label ?? placeholder}: ${said}`} style={styles.wide}
        label={(open) => (
          <View style={[styles.select, { borderColor: open ? theme.text : theme.edge, backgroundColor: theme.raised }]}>
            {lead ?? one?.mark ?? (icon && <Icon name={icon} size={15} tone="soft" />)}
            <T size="sm" tone={one ? 'text' : 'soft'} numberOfLines={1} style={styles.optionText}>{said}</T>
            <Chevron open={open} />
          </View>
        )}
        menu={(close) => <PickerList options={none ? [{ id: '', label: none }, ...options] : options} value={[value]} empty={empty} onAdd={onAdd} onPick={(id) => { close(); onChange(id); }} close={close} />} />
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 7, paddingVertical: 6, paddingHorizontal: 11, maxWidth: 220 },
  chipText: { flexShrink: 1 },
  field: { gap: 6, alignSelf: 'stretch', minWidth: 0 },
  wide: { alignSelf: 'stretch', minWidth: 0 },
  select: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 42, borderWidth: 1, borderRadius: Radius.control, paddingHorizontal: 12 },
  picker: { flexShrink: 1, maxHeight: 380 },
  pickerSearch: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two + 4, borderBottomWidth: 1 },
  pickerInput: { flex: 1, minWidth: 0, paddingVertical: Spacing.two + 2, fontSize: 15.5, ...({ outlineStyle: 'none' } as object) },
  pickerList: { flexGrow: 0 },
  pickerInner: { padding: 6, gap: 2 },
  pickerNote: { padding: Spacing.two + 2 },
  pickerFoot: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderTopWidth: 1, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two + 4 },
  option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 9 },
  optionText: { flex: 1, minWidth: 0 },
});
