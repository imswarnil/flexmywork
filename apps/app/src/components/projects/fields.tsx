// Three fields the project form is made of: a list written one line at a time, skills picked from the
// person's own (or added there and then), and the project's icon.
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { Picture } from '@/components/gallery';
import { Icon } from '@/components/icon';
import { ProjectMark, type Marked } from '@/components/marks';
import { Picker, type Option } from '@/components/picker';
import { IconButton } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Pill, Row, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { PROJECT_ICONS, type ProjectIcon } from '@/data/project-icons';
import { PROFILE } from '@/data/sample';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { useLive } from '@/lib/session';

/** One line per row. Enter starts the next, Backspace in an empty one takes it away, and several pasted lines become several rows. */
export function LinesField({ label, hint, lines, onChange, max, maxLength, placeholder }: { label: string; hint?: string; lines: string[]; onChange: (lines: string[]) => void; max: number; maxLength: number; placeholder: string }) {
  const theme = useTheme();
  const boxes = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const shown = lines.length ? lines : [''];
  const focus = (i: number) => setTimeout(() => boxes.current[i]?.focus(), 0);
  const write = (i: number, text: string) => {
    const parts = text.split('\n');
    if (parts.length === 1) { onChange(shown.map((l, k) => (k === i ? text : l))); return; }
    onChange([...shown.slice(0, i), ...parts.map((p) => p.replace(/^\s*[-*•]\s+/, '').slice(0, maxLength)), ...shown.slice(i + 1)].slice(0, max));
    focus(Math.min(max - 1, i + parts.length - 1));
  };
  const drop = (i: number) => { onChange(shown.filter((_, k) => k !== i)); focus(Math.max(0, i - 1)); };
  return (
    <View style={styles.field} accessibilityLabel={label}>
      <T size="sm" style={styles.label}>{label}</T>
      <View style={[styles.lines, { borderColor: theme.edge, backgroundColor: theme.raised }]}>
        {shown.map((l, i) => (
          <View key={i} style={styles.line}>
            <View style={[styles.bullet, { backgroundColor: l.trim() ? theme.text : theme.edge }]} aria-hidden />
            <TextInput ref={(el) => { boxes.current[i] = el; }} value={l} onChangeText={(t) => write(i, t)} multiline numberOfLines={1} maxLength={l.length > maxLength ? undefined : maxLength + 2000} placeholder={i === 0 ? placeholder : 'Another'} placeholderTextColor={theme.textSecondary} accessibilityLabel={`${label}, line ${i + 1}`}
              onKeyPress={(e) => { if (e.nativeEvent.key === 'Backspace' && l === '' && shown.length > 1) { e.preventDefault(); drop(i); } }}
              style={[styles.lineInput, { color: theme.text }]} />
            {l !== '' && <IconButton icon="x" size={28} tone="soft" label={`Remove line ${i + 1}`} onPress={() => drop(i)} />}
          </View>
        ))}
        {shown.length < max && shown[shown.length - 1] !== '' && <Pressable onPress={() => { onChange([...shown, '']); focus(shown.length); }} accessibilityRole="button" style={styles.more}><Icon name="plus" size={14} tone="soft" /><T size="sm" tone="soft">Add a line</T></Pressable>}
      </View>
      {hint && <T size="xs" tone="soft">{hint}</T>}
    </View>
  );
}

/** The person's skills as rows of a dropdown, whoever they are. */
export function useSkillOptions(also: string[] = []): Option[] {
  const live = useLive();
  const { skills } = useWork();
  const mine: Option[] = live ? skills.map((k) => ({ id: k.name, label: k.name, icon: k.icon, note: k.level })) : PROFILE.skills.map((k) => ({ id: k, label: k }));
  return [...mine, ...also.filter((k) => !mine.some((o) => o.id.toLowerCase() === k.toLowerCase())).map((k) => ({ id: k, label: k, note: 'new' }))];
}

export function SkillsField({ value, onChange, max = 20 }: { value: string[]; onChange: (names: string[]) => void; max?: number }) {
  const options = useSkillOptions(value);
  const flip = (name: string) => onChange(value.includes(name) ? value.filter((x) => x !== name) : value.length < max ? [...value, name] : value);
  return (
    <View style={styles.field}>
      <T size="sm" style={styles.label}>Skills and technology</T>
      <Row gap={6}>
        {value.map((k) => <Pill key={k} lead={<SkillIcon name={k} icon={options.find((o) => o.id === k)?.icon} size={13} />} onRemove={() => flip(k)}>{k}</Pill>)}
        <Picker icon="award" hint="Skills used on this project" label={value.length ? 'Add or remove' : 'Pick your skills'} value={value} options={options} onPick={flip} onAdd={(name) => { const known = options.find((o) => o.label.toLowerCase() === name.toLowerCase()); flip(known?.id ?? name.slice(0, 40)); }} many skills empty="No skills yet. Type one to add it." />
      </Row>
      <T size="xs" tone="soft">A new one is added to your skills too.</T>
    </View>
  );
}

/** A drawing from the set, one of the project's own pictures, or the one that fits by itself. */
export function IconField({ project, pictures, onChange }: { project: Marked & { iconImage: string }; pictures: Picture[]; onChange: (patch: { icon: string; iconImage: string }) => void }) {
  const theme = useTheme();
  const auto = !project.icon && !project.iconImage;
  const cell = (on: boolean) => [styles.cell, { borderColor: on ? theme.text : 'transparent', backgroundColor: on ? theme.backgroundSelected : 'transparent' }];
  return (
    <View style={styles.field}>
      <T size="sm" style={styles.label}>Icon</T>
      <Row gap={Spacing.three} style={styles.nowrap}>
        <ProjectMark project={project} size={56} />
        <View style={styles.flex}><T size="sm" tone="soft">{auto ? 'This one fits its name and skills. Pick another if you like.' : project.iconImage ? 'One of your pictures.' : 'Your pick.'}</T>{!auto && <Row><Pill icon="rotate-ccw" onPress={() => onChange({ icon: '', iconImage: '' })}>Let it fit by itself</Pill></Row>}</View>
      </Row>
      <View style={styles.cells} accessibilityRole="radiogroup" accessibilityLabel="Icon of this project">
        {(Object.keys(PROJECT_ICONS) as ProjectIcon[]).map((name) => {
          const on = !project.iconImage && project.icon === name;
          return <Pressable key={name} onPress={() => onChange({ icon: name, iconImage: '' })} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={name} {...({ title: name } as object)} style={cell(on)}><MaterialCommunityIcons name={PROJECT_ICONS[name]} size={21} color={on ? theme.text : theme.textSecondary} /></Pressable>;
        })}
      </View>
      {pictures.length > 0 && <View style={styles.cells} accessibilityLabel="Or one of its pictures">
        {pictures.map((p, i) => <Pressable key={p.fileId} onPress={() => onChange({ icon: '', iconImage: p.fileId })} accessibilityRole="radio" accessibilityState={{ checked: project.iconImage === p.fileId }} accessibilityLabel={`Use picture ${i + 1} as the icon`} style={cell(project.iconImage === p.fileId)}><ProjectMark project={{ ...project, iconUrl: p.url }} size={30} /></Pressable>)}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 6 },
  nowrap: { flexWrap: 'nowrap' },
  field: { gap: 6, alignSelf: 'stretch', minWidth: 0 },
  label: { fontWeight: 500 },
  lines: { borderWidth: 1, borderRadius: Radius.control, paddingVertical: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, paddingLeft: 12, paddingRight: 6, minHeight: 34 },
  bullet: { width: 5, height: 5, borderRadius: 3 },
  lineInput: { flex: 1, minWidth: 0, fontSize: 15.5, lineHeight: 22, paddingVertical: 5, paddingHorizontal: 0, borderWidth: 0, ...({ outlineStyle: 'none', resize: 'none', fieldSizing: 'content' } as object) },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, alignSelf: 'flex-start' },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  cell: { width: 40, height: 40, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
