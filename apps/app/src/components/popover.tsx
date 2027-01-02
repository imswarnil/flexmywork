// Drop-down menus and windows. `Drop` is a button that opens a small panel right under itself; the
// panel is drawn above everything else (in a Modal), so it is never cut off by the page it sits on.
// Every one of them opens on a click and closes on a second click, a click anywhere outside, or Escape.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { data } from '@/components/editable';
import { Icon, type IconName } from '@/components/icon';
import { T } from '@/components/ui';
import { Shade, Stage } from '@/components/window-motion';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Rect = { x: number; y: number; w: number; h: number };

/** Escape closes whatever is open. The Modal does this itself on most platforms; this covers the rest. */
function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, onClose]);
}

export function Popover({ at, onClose, width = 240, children, scroll = true }: { at: Rect | null; onClose: () => void; width?: number; children: ReactNode; scroll?: boolean }) {
  const theme = useTheme();
  const win = useWindowDimensions();
  useEscape(!!at, onClose);
  if (!at) return null;
  // Never narrower than the button it belongs to, never wider than the window.
  const w = Math.min(Math.max(width, at.w), win.width - 16);
  // Lined up with the button's left edge, or its right edge when that would run off the window.
  const left = Math.max(8, Math.min(at.x + w > win.width - 8 ? at.x + at.w - w : at.x, win.width - w - 8));
  const down = at.y + at.h < win.height * 0.62;
  const place = down ? { top: at.y + at.h + 6, maxHeight: win.height - at.y - at.h - 14 } : { bottom: win.height - at.y + 6, maxHeight: at.y - 14 };
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close menu" {...({ tabIndex: -1 } as object)} />
      <View accessibilityRole="menu" style={[styles.pop, { left, width: w, backgroundColor: theme.raised, boxShadow: theme.float }, place]}>
        {scroll ? <ScrollView contentContainerStyle={styles.inner}>{children}</ScrollView> : children}
      </View>
    </Modal>
  );
}

/** A button that opens a menu under itself. `menu` gets a function that closes it. `bare` drops the
 *  button look. `icon` puts a picture before the words; the arrow at the end turns over while open. */
export function Drop({ label, menu, width, bare, style, hint, attrs, icon, scroll }: { label: ReactNode | ((open: boolean) => ReactNode); menu: (close: () => void) => ReactNode; width?: number; bare?: boolean; style?: StyleProp<ViewStyle>; hint?: string; attrs?: object; icon?: IconName; scroll?: boolean }) {
  const theme = useTheme();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [at, setAt] = useState<Rect | null>(null);
  const close = () => setAt(null);
  const toggle = () => (at ? close() : ref.current?.measureInWindow((x: number, y: number, w: number, h: number) => setAt({ x, y, w, h })));
  const shown = typeof label === 'function' ? label(!!at) : label;
  return (
    <>
      <Pressable ref={ref} {...attrs} accessibilityRole="button" accessibilityLabel={hint} accessibilityState={{ expanded: !!at }} onPress={toggle}
        style={({ pressed }) => [bare ? style : [styles.tool, { borderColor: at ? theme.text : theme.edge, backgroundColor: theme.raised, boxShadow: theme.lift }, style], pressed && styles.pressed]}>
        {typeof shown === 'string' ? <>{icon && <Icon name={icon} size={14} tone="soft" />}<T size="sm" numberOfLines={1} style={styles.toolText}>{shown}</T><Chevron open={!!at} /></> : shown}
      </Pressable>
      <Popover at={at} onClose={close} width={width} scroll={scroll}>{at ? menu(close) : null}</Popover>
    </>
  );
}

/** The small arrow at the end of anything that opens: down when shut, up when open. */
export function Chevron({ open, size = 14, color }: { open?: boolean; size?: number; color?: string }) {
  return <Icon name={open ? 'chevron-up' : 'chevron-down'} size={size} tone="soft" color={color} />;
}

/** One row in a menu. */
export function MenuItem({ children, note, selected, onPress, danger, icon }: { children: ReactNode; note?: string; selected?: boolean; onPress: () => void; danger?: boolean; icon?: IconName }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="menuitem" accessibilityState={selected === undefined ? undefined : { selected }} style={({ pressed, hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [styles.item, (selected || hovered || pressed || focused) && { backgroundColor: theme.backgroundSelected }]}>
      {icon && <Icon name={icon} size={15} color={danger ? theme.danger : undefined} tone={selected ? 'text' : 'soft'} />}
      <View style={styles.flex}>
        <T size="sm" bold={selected} style={danger && { color: theme.danger }}>{children}</T>
        {note ? <T size="xs" tone="soft">{note}</T> : null}
      </View>
      {selected && <Icon name="check" size={15} color={Brand.teal} />}
    </Pressable>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <T size="xs" tone="soft" mono style={styles.label}>{children}</T>;
}

/** A window in the middle of the page, with the page out of focus behind it. On a phone it comes up from the bottom edge. It is
 *  wide before it is tall: what would make it long stands in two columns (`Cols`). It is never taller than 680, or than the screen with
 *  some of the page around it; then what is in it scrolls. `foot` always stays in sight.
 *  Closes on its X, a press outside, or Escape. */
export function Sheet({ open, ...rest }: { open: boolean; onClose: () => void; title: string; icon?: IconName; width?: number; children: ReactNode; foot?: ReactNode }) {
  useEscape(open, rest.onClose);
  return open ? <Modal transparent visible animationType="none" onRequestClose={rest.onClose}><Panel {...rest} /></Modal> : null;
}
function Panel({ onClose, title, icon, width = 480, children, foot }: Omit<Parameters<typeof Sheet>[0], 'open'>) {
  const theme = useTheme();
  const win = useWindowDimensions();
  const phone = win.width < 560;
  return (
    <Stage foot={phone}>
      <Shade onPress={onClose} />
      <View accessibilityViewIsModal aria-label={title} {...data({ dialog: phone ? 'foot' : '' })}
        style={[styles.sheet, phone ? [styles.sheetPhone, { maxHeight: win.height * 0.92 }] : { width: Math.min(width, win.width - 48), maxHeight: Math.min(win.height - 64, 680) }, { backgroundColor: theme.background, boxShadow: theme.float }]}>
        <View style={[styles.sheetHead, { borderColor: theme.line }]}>
          {icon && <Icon name={icon} size={18} />}
          <T size="lg" bold accessibilityRole="header" style={styles.flex}>{title}</T>
          <IconButton icon="x" label="Close" onPress={onClose} />
        </View>
        {Platform.OS === 'web' ? <View {...data({ dialogbody: '' })} style={styles.sheetBody}>{children}</View> : <ScrollView style={styles.sheetBody} keyboardShouldPersistTaps="handled">{children}</ScrollView>}
        {foot && <View style={[styles.sheetFoot, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>{foot}</View>}
      </View>
    </Stage>
  );
}

/** Two columns in a window, one under the other where there is no room for both. `side` is the smaller one. */
export function Cols({ children, side, sideWidth = 340 }: { children: ReactNode; side: ReactNode; sideWidth?: number }) {
  const wide = useWindowDimensions().width >= 860;
  return <View style={wide ? styles.cols : styles.stack}><View style={wide ? styles.main : styles.stack}>{children}</View><View style={wide ? [styles.stack, { width: sideWidth }] : styles.stack}>{side}</View></View>;
}

/** A round button that is only a picture. `label` is what a screen reader says, and the tip on hover.
 *  `badge` puts a small count on its corner. */
export function IconButton({ icon, label, onPress, size = 36, selected, badge, tone, ref }: { icon: IconName; label: string; onPress?: () => void; size?: number; selected?: boolean; badge?: number; tone?: 'soft'; ref?: React.Ref<ComponentRef<typeof View>> }) {
  const theme = useTheme();
  return (
    <Pressable ref={ref} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={selected === undefined ? undefined : { selected }} hitSlop={4} {...({ title: label } as object)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.round, { width: size, height: size, borderRadius: Radius.control }, (selected || hovered) && { backgroundColor: theme.backgroundSelected }, pressed && styles.pressed]}>
      <Icon name={icon} size={Math.round(size * 0.48)} tone={tone} />
      {!!badge && <View style={[styles.badge, { borderColor: theme.background }]}><T size="xs" bold style={styles.badgeText}>{badge > 9 ? '9+' : badge}</T></View>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  pop: { position: 'absolute', borderRadius: Radius.card, overflow: 'hidden' },
  inner: { padding: 6, gap: 2 },
  // A long name is cut with dots inside the button; the menu under it shows it whole.
  toolText: { flexShrink: 1, minWidth: 0 },
  tool: { maxWidth: '100%', minWidth: 0, flexShrink: 1, minHeight: 36, borderWidth: 1, borderRadius: Radius.control, paddingVertical: 6, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 9 },
  label: { fontWeight: 600, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 2 },
  sheet: { borderRadius: Radius.window, overflow: 'hidden' },
  sheetPhone: { alignSelf: 'stretch', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two + 2, paddingLeft: Spacing.three, paddingRight: Spacing.two, borderBottomWidth: 1 },
  sheetBody: { flexShrink: 1, minHeight: 0 },
  sheetFoot: { borderTopWidth: 1, padding: Spacing.three, gap: Spacing.two },
  cols: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.four },
  main: { flex: 1, minWidth: 0, gap: Spacing.three },
  stack: { gap: Spacing.three },
  round: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 1, right: 0, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 3, backgroundColor: Brand.orange, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 9.5, lineHeight: 12 },
});
