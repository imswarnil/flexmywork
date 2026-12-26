// Step two of the Website page: how it looks. A theme, and over it a font and a colour.
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Card, Label, Pill, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ACCENT_COLOR, FONT_NAME, SITE_ACCENTS, SITE_FONTS, SITE_THEMES, THEME_INFO } from './site';
import type { SiteDesk } from './use-site';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function LookStep({ desk }: { desk: SiteDesk }) {
  const theme = useTheme();
  const { site, change } = desk;
  const narrow = useWindowDimensions().width < 480;
  return (
    <>
      <Card>
        <Label>Theme</Label>
        <View style={styles.tiles} accessibilityRole="radiogroup">
          {SITE_THEMES.map((id) => {
            const { name, says, colors: [ground, ink, accent] } = THEME_INFO[id], on = site.theme === id;
            return (
              <Pressable key={id} onPress={() => change((now) => ({ ...now, theme: id }))} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${name}. ${says}`} style={[styles.tile, narrow && styles.tileNarrow]}>
                <View style={[styles.paper, { backgroundColor: ground, borderColor: on ? theme.text : theme.line }]}>
                  <View style={[styles.bar, { backgroundColor: ink, width: id === 'poster' ? '92%' : '58%', height: id === 'poster' ? 16 : 9 }]} />
                  <View style={[styles.bar, styles.thin, { backgroundColor: ink }]} />
                  <View style={styles.blocks}><View style={[styles.block, { backgroundColor: accent }]} /><View style={[styles.block, styles.faint, { backgroundColor: ink }]} /></View>
                </View>
                <T size="xs" bold={on}>{name}</T>
              </Pressable>
            );
          })}
        </View>
        <T size="sm" tone="soft">{THEME_INFO[site.theme].says}</T>
      </Card>
      <Card>
        <Label>Font</Label>
        <Row>{SITE_FONTS.map((id) => <Pill key={id} selected={site.font === id} onPress={() => change((now) => ({ ...now, font: id }))}>{FONT_NAME[id]}</Pill>)}</Row>
        <Label>Colour</Label>
        <Row>{SITE_ACCENTS.map((id) => <Pill key={id} dot={id === 'theme' ? undefined : ACCENT_COLOR[id]} selected={site.accent === id} onPress={() => change((now) => ({ ...now, accent: id }))}>{id === 'theme' ? 'From the theme' : cap(id)}</Pill>)}</Row>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  tile: { width: 84, gap: 5, alignItems: 'center' },
  tileNarrow: { width: '22%', flexGrow: 1 },
  paper: { width: '100%', height: 66, borderRadius: 10, borderWidth: 2, padding: 9, gap: 5 },
  bar: { height: 9, borderRadius: 2 },
  thin: { height: 3, width: '78%', opacity: 0.55 },
  blocks: { flexDirection: 'row', gap: 5, marginTop: 'auto' },
  block: { flex: 1, height: 14, borderRadius: 3 },
  faint: { opacity: 0.14 },
});
