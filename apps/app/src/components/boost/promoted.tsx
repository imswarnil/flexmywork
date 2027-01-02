// The number 1 of the leaderboard, the same for everyone. Paid for, it is marked Promoted with the amount; when nobody paid it says only
// that it stands first. In the sidebar of every page (one line), and as a card on Home and Projects where there is no sidebar. Never on a
// resume being written. An empty board, nothing.
import { useEffect, useRef, type ComponentRef } from 'react';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useSideShown } from '@/components/frame/use-side';
import { Icon } from '@/components/icon';
import { Button, Card, Pill, Row, T, Tile } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { inCents, markOf, usePromoted } from '@/data/boost';
import { host } from '@/data/project';
import { useTheme } from '@/hooks/use-theme';
import { config } from '@/lib/config';

/** The project, and what its links and its counting need, for any look of it. `box` goes on what has to be seen. */
function useFirst() {
  const { item: first, live, close, tell } = usePromoted();
  const item = first && /^https:\/\//i.test(first.link) ? first : null, box = useRef<ComponentRef<typeof View>>(null), id = item?.id;
  // Seen means that it was on the screen, not only on the page.
  useEffect(() => {
    if (!id) return;
    if (Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined') { tell('app', id); return; }
    const watch = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) { watch.disconnect(); tell('app', id); } }, { threshold: 0.6 });
    if (box.current) watch.observe(box.current as unknown as Element);
    return () => watch.disconnect();
  }, [id, tell]);
  const rel = `nofollow ugc ${item?.cents ? 'sponsored ' : ''}noopener`;
  // A plain link that opens beside the app. In the browser the link itself opens it; a phone is told to.
  const to = (href: string, what: 'click' | 'maker', rel: string) => ({ accessibilityRole: 'link' as const, onPress: () => { if (item) tell(what, item.id); if (Platform.OS !== 'web') Linking.openURL(href).catch(() => {}); }, ...({ href, hrefAttrs: { target: '_blank', rel } } as object) });
  return { item, live, close, box, rel, to };
}

/** One line of it for the foot of the sidebar, or its picture alone when the sidebar is narrow. */
export function PromotedLine({ small }: { small?: boolean }) {
  const theme = useTheme(), { item, close, box, rel, to } = useFirst();
  if (!item) return null;
  const says = item.cents ? 'Promoted' : 'First on the leaderboard';
  return (
    <View ref={box} style={[styles.line, small ? styles.lineSmall : { backgroundColor: theme.raised, borderColor: theme.line, borderWidth: 1 }]}>
      <Pressable {...to(item.link, 'click', rel)} accessibilityLabel={`${says}: ${item.name}. ${item.line}`} {...(small ? ({ title: `${says}: ${item.name}` } as object) : {})} style={StyleSheet.flatten([styles.lineIn, small && styles.lineInSmall])}>
        <Tile icon={markOf(item.icon)} size={30} tone="accent" />
        {!small && <View style={styles.lineWords}><T size="xs" tone="soft" numberOfLines={1}>{says}</T><T size="sm" bold numberOfLines={1}>{item.name}</T><T size="xs" tone="soft" numberOfLines={2}>{item.line}</T></View>}
      </Pressable>
      {!small && <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close until next week" hitSlop={8} style={styles.lineClose}><Icon name="x" size={13} tone="soft" /></Pressable>}
    </View>
  );
}

export function PromotedCard() {
  const side = useSideShown();
  return side ? null : <FirstCard />;
}
function FirstCard() {
  const { item, live, close, box, rel, to } = useFirst();
  if (!item) return null;
  return (
    <View ref={box}>
      <Card>
        <Row style={styles.head}><Pill dot={Brand.orange}>{item.cents ? 'Promoted' : 'First on the leaderboard'}</Pill><Button quiet icon="x" label="Close until next week" onPress={close} /></Row>
        <Row gap={Spacing.three} style={styles.card}>
          <Tile icon={markOf(item.icon)} size={42} />
          <View style={styles.words}>
            <T bold {...to(item.link, 'click', rel)}>{item.name}</T>
            <T size="sm" tone="soft">{item.line}</T>
            <T size="sm" bold style={styles.link} {...to(item.link, 'click', rel)}>{host(item.link).split('/')[0]}</T>
            {item.handle !== '' && <T size="sm" style={styles.link} {...to(`${config.site}/${item.handle}`, 'maker', 'noopener')}>Who made it</T>}
          </View>
        </Row>
        <T size="xs" tone="soft">{live ? (item.mine ? 'This is your project. Everyone else sees it here too.' : !item.cents ? 'Nobody paid for a place this week. Everyone sees the same one.' : `Its maker paid ${inCents(item.cents)} to stand first this week. Everyone sees the same one.`) : 'A made-up example. Here stands the project that is first on the public board.'}</T>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { justifyContent: 'space-between' },
  card: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  words: { flex: 1, minWidth: 0, gap: 4 },
  link: { textDecorationLine: 'underline' },
  line: { borderRadius: Radius.control + 2, position: 'relative' },
  lineSmall: { alignItems: 'center' },
  lineIn: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, paddingRight: 24 },
  lineInSmall: { padding: 3 },
  lineWords: { flex: 1, minWidth: 0 },
  lineClose: { position: 'absolute', top: 7, right: 7 },
});
