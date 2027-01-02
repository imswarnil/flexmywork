// The companies as a line through time: where you work now at the top, then back. Each says for how long, and how much of it is in the log.
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { industryIcon } from '@/components/industry';
import { CompanyMark, ProjectMark } from '@/components/marks';
import { Pill, Row, T } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { publicName, years, type Company, type Project } from '@/data/live';
import { filedUnder } from '@/data/next';
import { lasted } from '@/data/project';
import type { Entry } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

type Look = { pressed: boolean; hovered?: boolean };
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const SHOWN = 4;
/** Still there first, then the one left last; without dates at the end. */
export const byTime = (all: Company[]) => [...all].sort((a, b) => Number(!!b.start && !b.end) - Number(!!a.start && !a.end) || (b.end || b.start).localeCompare(a.end || a.start));
export const entriesOf = (c: Company, projects: Project[], entries: Entry[]) => entries.filter((e) => e.companyId === c.id || projects.some((p) => p.companyId === c.id && filedUnder([e], p).length > 0)).length;

/** A small number with its picture, in a line of them. */
export function Count({ icon, children }: { icon: IconName; children: string }) {
  return <Row gap={5}><Icon name={icon} size={13} tone="soft" /><T size="sm" tone="soft">{children}</T></Row>;
}

function Stop({ company: c, projects, entries, last, onOpen }: { company: Company; projects: Project[]; entries: Entry[]; last: boolean; onOpen: () => void }) {
  const theme = useTheme(), router = useRouter(), wide = useWindowDimensions().width >= 700, now = !!c.start && !c.end, mine = projects.filter((p) => p.companyId === c.id), count = entriesOf(c, projects, entries);
  const time = c.start ? lasted({ start: c.start, end: c.end, status: '' }) : '';
  return (
    <View style={styles.stop}>
      <View style={styles.rail} aria-hidden>
        <View style={[styles.dot, { borderColor: now ? Brand.orange : theme.edge, backgroundColor: now ? Brand.orange : theme.background }]} />
        {!last && <View style={[styles.line, { backgroundColor: theme.line }]} />}
      </View>
      <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.line, boxShadow: theme.lift }]}>
        <Pressable onPress={onOpen} accessibilityRole="link" accessibilityLabel={`Open ${c.name}`} style={({ hovered }: Look) => [styles.head, hovered && { backgroundColor: theme.hover }]}>
          <CompanyMark name={c.name} icon={c.icon} size={40} />
          <View style={styles.words}>
            <Row gap={6}><T size="lg" bold>{c.name}</T>{c.confidential && <Icon name="lock" size={14} tone="soft" />}{now && <Pill dot={Brand.orange}>Now</Pill>}</Row>
            <T size="sm" tone="soft">{[c.role, c.place].filter(Boolean).join(' · ') || 'No role yet'}</T>
          </View>
          <View style={[styles.time, wide && styles.timeEnd]}><T size="sm">{years(c) || 'No dates yet'}</T>{time !== '' && <T size="sm" tone="soft">{time}</T>}</View>
        </Pressable>
        <Row gap={Spacing.three}>
          <Count icon="edit-3">{n(count, 'entry', 'entries')}</Count><Count icon="layers">{n(mine.length, 'project')}</Count>{c.industry !== '' && <Count icon={industryIcon(c.industry)}>{c.industry}</Count>}
        </Row>
        <Row gap={6}>
          {mine.slice(0, SHOWN).map((p) => <Pill key={p.id} lead={<ProjectMark project={p} size={16} />} label={`Open the project ${p.name}`} onPress={() => router.navigate({ pathname: '/projects', params: { project: p.id } })}>{p.name}</Pill>)}
          {mine.length > SHOWN && <Pill label={`All ${mine.length} projects at ${c.name}`} onPress={onOpen}>{`+${mine.length - SHOWN}`}</Pill>}
          <Pill icon="plus" label={`Add a project at ${c.name}`} onPress={() => router.navigate({ pathname: '/projects', params: { add: '1', company: c.id } })}>Project</Pill>
        </Row>
        {c.confidential && <T size="sm" tone="soft">Outside your log it is written as &quot;{publicName(c)}&quot;.</T>}
      </View>
    </View>
  );
}

export function Timeline({ companies, projects, entries, onOpen }: { companies: Company[]; projects: Project[]; entries: Entry[]; onOpen: (id: string) => void }) {
  const list = byTime(companies);
  return <View accessibilityRole="list">{list.map((c, i) => <Stop key={c.id} company={c} projects={projects} entries={entries} last={i === list.length - 1} onOpen={() => onOpen(c.id)} />)}</View>;
}

const styles = StyleSheet.create({
  stop: { flexDirection: 'row', gap: Spacing.three },
  rail: { width: 14, alignItems: 'center', paddingTop: 34 },
  dot: { width: 14, height: 14, borderWidth: 2, borderRadius: 7 },
  line: { position: 'absolute', top: 52, bottom: -30, width: 2, borderRadius: 1 },
  card: { flex: 1, minWidth: 0, gap: 12, marginBottom: Spacing.three, borderWidth: 1, borderRadius: Radius.card, padding: 20 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, margin: -8, padding: 8, borderRadius: Radius.control },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 200, gap: 2 },
  time: { gap: 2 },
  timeEnd: { alignItems: 'flex-end' },
});
