// The product tour: a few stops on the real pages. Each goes to its page, lights up one thing and says what it is for. It starts once after
// the welcome steps, and whenever somebody asks for it in the account menu. Web only: it needs to know where things are on the page.
import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { Modal, Platform, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { SHOWN } from '@/constants/tabs';
import { Brand, Spacing } from '@/constants/theme';
import { useStore } from '@/data/store';
import { STOPS, placed, seen, type Box } from '@/data/tour';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { data } from './editable';
import { Flexa } from './flexa';
import { Button, Row, T } from './ui';

// One tour for the whole app, started from anywhere.
let on = false; const heard = new Set<() => void>();
const set = (next: boolean) => { on = next; heard.forEach((f) => f()); };
export const tourPossible = Platform.OS === 'web';
export function startTour() { if (!tourPossible || on) return; track('tour', { action: 'started' }); set(true); }

/** Marks the thing a stop of the tour lights up. */
export const Spot = ({ name, children, style }: { name: string; children: ReactNode; style?: StyleProp<ViewStyle> }) => <View {...data({ tour: name })} style={[styles.spot, style]}>{children}</View>;

export function Tour() {
  const running = useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, () => on, () => false);
  return running ? <Walk /> : null;
}

const stops = STOPS.filter((s) => SHOWN.some((p) => p.href === s.href));
/** The first thing of this kind that is really on the screen: pages that were open before stay in the document, hidden. */
const find = (query: string) => [...document.querySelectorAll<HTMLElement>(query)].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility?.({ visibilityProperty: true }) !== false; });

function Walk() {
  const { askCompose } = useStore(), theme = useTheme(), router = useRouter(), path = usePathname(), win = useWindowDimensions();
  const [n, setN] = useState(0), [light, setLight] = useState<Box | null>(null), [tall, setTall] = useState(230);
  const stop = stops[n], last = n === stops.length - 1, width = Math.min(380, win.width - 24), next = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => { if (path !== stop.href) router.navigate(stop.href as Href); }, [stop, path, router]);
  // Where the thing is, looked at again and again: the page is still opening, somebody turns their phone, a list grows.
  useEffect(() => {
    let moved = false, tries = 0;
    const look = () => {
      const el = find(`[data-tour="${stop.spot}"]`) ?? (++tries > 8 ? find(`a[href="${stop.href}"]`) : undefined);
      if (!el) { if (tries > 8) setLight(null); return; }
      if (!moved) { moved = true; const r = el.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: r.height > innerHeight * 0.6 ? 'start' : 'center' }); }
      const r = el.getBoundingClientRect(), to = seen({ x: r.x, y: r.y, w: r.width, h: r.height }, { w: innerWidth, h: innerHeight });
      setLight((was) => (was && to && Math.abs(was.x - to.x) + Math.abs(was.y - to.y) + Math.abs(was.w - to.w) + Math.abs(was.h - to.h) < 2 ? was : to));
    };
    look();
    const timer = setInterval(look, 120);
    return () => clearInterval(timer);
  }, [stop]);
  // the words are read out, and Enter goes on
  useEffect(() => { const t = setTimeout(() => (next.current as unknown as HTMLElement | null)?.querySelector<HTMLElement>('[role=button]')?.focus({ preventScroll: true }), 60); return () => clearTimeout(t); }, [n]);

  const end = (action: 'finished' | 'left') => { track('tour', { action, at: stop.spot }); set(false); if (action === 'finished') { askCompose(); router.navigate('/log'); } };
  const go = (to: number) => { if (to >= stops.length) end('finished'); else if (to >= 0) setN(to); };
  const keys = useRef(go);
  useEffect(() => { keys.current = go; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') keys.current(n + 1); else if (e.key === 'ArrowLeft') keys.current(n - 1); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [n]);

  const at = placed(light, { w: width, h: tall }, { w: win.width, h: win.height });
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => end('left')}>
      <View style={styles.all}>
        {light ? <View pointerEvents="none" {...data({ light: '' })} style={[styles.light, { left: light.x, top: light.y, width: light.w, height: light.h }]} /> : <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dark]} />}
        <View accessibilityViewIsModal aria-label="A tour of Flexmywork" {...data({ light: '' })} onLayout={(e) => setTall(Math.round(e.nativeEvent.layout.height))}
          style={[styles.card, { width, left: at.x, top: at.y, backgroundColor: theme.raised, borderColor: theme.line, boxShadow: theme.float }]}>
          <View style={styles.head} accessibilityLiveRegion="polite">
            <Flexa mood={last ? 'joy' : n ? 'talk' : 'happy'} size={46} />
            <View style={styles.words}><T size="lg" bold accessibilityRole="header">{stop.title}</T><T size="sm" tone="soft">{stop.words}</T></View>
          </View>
          <View style={styles.foot}>
            <Row gap={5} accessibilityLabel={`${n + 1} of ${stops.length}`}>{stops.map((s, i) => <View key={s.spot} style={[styles.dot, { backgroundColor: i <= n ? Brand.orange : theme.backgroundSelected }]} />)}</Row>
            <View ref={next} style={styles.buttons}>
              <Button iconAfter={last ? undefined : 'arrow-right'} icon={last ? 'check' : undefined} onPress={() => go(n + 1)}>{last ? 'Start writing' : 'Next'}</Button>
              {n > 0 ? <Button quiet icon="arrow-left" label="Back" onPress={() => go(n - 1)} /> : null}
              {!last && <Button quiet onPress={() => end('left')}>Skip</Button>}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // what is marked keeps the space between its parts that the page around it would give
  spot: { gap: Spacing.three },
  all: { flex: 1 },
  dark: { backgroundColor: 'rgba(10,11,14,0.5)' },
  // the dark is the shadow of the light, so there is a real hole in it
  light: { position: 'absolute', borderRadius: 18, boxShadow: '0 0 0 2px #ff5a1f, 0 0 0 4000px rgba(10,11,14,0.5)' },
  card: { position: 'absolute', borderWidth: 1, borderRadius: 18, padding: Spacing.three, gap: Spacing.three },
  head: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  words: { flex: 1, minWidth: 0, gap: 4 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  buttons: { flexDirection: 'row-reverse', alignItems: 'center', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
