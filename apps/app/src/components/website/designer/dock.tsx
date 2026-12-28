// The strip under the canvas: the look of the whole page. Four rooms, each only things to look at and press: the themes (the
// person's own page in each), colours, letters and shape. Everything changes the same `design` the site file holds (design.ts).
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { IconButton } from '@/components/popover';
import { Segmented, T, useWide, Warn } from '@/components/ui';
import { Brand, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ColourField } from '../colour-field';
import { CHOICES, hardToRead, put, putColour, say, variations, wear, type Colours, type Design } from '../design';
import { PageShot } from '../page-shot';
import { ACCENT_COLOR, SITE_ACCENTS, SITE_THEMES, THEME_INFO, type PublicPage, type Site, type SiteTheme } from '../site';
import { swatch } from '../themes';
import type { Paint } from './glyph';
import type { Edit } from './history';
import { Strip } from './strip';
import { Choices, Group, Tile } from './tile';

export const ROOMS = ['Themes', 'Colours', 'Letters', 'Shape'] as const;
export type Room = (typeof ROOMS)[number];
const ICONS: Record<Room, IconName> = { Themes: 'layout', Colours: 'droplet', Letters: 'type', Shape: 'maximize' };
/** The letters of a sample, as the page has them (designer.css). Phones show their own. */
const FACE: Record<string, string> = { grotesk: 'Fmw Display', hanken: 'Fmw Text', sans: 'Dz Inter', space: 'Dz Space', serif: 'Dz Fraunces', text: 'Dz Source Serif', book: 'Dz Garamond', mono: 'Dz Mono', plex: 'Dz Plex', source: 'Dz Source Sans', lora: 'Dz Lora' };
const SHORT: Record<string, string> = { theme: 'The theme’s', space: 'Space', mono: 'JetBrains', source: 'Source' };
const SHOT = 152;

export type DockProps = { site: Site; page: PublicPage; edit: Edit; paint: Paint; phone: boolean; room: Room | null; setRoom: (room: Room | null) => void; /** Whether the canvas shows the page as on a light or a dark screen. */ side: 'light' | 'dark'; setSide: (side: 'light' | 'dark') => void };
export function Dock(props: DockProps) {
  const { room, setRoom, phone } = props, theme = useTheme(), wide = useWide(960);
  return (
    <View style={[styles.dock, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]}>
      <View style={[styles.tabs, phone && styles.tabsPhone]} accessibilityRole="tablist" accessibilityLabel="The look of the whole page">
        {ROOMS.map((r) => (
          <Pressable key={r} onPress={() => setRoom(room === r ? null : r)} accessibilityRole="tab" accessibilityLabel={r} accessibilityState={{ selected: room === r, expanded: room === r }} style={[styles.tab, phone && styles.tabPhone, room === r && { backgroundColor: theme.backgroundSelected }]}>
            <Icon name={ICONS[r]} size={phone ? 17 : 15} color={room === r ? theme.text : theme.textSecondary} />
            <T size={phone ? 'xs' : 'sm'} bold={room === r} tone={room === r ? 'text' : 'soft'}>{r}</T>
          </Pressable>
        ))}
        {!phone && <T size="sm" tone="soft" numberOfLines={1} style={styles.hint}>{wide ? 'Press a section, or your words, to change them on the page.' : ''}</T>}
        {!phone && room && <IconButton icon="chevron-down" label="Close this strip" tone="soft" onPress={() => setRoom(null)} />}
      </View>
      {room && (
        <ScrollView style={phone ? styles.bodyPhone : styles.body} contentContainerStyle={styles.bodyIn} key={room}>
          {room === 'Themes' && <Themes {...props} />}
          {room === 'Colours' && <ColourRoom {...props} />}
          {room === 'Letters' && <Letters {...props} />}
          {room === 'Shape' && <Shape {...props} />}
        </ScrollView>
      )}
    </View>
  );
}

function Themes({ site, page, edit, phone }: DockProps) {
  const theme = useTheme(), w = phone ? 138 : SHOT;
  const [start] = useState(() => Math.max(0, SITE_THEMES.indexOf(site.theme) * (w + 14) - 40));
  const choose = (id: SiteTheme) => { if (id !== site.theme) edit((s) => ({ ...s, theme: id, font: 'theme', accent: 'theme', design: wear(s.design) })); };
  return (
    <Strip start={start}>
      {SITE_THEMES.map((id) => {
        const on = site.theme === id;
        return (
          <Pressable key={id} onPress={() => choose(id)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${THEME_INFO[id].name}. ${THEME_INFO[id].says}`} {...({ title: THEME_INFO[id].says } as object)} style={({ pressed }) => [{ width: w, gap: 5 }, pressed && styles.pressed]}>
            {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
              <>
                <View style={[styles.shot, { borderColor: on ? Brand.orange : hovered ? theme.faint : theme.line }]}><PageShot page={on ? page : { ...page, font: 'theme', accent: 'theme', theme: id, design: wear(site.design) }} /></View>
                <View style={styles.name}><T size="sm" bold={on} tone={on ? 'text' : 'soft'}>{THEME_INFO[id].name}</T>{on && <Icon name="check" size={13} color={Brand.orange} />}</View>
              </>
            )}
          </Pressable>
        );
      })}
    </Strip>
  );
}

function ColourRoom({ site, edit, paint, side, setSide, phone }: DockProps) {
  const theme = useTheme(), { design } = site, names = variations(site.theme), now = design.variation ?? names[0];
  const key = side === 'dark' ? 'dark' as const : 'colours' as const, own: Colours = design[key] ?? {}, [ground, ink, accent] = swatch(site.theme, design.variation);
  const colour = (name: keyof Colours) => (value: string) => edit((s) => ({ ...s, ...(name === 'accent' && key === 'colours' ? { accent: 'theme' as const } : {}), design: putColour(s.design, key, name, value) }), { as: `${key}-${name}` });
  const hard = hardToRead(site, key);
  return (
    <View style={[styles.groups, phone && styles.groupsPhone]}>
      <View style={styles.pair}>
        <Group label={`${THEME_INFO[site.theme].name}, in three colours`}>
          {names.map((name, i) => (
            <Tile key={name} label={say(name)} tip={`Colours: ${say(name)}`} width={92} on={name === now} onPress={() => edit((s) => { const { variation: _old, ...rest } = s.design; return { ...s, design: i ? { ...rest, variation: name } : rest }; })}>
              <View style={styles.three}>{swatch(site.theme, name).map((c, n) => <View key={n} style={[styles.third, n === 0 && styles.wide, { backgroundColor: c }]} />)}</View>
            </Tile>
          ))}
        </Group>
        <Group label="Accent">
          {SITE_ACCENTS.map((id) => {
            const chosen = site.accent === id && !design.colours?.accent, c = id === 'theme' ? accent : ACCENT_COLOR[id];
            return (
              <Pressable key={id} onPress={() => edit((s) => ({ ...s, accent: id, design: putColour(s.design, 'colours', 'accent', '') }))} accessibilityRole="radio" accessibilityState={{ checked: chosen }} accessibilityLabel={`Accent: ${id === 'theme' ? 'from the theme' : id}`} {...({ title: id === 'theme' ? 'From the theme' : say(id) } as object)}
                style={[styles.ring, { borderColor: chosen ? Brand.orange : 'transparent' }]}>
                <View style={[styles.dot, { backgroundColor: c, borderColor: theme.edge }]}>{id === 'theme' && <Icon name="star" size={12} color={c.toLowerCase() === '#ffffff' ? '#15171b' : '#ffffff'} />}</View>
              </Pressable>
            );
          })}
        </Group>
      </View>
      <View style={styles.own}>
        <View style={styles.ownHead}><T size="xs" bold style={styles.push}>Your own colours</T><Segmented options={['Light', 'Dark'] as const} value={side === 'dark' ? 'Dark' : 'Light'} onChange={(v) => setSide(v === 'Dark' ? 'dark' : 'light')} icons={{ Light: 'sun', Dark: 'moon' }} /></View>
        <ColourField key={`a${key}`} label="Accent" value={own.accent ?? ''} base={site.accent === 'theme' || key === 'dark' ? accent : ACCENT_COLOR[site.accent]} onChange={colour('accent')} />
        <ColourField key={`b${key}`} label="Background" value={own.background ?? ''} base={key === 'dark' ? '#14161a' : ground} onChange={colour('background')} />
        <ColourField key={`t${key}`} label="Text" value={own.text ?? ''} base={key === 'dark' ? '#f2f2ee' : ink} onChange={colour('text')} />
        {hard !== null && <Warn>{`This text is hard to read on that background (${hard.toFixed(1)} to 1, and it takes 4.5). On your page we change it until it reads.`}</Warn>}
      </View>
      <Choices label="Light or dark" kind="mode" names={CHOICES.mode} value={design.mode} paint={paint} width={86} says={(n) => (n === 'auto' ? 'Reader’s' : say(n))} note="Reader’s: as the screen it is read on."
        onChange={(v) => { if (v !== 'auto') setSide(v as 'light' | 'dark'); edit((s) => ({ ...s, design: put(s.design, 'mode', v) })); }} />
    </View>
  );
}

function Letters({ site, edit, paint, phone }: DockProps) {
  const { design } = site, old = site.font === 'theme' ? undefined : site.font;
  // the older, single font of a page is the same as choosing it for both
  const letters = (name: 'headings' | 'text') => (value: string) => edit((s) => {
    const both = s.font === 'theme' ? s.design : { ...s.design, headings: s.design.headings ?? s.font, text: s.design.text ?? s.font };
    return { ...s, font: 'theme', design: put(both, name, value) };
  });
  const row = (name: 'headings' | 'text', label: string, sample: string) => (
    <Group label={label}>
      {CHOICES[name].map((n) => (
        <Tile key={n} label={SHORT[n] ?? say(n)} tip={`${label}: ${n === 'theme' ? 'from the theme' : say(n)}`} width={84} on={(design[name] ?? old ?? 'theme') === n} onPress={() => letters(name)(n)}>
          <View style={[styles.sample, { backgroundColor: paint.ground }]}>
            {n === 'theme' ? <Icon name="star" size={15} color={paint.ink} /> : <T numberOfLines={1} style={{ color: paint.ink, fontSize: name === 'headings' ? 19 : 14, lineHeight: 26, fontWeight: name === 'headings' ? 700 : 400, ...(Platform.OS === 'web' ? { fontFamily: FACE[name === 'text' && n === 'grotesk' ? 'hanken' : name === 'text' && n === 'serif' ? 'text' : n] } : {}) }}>{sample}</T>}
          </View>
        </Tile>
      ))}
    </Group>
  );
  return (
    <View style={[styles.groups, phone && styles.groupsPhone]}>
      <View style={styles.pair}>{row('headings', 'Names and titles', 'Asha')}{row('text', 'Text', 'Words')}</View>
      <Choices label="Size" kind="size" names={CHOICES.size} value={design.size} paint={paint} onChange={(v) => edit((s) => ({ ...s, design: put(s.design, 'size', v) }))} />
    </View>
  );
}

function Shape({ site, edit, paint, phone }: DockProps) {
  const { design } = site, set = <K extends 'corners' | 'space' | 'width' | 'menu'>(key: K) => (v: string) => edit((s) => ({ ...s, design: put(s.design, key, v) as Design }));
  return (
    <View style={[styles.groups, phone && styles.groupsPhone]}>
      <View style={styles.pair}>
        <Choices label="Width of the page" kind="page" names={CHOICES.width} value={design.width} onChange={set('width')} paint={paint} width={92} />
        <Choices label="Corners" kind="corners" names={CHOICES.corners} value={design.corners} onChange={set('corners')} paint={paint} width={92} />
      </View>
      <View style={styles.pair}>
        <Choices label="Space between sections" kind="space" names={CHOICES.space} value={design.space} onChange={set('space')} paint={paint} width={92} />
        <Choices label="Menu at the top" kind="menu" names={CHOICES.menu} value={design.menu} onChange={set('menu')} paint={paint} width={92} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { borderTopWidth: 1 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingVertical: 7 },
  tabsPhone: { paddingHorizontal: 8, gap: 2 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13, minHeight: 36, borderRadius: Radius.control },
  tabPhone: { flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 2, paddingHorizontal: 4, minHeight: 48 },
  push: { flex: 1 },
  hint: { flex: 1, textAlign: 'right', paddingHorizontal: 10 },
  body: { flexGrow: 0, maxHeight: 300 },
  bodyPhone: { flexGrow: 0, maxHeight: 270 },
  bodyIn: { paddingTop: 4, paddingBottom: 16 },
  pressed: { opacity: 0.75 },
  shot: { borderWidth: 2, borderRadius: 11, overflow: 'hidden' },
  name: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  groups: { flexDirection: 'row', flexWrap: 'wrap', gap: 32, rowGap: 18, paddingHorizontal: 20 },
  groupsPhone: { flexDirection: 'column', gap: 18, paddingHorizontal: 16 },
  pair: { gap: 14 },
  three: { flexDirection: 'row', height: 40 },
  third: { flex: 1 },
  wide: { flex: 2 },
  ring: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 27, height: 27, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  own: { gap: 7, width: 360, maxWidth: '100%' },
  ownHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sample: { height: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
});
