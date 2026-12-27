// How a window comes and goes, in one place: the page behind it blurs, the window rises into the middle (from the bottom edge
// on a phone), and it leaves the same way. The movements are in global.css ([data-shade], [data-dialog]); on a device that
// asks for less motion they only fade. Without a browser there is no movement and the shade is plain.
import { useLayoutEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { data } from '@/components/editable';

/** The page behind a window, darker and out of focus. A press on it closes the window. */
export function Shade({ onPress, label = 'Close' }: { onPress: () => void; label?: string }) {
  return <Pressable style={[StyleSheet.absoluteFill, styles.shade]} onPress={onPress} accessibilityLabel={label} {...data({ shade: '' })} {...({ tabIndex: -1 } as object)} />;
}

/** React takes a window away at once. A picture of it, which nobody can press or read out, plays the way out in its place. */
function playOut(el: HTMLElement) {
  if (!el.isConnected) return;
  const copy = el.cloneNode(true) as HTMLElement;
  const fields = 'input, textarea, select', was = el.querySelectorAll<HTMLInputElement>(fields);
  copy.querySelectorAll<HTMLInputElement>(fields).forEach((f, i) => { if (f.type !== 'file') f.value = was[i].value; f.removeAttribute('name'); });
  copy.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
  copy.setAttribute('data-leaving', ''); copy.setAttribute('aria-hidden', 'true'); copy.inert = true;
  document.body.append(copy);
  const now = copy.querySelectorAll('*');
  el.querySelectorAll('*').forEach((x, i) => { if (x.scrollTop) now[i].scrollTop = x.scrollTop; });
  setTimeout(() => copy.remove(), 200);
}

/** Holds a shade and its window. Put it straight inside a `Modal`, and draw it only while the window is open. */
export function Stage({ children, foot }: { children: ReactNode; foot?: boolean }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(() => {
    const el = ref.current as unknown as HTMLElement | null;
    return () => { if (el && Platform.OS === 'web') playOut(el); };
  }, []);
  return <View ref={ref} style={[StyleSheet.absoluteFill, styles.stage, foot && styles.foot]}>{children}</View>;
}

const styles = StyleSheet.create({
  shade: { backgroundColor: 'rgba(10,11,14,0.42)' },
  stage: { alignItems: 'center', justifyContent: 'center' },
  foot: { justifyContent: 'flex-end' },
});
