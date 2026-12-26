// The small pieces of the import review: how sure we are, a field that shows where it was read, a
// labelled group, a pill that can be ticked.
import { createContext, useContext, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Icon, type IconName } from '@/components/icon';
import { Card, Field, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Read, Sure } from '@/data/import-api';
import { useTheme } from '@/hooks/use-theme';

/** Shows a stretch of the resume in the pane beside the review. */
export const Look = createContext<(line: number | null, to?: number) => void>(() => {});
export const useLook = () => useContext(Look);
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

const SURE: Record<Sure, [string, IconName]> = { sure: ['Sure', 'check'], check: ['Check this', 'eye'], none: ['Could not tell', 'help-circle'] };
export function Certainty({ sure, small }: { sure: Sure; small?: boolean }) {
  const theme = useTheme(), [words, icon] = SURE[sure];
  const [bg, color] = sure === 'sure' ? [theme.okBg, theme.okText] : sure === 'check' ? [theme.warnBg, theme.warnText] : [theme.backgroundSelected, theme.textSecondary];
  return <View style={[styles.sure, { backgroundColor: bg }]} accessibilityLabel={words}><Icon name={icon} size={11} color={color} />{!small && <T size="xs" style={{ color }}>{words}</T>}</View>;
}

/** One thing we read, open to change. Going to it shows its line in the resume. */
export function ReadField({ label, read, onChange, tall, action, box, quietNone }: { label: string; read: Read; onChange: (v: string) => void; tall?: boolean; action?: ReactNode; box?: object; /** An empty field is normal here, so nothing is said. */ quietNone?: boolean }) {
  const look = useLook();
  return (
    <View style={[styles.field, box]}>
      <Row style={styles.head}><T size="xs" tone="soft">{label}</T>{!(quietNone && read.sure === 'none') && <Certainty sure={read.sure} />}</Row>
      <Field accessibilityLabel={label} value={read.value} onChangeText={onChange} tall={tall} onFocus={() => look(read.line)} placeholder={read.sure === 'none' ? 'Not found. Write it here' : ''} />
      {action}
    </View>
  );
}
export function ReadMonth({ label, read, onChange, empty }: { label: string; read: Read; onChange: (v: string) => void; empty?: string }) {
  const look = useLook();
  const over = Platform.OS === 'web' ? ({ onFocus: () => look(read.line) } as object) : {};
  return (
    <View style={styles.month} {...over}>
      <Row style={styles.head}><T size="xs" tone="soft">{label}</T>{(read.value !== '' || !empty) && <Certainty sure={read.sure} small />}</Row>
      <DateField mode="month" value={read.value} onChange={onChange} placeholder={empty ?? 'Pick a month'} />
    </View>
  );
}

export function Group({ title, note, action, children }: { title: string; note?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card style={styles.group}>
      <Row style={styles.between}>
        <View style={styles.titles}><T size="lg" bold accessibilityRole="header">{title}</T>{note && <T size="sm" tone="soft">{note}</T>}</View>
        {action}
      </Row>
      {children}
    </Card>
  );
}
/** A quiet word that does something. */
export function Act({ children, icon, onPress, label }: { children: ReactNode; icon?: IconName; onPress: () => void; label?: string }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.act, pressed && styles.pressed]} hitSlop={6}>{icon && <Icon name={icon} size={13} tone="soft" />}<T size="sm" style={styles.under}>{children}</T></Pressable>;
}

const styles = StyleSheet.create({
  sure: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  field: { gap: 4, flexGrow: 1, flexBasis: 240, minWidth: 0 },
  month: { gap: 4, flexGrow: 1, flexBasis: 150, maxWidth: 260 },
  head: { justifyContent: 'space-between', flexWrap: 'nowrap', minHeight: 18 },
  group: { gap: Spacing.three },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  titles: { flexShrink: 1, gap: 2 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  under: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.7 },
});
