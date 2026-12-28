// What a "+" between two sections offers: the sections that are not on the page. One with something in it comes back there. One
// that has nothing yet says so, and leads to where it is filled.
import { useRouter, type Href } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { IconButton, MenuItem } from '@/components/popover';
import type { IconName } from '@/components/icon';
import { T } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { Parts } from '../parts';
import { PART_NAME, picked, type Site, type SitePart } from '../site';

const ICONS: Record<SitePart, IconName> = { about: 'user', experience: 'briefcase', projects: 'folder', log: 'clock', skills: 'star', education: 'award', contact: 'mail' };
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** What the section would show, or null for nothing. And where that is changed: `content` is the tab of the Website page. */
export function holds(part: SitePart, site: Site, parts: Parts): { says: string | null; empty: string; to: Href | 'content' } {
  const s = site.sections, { profile } = parts, some = (n: number, one: string, many?: string) => (n ? count(n, one, many) : null);
  switch (part) {
    case 'about': return { says: profile.about?.trim() ? 'The text from your profile' : null, empty: 'Write it on the You page', to: '/you' };
    case 'experience': return { says: some(picked(s.experience, parts.companies.map((c) => c.id)).length, 'company', 'companies'), empty: parts.companies.length ? 'Choose companies in Content' : 'Add a company first', to: parts.companies.length ? 'content' : '/companies' };
    case 'projects': return { says: some(picked(s.projects, parts.projects.map((p) => p.id)).length, 'project'), empty: parts.projects.length ? 'Choose projects in Content' : 'Add a project first', to: parts.projects.length ? 'content' : '/projects' };
    case 'log': return { says: some(s.log.items.length, 'entry', 'entries'), empty: 'Tick the entries to show, in Content', to: 'content' };
    case 'skills': return { says: some(picked(s.skills, parts.skills.map((k) => k.id)).length, 'skill'), empty: parts.skills.length ? 'Choose skills in Content' : 'Add a skill first', to: parts.skills.length ? 'content' : '/skills' };
    case 'education': return { says: some((profile.education?.length ?? 0) + s.certificates.items.length, 'line'), empty: 'Add a school on the You page', to: '/you' };
    case 'contact': return { says: 'A plain way to write to you', empty: '', to: 'content' };
  }
}
export function AddList({ hidden, site, parts, onAdd, onContent, onClose, phone }: { hidden: SitePart[]; site: Site; parts: Parts; onAdd: (part: SitePart) => void; onContent: () => void; onClose: () => void; phone: boolean }) {
  const theme = useTheme(), router = useRouter();
  return (
    <View role="menu" aria-label="Bring a section back" style={[styles.box, phone ? [styles.phone, { borderColor: theme.line }] : { boxShadow: theme.float }, { backgroundColor: phone ? theme.backgroundElement : theme.raised }]}>
      <View style={styles.head}><T size="sm" bold style={styles.flex}>Bring a section back</T><IconButton icon="x" label="Close" size={32} tone="soft" onPress={onClose} /></View>
      <ScrollView style={styles.list}>
        {hidden.map((part) => {
          const { says, empty, to } = holds(part, site, parts);
          return <MenuItem key={part} icon={ICONS[part]} note={says ?? empty} onPress={() => (says ? onAdd(part) : to === 'content' ? onContent() : router.navigate(to))}>{PART_NAME[part]}</MenuItem>;
        })}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: { width: 290, borderRadius: Radius.card, padding: 6 },
  phone: { width: '100%', borderTopWidth: 1, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, marginTop: -16, padding: 8 },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 10, minHeight: 34 },
  list: { maxHeight: 280, flexGrow: 0 },
});
