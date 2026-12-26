// The themes, each shown as the person's own page in it, and the variations of the one they chose.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Label, Row, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { lookOf, say, variations, wear, type Look } from './design';
import { PageShot } from './page-shot';
import { SITE_THEMES, THEME_INFO, type PublicPage, type SiteTheme } from './site';
import { swatch } from './themes';
import type { SiteDesk } from './use-site';

export function ThemeRoom({ desk, page }: { desk: SiteDesk; page: PublicPage | null }) {
  const theme = useTheme();
  const { site, change } = desk;
  /** What it looked like before the last theme was chosen, so one press brings it back. */
  const [before, setBefore] = useState<Look | null>(null);
  const names = variations(site.theme), now = site.design.variation ?? names[0];
  const choose = (id: SiteTheme) => {
    if (id === site.theme) return;
    setBefore(lookOf(site));
    change((s) => ({ ...s, theme: id, font: 'theme', accent: 'theme', design: wear(s.design) }));
  };
  const shown: PublicPage | null = page && { ...page, font: 'theme', accent: 'theme' };
  return (
    <>
      <Card>
        <Label>{`${THEME_INFO[site.theme].name}, in three colours`}</Label>
        <T size="sm" tone="soft">{THEME_INFO[site.theme].says}</T>
        <View style={styles.dots} accessibilityRole="radiogroup" accessibilityLabel="Variation">
          {names.map((name, i) => {
            const on = name === now, [ground, ink, accent] = swatch(site.theme, name);
            return (
              <Pressable key={name} onPress={() => change((s) => { const { variation: _old, ...rest } = s.design; return { ...s, design: i ? { ...rest, variation: name } : rest }; })} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={say(name)}
                style={[styles.variation, { borderColor: on ? theme.text : theme.line }]}>
                <View style={[styles.three, { borderColor: theme.line }]}>{[ground, ink, accent].map((c, n) => <View key={n} style={[styles.third, { backgroundColor: c }]} />)}</View>
                <T size="sm" bold={on} numberOfLines={1}>{say(name)}</T>
              </Pressable>
            );
          })}
        </View>
        {before && <Row style={styles.between}><T size="xs" tone="soft" style={styles.flex}>A new theme starts with its own colours, letters and top. Your sections stayed as they were.</T><Button quiet icon="rotate-ccw" onPress={() => { change((s) => ({ ...s, ...before })); setBefore(null); }}>Undo</Button></Row>}
      </Card>
      <View style={styles.gallery} accessibilityRole="radiogroup" accessibilityLabel="Theme">
        {SITE_THEMES.map((id) => {
          const on = site.theme === id;
          return (
            <Pressable key={id} onPress={() => choose(id)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${THEME_INFO[id].name}. ${THEME_INFO[id].says}`} style={styles.tile}>
              <View style={[styles.shot, { borderColor: on ? Brand.orange : theme.line }]}>{shown && <PageShot page={{ ...shown, theme: id, design: on ? site.design : wear(site.design) }} />}</View>
              <Row gap={6}><T size="sm" bold={on}>{THEME_INFO[id].name}</T>{on && <Icon name="check" size={14} />}</Row>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', flexWrap: 'nowrap' },
  dots: { flexDirection: 'row', gap: Spacing.two },
  variation: { flex: 1, minWidth: 0, borderWidth: 2, borderRadius: 12, padding: 8, gap: 7 },
  three: { flexDirection: 'row', height: 26, borderRadius: 6, overflow: 'hidden', borderWidth: 1 },
  third: { flex: 1 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  tile: { width: '46%', flexGrow: 1, gap: 6 },
  shot: { borderWidth: 2, borderRadius: 12, overflow: 'hidden' },
});
