// One place on a project's page: its picture, its name, a button to change it, and what is in it. An empty one stays there and
// asks for what belongs in it, so a person sees where everything goes.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { IconButton } from '@/components/popover';
import { Button, Card, Label, Row, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Section({ icon, title, ask, add, empty, onEdit, children }: { icon: IconName; title: string; /** Asked while it is empty. */ ask: string; /** The button of an empty one. */ add: string; empty: boolean; onEdit: () => void; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <Card>
      <Row style={styles.head}>
        <View style={[styles.tile, { backgroundColor: empty ? theme.sunken : theme.accentBg }]}><Icon name={icon} size={16} color={empty ? theme.textSecondary : theme.accentText} /></View>
        <View style={styles.flex}><Label>{title}</Label></View>
        {!empty && <IconButton icon="edit-2" size={32} tone="soft" label={`Change: ${title}`} onPress={onEdit} />}
      </Row>
      {empty && <><T size="sm" tone="soft">{ask}</T><Row><Button quiet icon="plus" onPress={onEdit}>{add}</Button></Row></>}
      {children}
    </Card>
  );
}

/** What was done, as numbered steps with a line that joins them. */
export function Steps({ steps }: { steps: string[] }) {
  const theme = useTheme();
  return (
    <View>
      {steps.map((s, i) => (
        <View key={s} style={styles.step}>
          <View style={styles.rail}>
            <View style={[styles.number, { backgroundColor: theme.text }]}><T size="xs" bold style={{ color: theme.background }}>{i + 1}</T></View>
            {i < steps.length - 1 && <View style={[styles.line, { backgroundColor: theme.line }]} />}
          </View>
          <T style={[styles.flex, i < steps.length - 1 && styles.words]}>{s}</T>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { flexWrap: 'nowrap', gap: Spacing.two + 2 },
  tile: { width: 32, height: 32, borderRadius: Radius.control, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', gap: Spacing.two + 4 },
  rail: { alignItems: 'center' },
  number: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flex: 1, minHeight: Spacing.two + 2, marginVertical: 3 },
  words: { paddingBottom: Spacing.three },
});
