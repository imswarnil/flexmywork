// A project's pictures, one at a time: swipe them, press the arrows or the dots, or use the arrow keys.
// Each has its caption under it. Press a picture to see it as large as the window allows.
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { IconButton } from '@/components/popover';
import { T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { FullImage } from '@/data/next';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

const calm = () => Platform.OS === 'web' && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function Slides({ images, name, height, at, onAt, onOpen, bright }: { images: FullImage[]; name: string; /** Left out: as wide as 16 by 9. */ height?: number; at: number; onAt: (i: number) => void; onOpen?: () => void; /** On a dark ground, whatever the theme. */ bright?: boolean }) {
  const theme = useTheme();
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const start = useRef(at), going = useRef<number | null>(null);
  const many = images.length > 1, tall = height ?? Math.round(width * 9 / 16);
  // Opened at a later picture, or made wider: stand where it was, without a slide.
  useEffect(() => { if (width) strip.current?.scrollTo({ x: start.current * width, animated: false }); }, [width]);
  const go = (i: number) => { const to = (i + images.length) % images.length; going.current = to; start.current = to; onAt(to); strip.current?.scrollTo({ x: to * width, animated: !calm() }); };
  const seen = (x: number) => {
    if (!width) return;
    const i = Math.max(0, Math.min(images.length - 1, Math.round(x / width)));
    if (going.current !== null) { if (Math.abs(x - going.current * width) < 2) going.current = null; return; }   // on its way to where an arrow sent it
    start.current = i;
    if (i !== at) onAt(i);
  };
  // Alone on the screen, the arrow keys are its own wherever the focus is.
  const turn = useRef(go);
  useEffect(() => { turn.current = go; });
  const here = useRef(at);
  useEffect(() => { here.current = at; }, [at]);
  useEffect(() => {
    if (!bright || !many || Platform.OS !== 'web') return;
    const key = (e: KeyboardEvent) => { const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (by) { e.preventDefault(); turn.current(here.current + by); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [bright, many]);
  const keys = many && !bright && Platform.OS === 'web' ? { tabIndex: 0, onKeyDown: (e: { key: string; preventDefault: () => void }) => { const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (by) { e.preventDefault(); go(at + by); } } } : {};
  const now = images[at], paper = bright ? { color: '#fff' } : undefined;
  return (
    <View accessibilityLabel={many ? `Pictures of ${name}, ${images.length} in all. The arrow keys turn them.` : `Picture of ${name}`} role="group" {...(keys as object)}>
      <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={[styles.stage, { height: tall || undefined, backgroundColor: bright ? 'transparent' : theme.sunken }, !tall && styles.first]}>
        <ScrollView ref={strip} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32} onScroll={(e) => seen(e.nativeEvent.contentOffset.x)} onScrollBeginDrag={() => { going.current = null; }} style={StyleSheet.absoluteFill} tabIndex={-1 as 0}>
          {width > 0 && images.map((i, k) => (
            <Pressable key={i.fileId} onPress={onOpen} disabled={!onOpen} accessibilityRole={onOpen ? 'button' : undefined} accessibilityLabel={onOpen ? `Open picture ${k + 1} larger` : undefined} aria-hidden={k !== at} {...({ tabIndex: k === at && onOpen ? 0 : -1 } as object)} style={{ width, height: tall }}>
              <Image source={{ uri: i.url }} style={styles.fill} contentFit="contain" alt={i.caption || `Picture ${k + 1} of ${name}`} />
            </Pressable>
          ))}
        </ScrollView>
        {many && <View style={[styles.arrow, styles.left, { backgroundColor: theme.raised, boxShadow: theme.float }]}><IconButton icon="chevron-left" label="The picture before" onPress={() => go(at - 1)} /></View>}
        {many && <View style={[styles.arrow, styles.right, { backgroundColor: theme.raised, boxShadow: theme.float }]}><IconButton icon="chevron-right" label="The next picture" onPress={() => go(at + 1)} /></View>}
      </View>
      {(many || !!now?.caption) && (
        <View style={styles.under}>
          <T size="sm" tone={bright ? 'text' : 'soft'} style={[styles.caption, paper]} accessibilityLiveRegion="polite">{now?.caption ?? ''}</T>
          {many && <View style={styles.dots}>{images.map((i, k) => <Pressable key={i.fileId} onPress={() => go(k)} hitSlop={5} accessibilityRole="button" accessibilityState={{ selected: k === at }} accessibilityLabel={`Picture ${k + 1} of ${images.length}`} style={styles.dotPress}><View style={[styles.dot, { backgroundColor: bright ? '#fff' : theme.text, opacity: k === at ? 1 : 0.28 }, k === at && styles.dotOn]} /></Pressable>)}</View>}
        </View>
      )}
    </View>
  );
}

function Lightbox({ images, name, at, onAt, onClose }: { images: FullImage[]; name: string; at: number; onAt: (i: number) => void; onClose: () => void }) {
  const win = useWindowDimensions();
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      <View accessibilityViewIsModal aria-label={`Pictures of ${name}`} style={styles.dark}>
        <View style={styles.topBar}><T size="sm" style={styles.count}>{images.length > 1 ? `${at + 1} of ${images.length}` : ''}</T><Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={styles.shut}><T size="sm" bold style={styles.count}>Close</T></Pressable></View>
        <Slides images={images} name={name} at={at} onAt={onAt} height={Math.max(200, win.height - 150)} bright />
      </View>
    </Modal>
  );
}

export function Carousel({ images, name }: { images: FullImage[]; name: string }) {
  const [at, setAt] = useState(0);
  const [large, setLarge] = useState(false);
  const here = Math.min(at, images.length - 1);
  if (!images.length) return null;
  return (
    <>
      <Slides key={large ? 'under' : 'page'} images={images} name={name} at={here} onAt={setAt} onOpen={() => { setLarge(true); track('project_picture_opened'); }} />
      {large && <Lightbox images={images} name={name} at={here} onAt={setAt} onClose={() => setLarge(false)} />}
    </>
  );
}

const styles = StyleSheet.create({
  stage: { width: '100%', overflow: 'hidden' },
  first: { aspectRatio: 16 / 9 },
  fill: { width: '100%', height: '100%' },
  arrow: { position: 'absolute', top: '50%', marginTop: -18, borderRadius: 18, opacity: 0.94 },
  left: { left: 10 },
  right: { right: 10 },
  under: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three, minHeight: 42 },
  caption: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  dots: { flexDirection: 'row', alignItems: 'center' },
  dotPress: { paddingHorizontal: 3, paddingVertical: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotOn: { width: 18 },
  dark: { flex: 1, backgroundColor: 'rgba(10,11,14,0.95)', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  count: { color: '#fff' },
  shut: { paddingVertical: 8, paddingHorizontal: 12 },
});
