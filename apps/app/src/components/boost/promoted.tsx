// The one paid place in the app: the project that stands first on the board this week, the same for everyone, always marked
// Promoted. It stands at the foot of the side of Home and nowhere else. Never on the work log, Ask or a resume. No boost, no card.
import { useEffect, useRef, type ComponentRef } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Button, Card, Pill, Row, T, Tile } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { inCents, markOf, usePromoted } from '@/data/boost';
import { host } from '@/data/project';
import { config } from '@/lib/config';

export function PromotedCard() {
  const { item, live, close, tell } = usePromoted();
  const box = useRef<ComponentRef<typeof View>>(null), id = item?.id;
  // Seen means that it was on the screen, not only on the page.
  useEffect(() => {
    if (!id) return;
    if (Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined') { tell('app', id); return; }
    const watch = new IntersectionObserver((all) => { if (all.some((e) => e.isIntersecting)) { watch.disconnect(); tell('app', id); } }, { threshold: 0.6 });
    if (box.current) watch.observe(box.current as unknown as Element);
    return () => watch.disconnect();
  }, [id, tell]);
  if (!item || !/^https:\/\//i.test(item.link)) return null;
  // A plain link that opens beside the app. In the browser the link itself opens it; a phone is told to.
  const to = (href: string, what: 'click' | 'maker', rel: string) => ({ accessibilityRole: 'link' as const, onPress: () => { tell(what, item.id); if (Platform.OS !== 'web') Linking.openURL(href).catch(() => {}); }, ...({ href, hrefAttrs: { target: '_blank', rel } } as object) });
  return (
    <View ref={box}>
      <Card>
        <Row style={styles.head}><Pill>Promoted</Pill><Button quiet icon="x" label="Close until next week" onPress={close} /></Row>
        <Row gap={Spacing.three} style={styles.card}>
          <Tile icon={markOf(item.icon)} size={42} />
          <View style={styles.words}>
            <T bold {...to(item.link, 'click', 'nofollow ugc sponsored noopener')}>{item.name}</T>
            <T size="sm" tone="soft">{item.line}</T>
            <T size="sm" bold style={styles.link} {...to(item.link, 'click', 'nofollow ugc sponsored noopener')}>{host(item.link).split('/')[0]}</T>
            {item.handle !== '' && <T size="sm" style={styles.link} {...to(`${config.site}/${item.handle}`, 'maker', 'noopener')}>Who made it</T>}
          </View>
        </Row>
        <T size="xs" tone="soft">{live ? (item.mine ? 'This is your project. Everyone else sees it here too.' : `Its maker paid ${inCents(item.cents)} to stand first this week. Everyone sees the same one.`) : 'A made-up example. Here stands the project that is first on the public board.'}</T>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { justifyContent: 'space-between' },
  card: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  words: { flex: 1, minWidth: 0, gap: 4 },
  link: { textDecorationLine: 'underline' },
});
