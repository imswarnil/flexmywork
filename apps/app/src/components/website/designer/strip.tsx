// A row that is longer than the window: it scrolls sideways, and an arrow stands at each end that has more to show.
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/popover';
import { useTheme } from '@/hooks/use-theme';

export function Strip({ children, start = 0, gap = 14 }: { children: ReactNode; /** Where it stands at first, in pixels. */ start?: number; gap?: number }) {
  const theme = useTheme(), list = useRef<ComponentRef<typeof ScrollView>>(null);
  const [at, setAt] = useState(start), [view, setView] = useState(0), [all, setAll] = useState(0);
  const go = (by: number) => list.current?.scrollTo({ x: Math.max(0, at + by * view * 0.8), animated: true });
  const arrow = { backgroundColor: theme.raised, boxShadow: theme.float };
  return (
    <View>
      <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={32} contentContainerStyle={[styles.row, { gap }]}
        onLayout={(e) => setView(e.nativeEvent.layout.width)} onContentSizeChange={(w) => { if (!all && start) list.current?.scrollTo({ x: start, animated: false }); setAll(w); }} onScroll={(e) => setAt(e.nativeEvent.contentOffset.x)}>
        {children}
      </ScrollView>
      {view > 640 && at > 8 && <View style={[styles.arrow, styles.left, arrow]}><IconButton icon="chevron-left" label="Show the ones before" onPress={() => go(-1)} /></View>}
      {view > 640 && all - view - at > 8 && <View style={[styles.arrow, styles.right, arrow]}><IconButton icon="chevron-right" label="Show more" onPress={() => go(1)} /></View>}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { paddingHorizontal: 20, paddingVertical: 2 },
  arrow: { position: 'absolute', top: '50%', marginTop: -30, borderRadius: 12 },
  left: { left: 10 },
  right: { right: 10 },
});
