// Drop-down menus. `Drop` is a button that opens a small panel right under itself; the panel is
// drawn above everything else (in a Modal), so it is never cut off by the page it sits on.
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Rect = { x: number; y: number; w: number; h: number };

export function Popover({ at, onClose, width = 240, children }: { at: Rect | null; onClose: () => void; width?: number; children: ReactNode }) {
  const theme = useTheme();
  const win = useWindowDimensions();
  if (!at) return null;
  const w = Math.min(width, win.width - 16);
  const left = Math.max(8, Math.min(at.x, win.width - w - 8));
  const down = at.y + at.h < win.height * 0.62;
  const place = down ? { top: at.y + at.h + 6, maxHeight: win.height - at.y - at.h - 14 } : { bottom: win.height - at.y + 6, maxHeight: at.y - 14 };
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close menu" />
      <View style={[styles.pop, { left, width: w, backgroundColor: theme.backgroundElement, borderColor: theme.line }, place]}>
        <ScrollView contentContainerStyle={styles.inner}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

/** A button that opens a menu under itself. `menu` gets a function that closes it. `bare` drops the button look. */
export function Drop({ label, menu, width, bare, style, hint, attrs }: { label: ReactNode; menu: (close: () => void) => ReactNode; width?: number; bare?: boolean; style?: StyleProp<ViewStyle>; hint?: string; attrs?: object }) {
  const theme = useTheme();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [at, setAt] = useState<Rect | null>(null);
  const close = () => setAt(null);
  return (
    <>
      <Pressable ref={ref} {...attrs} accessibilityRole="button" accessibilityLabel={hint} onPress={() => ref.current?.measureInWindow((x: number, y: number, w: number, h: number) => setAt({ x, y, w, h }))}
        style={bare ? style : [styles.tool, { borderColor: at ? theme.text : theme.line, backgroundColor: theme.backgroundElement }, style]}>
        {typeof label === 'string' ? <T size="sm">{label}  <T size="xs" tone="soft">▾</T></T> : label}
      </Pressable>
      <Popover at={at} onClose={close} width={width}>{at ? menu(close) : null}</Popover>
    </>
  );
}

/** One row in a menu. */
export function MenuItem({ children, note, selected, onPress, danger }: { children: ReactNode; note?: string; selected?: boolean; onPress: () => void; danger?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="menuitem" style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.item, (selected || hovered || pressed) && { backgroundColor: theme.backgroundSelected }]}>
      <View style={styles.flex}>
        <T size="sm" bold={selected} style={danger && { color: '#c2410c' }}>{children}</T>
        {note ? <T size="xs" tone="soft">{note}</T> : null}
      </View>
      {selected && <T size="sm" style={{ color: Brand.teal }}>✓</T>}
    </Pressable>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <T size="xs" tone="soft" mono style={styles.label}>{children}</T>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 1 },
  pop: { position: 'absolute', borderWidth: 1, borderRadius: 14, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 10 } },
  inner: { padding: 6, gap: 2 },
  tool: { borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 9 },
  label: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 2 },
});
