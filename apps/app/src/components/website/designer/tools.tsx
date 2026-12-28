// The bar of what was pressed on the canvas: its name, up, down and hide, and the choices that belong to it alone, as drawings.
// On a wide window it floats on the section; on a phone it is what the strip under the canvas shows.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { IconButton } from '@/components/popover';
import { Button, Row, T } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { columnsOf, putPart, putTop, say, SECTION, TOP, type Design } from '../design';
import { PART_NAME, type SitePart } from '../site';
import type { SiteDesk } from '../use-site';
import type { Paint } from './glyph';
import type { Edit } from './history';
import type { Place } from './moves';
import { Choices } from './tile';
import type { Field, Words } from './words';
import { WordsForm } from './words-bar';

type Group = 'Words' | 'Layout' | 'Picture' | 'Width' | 'Background' | 'Title' | 'Columns' | 'Beside';
const ICONS: Record<Group, IconName> = { Words: 'edit-3', Layout: 'layout', Picture: 'user', Width: 'code', Background: 'droplet', Title: 'type', Columns: 'columns', Beside: 'sidebar' };
export const placeName = (place: Place) => (place === 'top' ? 'The top' : PART_NAME[place]);

export type ToolsProps = {
  place: Place; desk: SiteDesk; edit: Edit; words: Words; paint: Paint; phone: boolean; shown: SitePart[];
  onStep: (part: SitePart, by: -1 | 1) => void; onHide: (part: SitePart) => void; onClose: () => void; /** To where what is in it is chosen. */ onContent: () => void;
};
export function Tools({ place, desk, edit, words, paint, phone, shown, onStep, onHide, onClose, onContent }: ToolsProps) {
  const theme = useTheme(), { site } = desk, { design } = site, part = place === 'top' ? null : place;
  const at = part ? shown.indexOf(part) : -1, before = shown[at - 1];
  const groups: Group[] = part ? [...(part === 'about' ? ['Words' as const] : []), 'Width', 'Background', 'Title', ...(columnsOf(part) ? ['Columns' as const] : []), ...(before ? ['Beside' as const] : [])] : ['Words', 'Layout', 'Picture'];
  const [open, setOpen] = useState<Group | null>(phone ? groups[0] : null);
  const set = (next: (d: Design) => Design) => edit((s) => ({ ...s, design: next(s.design) }));
  const look = part ? design.sections?.[part] ?? {} : {};
  const pick = (key: 'width' | 'background' | 'title') => (v: string) => { if (part) set((d) => putPart(d, part, key, v === SECTION[key][0] ? undefined : v)); };
  const fields: Field[] = part ? ['about'] : ['name', 'headline', 'place', ...(site.sections.open.show ? ['looking' as const] : [])];

  const inside = () => {
    switch (open && groups.includes(open) ? open : null) {
      case 'Words': return <WordsForm fields={fields} words={words} desk={desk} />;
      case 'Layout': return <Choices label="How the top is laid out" kind="layout" names={TOP.layout} value={design.top?.layout} paint={paint} onChange={(v) => set((d) => putTop(d, 'layout', v))} note={design.top?.layout === 'cover' && !site.sections.cover.show ? 'A cover looks best with a wide picture. Add one in Content.' : undefined} />;
      case 'Picture': return <Choices label="Your picture" kind="picture" names={TOP.picture} value={design.top?.picture} paint={paint} onChange={(v) => set((d) => putTop(d, 'picture', v))} note={site.sections.photo.show ? undefined : 'Your picture is off. Switch it on in Content.'} />;
      case 'Width': return <Choices label="Width" kind="width" names={SECTION.width} value={look.width} paint={paint} onChange={pick('width')} />;
      case 'Background': return <Choices label="Background" kind="background" names={SECTION.background} value={look.background} paint={paint} onChange={pick('background')} />;
      case 'Title': return <Choices label="Where its title stands" kind="title" names={SECTION.title} value={look.title} paint={paint} onChange={pick('title')} />;
      case 'Columns': return part && <Choices label="Columns" kind="columns" names={['theme', ...Array.from({ length: columnsOf(part) }, (_, i) => String(i + 1))]} value={look.columns ? String(look.columns) : undefined} paint={paint} says={(n) => (n === 'theme' ? say(n) : n)} onChange={(v) => set((d) => putPart(d, part, 'columns', v === 'theme' ? undefined : Number(v)))} />;
      case 'Beside': return part && <Choices label={`Next to ${PART_NAME[before]}`} kind="beside" names={['theme', 'yes', 'no']} value={look.beside === undefined ? undefined : look.beside ? 'yes' : 'no'} paint={paint} says={(n) => ({ yes: 'Side by side', no: 'Under it' })[n] ?? say(n)} width={92} note="Two sections share a row on a wide screen, and stand under each other on a phone." onChange={(v) => set((d) => putPart(d, part, 'beside', v === 'theme' ? undefined : v === 'yes'))} />;
      default: return null;
    }
  };
  const tabs = groups.map((g) => (
    <Pressable key={g} onPress={() => setOpen(open === g && !phone ? null : g)} accessibilityRole="button" accessibilityState={{ expanded: open === g }} accessibilityLabel={g === 'Beside' ? `Next to ${PART_NAME[before]}` : g} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.tab, phone && styles.tabPhone, (open === g || hovered) && { backgroundColor: theme.backgroundSelected }]}>
      <Icon name={ICONS[g]} size={14} color={open === g ? theme.text : theme.textSecondary} /><T size="xs" bold={open === g}>{g === 'Beside' ? 'Side by side' : g}</T>
    </Pressable>
  ));
  const moves = part && (
    <>
      <IconButton icon="arrow-up" label={`Move ${PART_NAME[part]} up`} size={32} onPress={at > 0 ? () => onStep(part, -1) : undefined} tone={at > 0 ? undefined : 'soft'} />
      <IconButton icon="arrow-down" label={`Move ${PART_NAME[part]} down`} size={32} onPress={at < shown.length - 1 ? () => onStep(part, 1) : undefined} tone={at < shown.length - 1 ? undefined : 'soft'} />
      <IconButton icon="eye-off" label={`Hide ${PART_NAME[part]}`} size={32} onPress={() => onHide(part)} />
    </>
  );
  const content = part !== 'contact' && part !== 'about' && <Row><Button quiet icon="list" onPress={onContent}>{part ? 'Choose what is in it' : 'Picture, links and resume'}</Button></Row>;

  if (phone) {
    return (
      <View style={[styles.sheet, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]} role="region" aria-label={placeName(place)}>
        <View style={styles.head}><T bold style={styles.flex} numberOfLines={1}>{placeName(place)}</T>{moves}<IconButton icon="x" label="Done with this section" size={36} onPress={onClose} /></View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.none} contentContainerStyle={styles.tabs}>{tabs}</ScrollView>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.inside} keyboardShouldPersistTaps="handled">{inside()}{content}</ScrollView>
      </View>
    );
  }
  const shows = inside();
  return (
    <>
      <T size="sm" bold numberOfLines={1} style={styles.name}>{part === 'education' ? 'Education' : placeName(place)}</T>
      {moves}
      <View style={[styles.rule, { backgroundColor: theme.line }]} />
      {tabs}
      <View style={[styles.rule, { backgroundColor: theme.line }]} />
      <IconButton icon="x" label="Done with this section" size={32} tone="soft" onPress={onClose} />
      {shows && <ToolPanel>{shows}{content}</ToolPanel>}
    </>
  );
}
function ToolPanel({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.panel, { backgroundColor: theme.raised, boxShadow: theme.float }]} {...({ dataSet: { dzpanel: '' } } as object)}>{children}</View>;
}
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  none: { flexGrow: 0 },
  name: { paddingHorizontal: 6, flexShrink: 0 },
  rule: { width: 1, height: 20, marginHorizontal: 4 },
  tab: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 9, borderRadius: Radius.control },
  tabPhone: { minHeight: 40, paddingHorizontal: 12 },
  tabs: { gap: 4, paddingHorizontal: 12 },
  panel: { borderRadius: Radius.card, padding: 14, gap: 14 },
  sheet: { borderTopWidth: 1, borderTopLeftRadius: Radius.window, borderTopRightRadius: Radius.window, marginTop: -16, paddingTop: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 16, paddingRight: 8, minHeight: 46 },
  scroll: { maxHeight: 250, flexGrow: 0 },
  inside: { padding: 16, paddingTop: 12, gap: 14 },
});
