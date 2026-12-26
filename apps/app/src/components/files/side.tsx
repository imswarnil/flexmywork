// Beside and above the files: the folder tree, the path back up, and how much space is used.
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Card, Label, Progress, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Folder, Space } from '@/data/documents';
import { sizeText } from '@/data/next';
import { useTheme } from '@/hooks/use-theme';

import { ALL, SOON, childrenOf, pathOf, starterIn } from './rules';

const byName = (a: Folder, b: Folder) => a.name.localeCompare(b.name, undefined, { numeric: true });

export function Tree({ folders, place, count, soon, all, onGo }: { folders: Folder[]; place: string; /** Files in a folder and the folders in it. */ count: (id: string) => number; soon: number; all: number; onGo: (place: string) => void }) {
  const theme = useTheme();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const way = pathOf(folders, place).map((f) => f.id);
  const line = (id: string, name: string, icon: IconName, n: number, deep: number, inside?: Folder[], into = true) => {
    const on = place === id, isOpen = open[id] ?? way.includes(id);
    return (
      <Row key={id || 'top'} gap={0} style={[styles.line, { marginLeft: deep * 14 }, on && { backgroundColor: theme.backgroundSelected }]} {...({ dataSet: into ? { into: id } : {} } as object)}>
        {inside?.length ? <Pressable onPress={() => setOpen({ ...open, [id]: !isOpen })} accessibilityRole="button" accessibilityLabel={`${isOpen ? 'Close' : 'Open'} ${name} in the list`} aria-expanded={isOpen} hitSlop={4} style={styles.twist}><Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={13} tone="soft" /></Pressable> : <View style={styles.twist} />}
        <Pressable onPress={() => onGo(id)} accessibilityRole="button" accessibilityLabel={`${name}, ${n}`} aria-current={on ? 'page' : undefined} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.go, hovered && !on && { backgroundColor: theme.backgroundSelected }]}>
          <Icon name={icon} size={15} tone={on ? 'text' : 'soft'} />
          <T size="sm" bold={on} numberOfLines={1} style={styles.flex}>{name}</T>
          {n > 0 && <T size="xs" tone="soft">{n}</T>}
        </Pressable>
      </Row>
    );
  };
  const branch = (parent: string, deep: number) => childrenOf(folders, parent).sort(byName).map((f) => {
    const inside = childrenOf(folders, f.id);
    return <Fragment key={f.id}>{line(f.id, f.name, place === f.id ? 'folder-minus' : 'folder', count(f.id), deep, inside)}{inside.length > 0 && (open[f.id] ?? way.includes(f.id)) && branch(f.id, deep + 1)}</Fragment>;
  });
  return (
    <View accessibilityLabel="Folders" role="navigation" style={styles.tree}>
      {line('', 'Documents', 'home', 0, 0)}
      {branch('', 0)}
      <View style={[styles.rule, { backgroundColor: theme.line }]} />
      {line(ALL, 'All files', 'layers', all, 0, undefined, false)}
      {soon > 0 && line(SOON, 'Runs out soon', 'clock', soon, 0, undefined, false)}
    </View>
  );
}

/** Documents / Payslips / This year. Every step can be pressed, and things can be dropped on it. */
export function Crumbs({ folders, place, onGo }: { folders: Folder[]; place: string; onGo: (place: string) => void }) {
  const special = place === ALL ? 'All files' : place === SOON ? 'Runs out soon' : starterIn(place)?.name;
  const steps = [{ id: '', name: 'Documents' }, ...(special ? [{ id: place, name: special }] : pathOf(folders, place))];
  return (
    <Row gap={2} accessibilityLabel="Where you are" role="navigation" style={styles.crumbs}>
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <Fragment key={s.id}>
            {i > 0 && <Icon name="chevron-right" size={14} tone="soft" />}
            <Pressable onPress={() => onGo(s.id)} disabled={last} accessibilityRole="button" aria-current={last ? 'page' : undefined} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.crumb, hovered && !last && styles.under]} {...({ dataSet: last ? {} : { into: s.id } } as object)}>
              <T size={last ? 'lg' : 'sm'} bold={last} tone={last ? 'text' : 'soft'} numberOfLines={1}>{s.name}</T>
            </Pressable>
          </Fragment>
        );
      })}
    </Row>
  );
}

export function SpaceUsed({ space, note, bare }: { space: Space; note?: string; bare?: boolean }) {
  const part = space.used / space.max;
  const body = <><Row style={styles.between}><Label>Space</Label><T size="xs" tone="soft">{space.used ? sizeText(space.used) : 'None'} of {sizeText(space.max).replace('.0', '')}</T></Row><Progress value={Math.max(part, space.used ? 0.01 : 0)} color={part > 0.9 ? '#ff5a1f' : undefined} />{part > 0.9 && <T size="xs" tone="soft">Nearly full. Remove what you no longer need.</T>}{note && <T size="xs" tone="soft">{note}</T>}</>;
  return bare ? <View style={styles.space}>{body}</View> : <Card style={styles.space}>{body}</Card>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  tree: { gap: 1 },
  line: { flexWrap: 'nowrap', borderRadius: 10 },
  twist: { width: 20, height: 30, alignItems: 'center', justifyContent: 'center' },
  go: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 7, paddingHorizontal: 6, borderRadius: 10 },
  rule: { height: 1, marginVertical: Spacing.two },
  crumbs: { flexShrink: 1, minWidth: 0, marginLeft: -5 },
  crumb: { paddingVertical: 3, paddingHorizontal: 5, borderRadius: 8, maxWidth: 260 },
  under: { opacity: 0.7 },
  between: { justifyContent: 'space-between' },
  space: { gap: 6 },
});
