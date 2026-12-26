// How the page is laid out: the top, the whole page, and every section on its own.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Card, Label, Pill, Row, T, Toggle } from '@/components/ui';
import { Spacing } from '@/constants/theme';

import { CHOICES, columnsOf, put, putPart, putTop, say, SECTION, TOP, type Design, type SectionLook } from './design';
import { Choice } from './look-style';
import { Rows } from './rows';
import { flip, isOn, PART_NAME, type SitePart } from './site';
import type { SiteDesk } from './use-site';

const BESIDE = ['theme', 'yes', 'no'] as const, BESIDE_SAYS = { theme: 'As the theme', yes: 'Yes', no: 'No' };

export function LayoutRoom({ desk }: { desk: SiteDesk }) {
  const { site, change } = desk, { design } = site;
  const [open, setOpen] = useState<SitePart | null>(null);
  const set = (next: (d: Design) => Design) => change((s) => ({ ...s, design: next(s.design) }));
  const seen = site.order.filter((p) => isOn(site, p));

  const inside = (part: SitePart) => {
    const s: SectionLook = design.sections?.[part] ?? {}, most = columnsOf(part), before = seen[seen.indexOf(part) - 1];
    const pick = (key: 'width' | 'background' | 'title') => (v: string) => set((d) => putPart(d, part, key, v === SECTION[key][0] ? undefined : v));
    return (
      <View style={styles.inside}>
        {most > 0 && <Choice label="Columns" names={['theme', ...Array.from({ length: most }, (_, i) => String(i + 1))]} value={s.columns ? String(s.columns) : undefined} onChange={(v) => set((d) => putPart(d, part, 'columns', v === 'theme' ? undefined : Number(v)))} />}
        <Choice label="Width" names={SECTION.width} value={s.width} onChange={pick('width')} />
        <Choice label="Background" names={SECTION.background} value={s.background} onChange={pick('background')} />
        <Choice label="Title" names={SECTION.title} value={s.title} onChange={pick('title')} />
        {before && (
          <>
            <Label>{`Next to ${PART_NAME[before]}`}</Label>
            <Row>{BESIDE.map((b) => <Pill key={b} selected={(s.beside === undefined ? 'theme' : s.beside ? 'yes' : 'no') === b} onPress={() => set((d) => putPart(d, part, 'beside', b === 'theme' ? undefined : b === 'yes'))}>{BESIDE_SAYS[b]}</Pill>)}</Row>
            <T size="xs" tone="soft">Two sections share a row on a wide screen, and stand under each other on a phone.</T>
          </>
        )}
      </View>
    );
  };

  return (
    <>
      <Card>
        <Choice label="The top" names={TOP.layout} value={design.top?.layout} onChange={(v) => set((d) => putTop(d, 'layout', v))} />
        <Choice label="Your picture" names={TOP.picture} value={design.top?.picture} onChange={(v) => set((d) => putTop(d, 'picture', v))} />
        <T size="xs" tone="soft">{design.top?.layout === 'cover' && !site.sections.cover.show ? 'A cover looks best with a wide picture. Add one under Choose.' : 'Your picture and a wide picture for the top are added under Choose.'}</T>
      </Card>
      <Card>
        <Choice label="Width of the page" names={CHOICES.width} value={design.width} onChange={(v) => set((d) => put(d, 'width', v))} />
        <Choice label="Space" names={CHOICES.space} value={design.space} onChange={(v) => set((d) => put(d, 'space', v))} />
        <Choice label="Menu" names={CHOICES.menu} value={design.menu} onChange={(v) => set((d) => put(d, 'menu', v))} />
      </Card>
      <Card>
        <Label>Sections</Label>
        <T size="sm" tone="soft">Drag to put them in your order. Open one to lay it out.</T>
        <Rows group="site-layout" onOrder={(ids) => change((s) => ({ ...s, order: ids as SitePart[] }))}
          rows={site.order.map((part) => {
            const on = isOn(site, part), look = design.sections?.[part] ?? {};
            const says = [look.columns && `${look.columns} ${look.columns === 1 ? 'column' : 'columns'}`, look.width && say(look.width), look.background && `${say(look.background)} background`].filter(Boolean).join(', ');
            return {
              id: part, label: PART_NAME[part],
              body: (
                <View style={styles.part}>
                  <Toggle on={on} onChange={(show) => change((s) => flip(s, part, show))}><T bold>{PART_NAME[part]}</T></Toggle>
                  {on && (
                    <Row style={styles.between}>
                      <T size="xs" tone="soft" style={styles.flex}>{says || 'As the theme has it'}</T>
                      <T size="xs" bold accessibilityRole="button" accessibilityState={{ expanded: open === part }} accessibilityLabel={`${open === part ? 'Close' : 'Lay out'}: ${PART_NAME[part]}`} onPress={() => setOpen(open === part ? null : part)} style={styles.link}>{open === part ? 'Done' : 'Lay out'} <Icon name={open === part ? 'chevron-up' : 'chevron-down'} size={12} /></T>
                    </Row>
                  )}
                  {on && open === part && inside(part)}
                </View>
              ),
            };
          })} />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', flexWrap: 'nowrap' },
  part: { gap: 2 },
  inside: { gap: Spacing.two + 2, paddingVertical: Spacing.two },
  link: { textDecorationLine: 'underline', paddingVertical: 4 },
});
