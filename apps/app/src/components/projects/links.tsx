// A project's links. GitHub, a live demo, a video and the like are known by their address and shown with
// their own picture, so a person only pastes; a label of their own wins.
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { IconButton } from '@/components/popover';
import { Field, Pill, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { ProjectLink } from '@/data/live';
import { host, linkKind } from '@/data/project';
import { useTheme } from '@/hooks/use-theme';

export const MAX_LINKS = 8;
const go = (url: string) => { Linking.openURL(/^https?:\/\//i.test(url) ? url : `https://${url}`).catch(() => {}); };
/** What a person typed is only opened when it is a web address. */
const isWeb = (url: string) => /^(https?:\/\/)?[^\s/:@]+\.[^\s:@]+(:\d+)?(\/\S*)?$/i.test(url);

const SLOTS = [{ name: 'Live demo', label: 'Live website', like: 'https://yourproject.com', icon: 'globe' }, { name: 'GitHub', label: 'GitHub', like: 'github.com/you/project', icon: 'github' }] as const;
const slotOf = (links: ProjectLink[], name: string) => { const said = links.findIndex((l) => l.label === name); return said >= 0 ? said : links.findIndex((l) => l.url !== '' && linkKind(l).name === name); };

/** The links of a project. With `onAdd`, a place for the live website and for GitHub stays there while it is empty. */
export function LinkButtons({ links, onAdd }: { links: ProjectLink[]; onAdd?: () => void }) {
  const theme = useTheme();
  return (
    <Row>
      {links.filter((l) => isWeb(l.url)).map((l) => {
        const k = linkKind(l), words = l.label === SLOTS[0].name ? SLOTS[0].label : l.label || (k.name === 'Link' ? host(l.url) : k.name);
        return (
          <Pressable key={l.url} onPress={() => go(l.url)} accessibilityRole="link" accessibilityLabel={`Open ${words}, ${host(l.url)}`} {...({ title: host(l.url) } as object)}
            style={({ hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [styles.link, { borderColor: hovered || focused ? theme.text : theme.edge, backgroundColor: theme.raised }]}>
            <Icon name={k.icon} size={16} /><T size="sm" bold numberOfLines={1} style={styles.shrink}>{words}</T><Icon name="arrow-up-right" size={13} tone="soft" />
          </Pressable>
        );
      })}
      {onAdd && SLOTS.filter((s) => slotOf(links, s.name) < 0).map((s) => (
        <Pressable key={s.name} onPress={onAdd} accessibilityRole="button" accessibilityLabel={`Add: ${s.label}`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.link, styles.empty, { borderColor: hovered ? theme.text : theme.edge }]}>
          <Icon name={s.icon} size={16} tone="soft" /><T size="sm" tone="soft">Add {s.label === 'GitHub' ? 'GitHub' : 'the live website'}</T>
        </Pressable>
      ))}
    </Row>
  );
}

export function LinkEditor({ links, onChange }: { links: ProjectLink[]; onChange: (links: ProjectLink[]) => void }) {
  const set = (i: number, patch: Partial<ProjectLink>) => onChange(links.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const add = () => onChange([...links, { label: '', url: '' }]);
  const at = SLOTS.map((s) => slotOf(links, s.name));
  /** The two everyone has get a field of their own. They are kept in the same list, under their label. */
  const fill = (n: number, url: string) => {
    const i = at[n], label = SLOTS[n].name;
    if (i < 0) { if (url && links.length < MAX_LINKS) onChange([...links, { label, url }]); return; }
    if (!url) onChange(links.filter((_, k) => k !== i)); else set(i, { url, label: links[i].label || label });
  };
  return (
    <View style={styles.list}>
      {SLOTS.map((s, n) => (
        <Field key={s.name} label={s.label} value={links[at[n]]?.url ?? ''} onChangeText={(url) => fill(n, url)} maxLength={300} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder={s.like} />
      ))}
      <T size="sm" style={styles.label}>Other links</T>
      {links.map((l, i) => {
        if (at.includes(i)) return null;
        const k = linkKind(l);
        return (
          <Row key={i} style={styles.row}>
            <View style={styles.known}><Icon name={k.icon} size={17} tone={l.url ? 'text' : 'soft'} /></View>
            <Field accessibilityLabel={`Address of link ${i + 1}`} value={l.url} onChangeText={(url) => set(i, { url })} maxLength={300} autoCapitalize="none" autoCorrect={false} autoFocus={!l.url} placeholder="https://" box={styles.url} />
            <Field accessibilityLabel={`Label of link ${i + 1}`} value={l.label} onChangeText={(label) => set(i, { label })} maxLength={40} placeholder={k.name === 'Link' ? 'Label' : k.name} box={styles.words} />
            <IconButton icon="trash-2" size={34} label={`Remove link ${i + 1}`} onPress={() => onChange(links.filter((_, n) => n !== i))} />
          </Row>
        );
      })}
      {links.length < MAX_LINKS && <Row>
        <Pill icon="plus" onPress={add}>Add a link: docs, a video, a design</Pill>
      </Row>}
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 9, minHeight: 38, paddingHorizontal: 12, maxWidth: '100%' },
  empty: { borderStyle: 'dashed' },
  list: { gap: Spacing.two + 2 },
  label: { fontWeight: 500 },
  row: { alignItems: 'center' },
  known: { width: 22, alignItems: 'center' },
  url: { flexBasis: 190, flexGrow: 4, minWidth: 0 },
  words: { flexBasis: 110, flexGrow: 1, minWidth: 0 },
});
