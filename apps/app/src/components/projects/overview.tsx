// The projects together: how many and how far, what is worth telling next, what is going on, and the entries that stand under none.
import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { IntoProjects } from '@/components/companies/into-projects';
import { Go } from '@/components/go-row';
import { Divider, More, Panel, Row, Split, Stat, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Project } from '@/data/live';
import { filedUnder } from '@/data/next';
import { worthTelling } from '@/data/project-overview';
import type { Entry } from '@/data/sample';

type Props = { projects: Project[]; entries: Entry[]; cards: (some: Project[]) => ReactNode; /** With a part: its form opens there. */ onOpen: (id: string, part?: string) => void; onAll: () => void; onIdeas: () => void };
export function Overview({ projects, entries, cards, onOpen, onAll, onIdeas }: Props) {
  const filed = new Map(projects.map((p) => [p.id, filedUnder(entries, p)])), quiet = new Map([...filed].flatMap(([id, list]) => (list.length ? [[id, Math.min(...list.map((e) => e.daysAgo))] as const] : [])));
  const tell = worthTelling(projects, quiet), building = projects.filter((p) => p.status === 'building').sort((a, b) => (quiet.get(a.id) ?? 9999) - (quiet.get(b.id) ?? 9999));
  const finished = projects.filter((p) => p.status === 'shipped'), told = projects.filter((p) => p.results.length > 0).length, under = new Set([...filed.values()].flatMap((list) => list.map((e) => e.id))).size;
  const now = building.length ? building : [...finished].sort((a, b) => b.end.localeCompare(a.end));
  return (
    <>
      <View style={styles.stats}>
        <Stat icon="layers" label="Projects" value={`${projects.length}`} note={`${finished.length} finished`} onPress={onAll} />
        <Stat icon="activity" label="Going on" value={`${building.length}`} note={building.length ? building.slice(0, 2).map((p) => p.name).join(', ') : 'none right now'} />
        <Stat icon="trending-up" label="With a figure" value={`${told}`} note={told < projects.length ? `${projects.length - told} without one` : 'all of them'} />
        <Stat icon="edit-3" label="Entries under one" value={`${under}`} note={`of ${entries.length} in your log`} />
      </View>
      <Split sideWidth={360} side={<>
        {tell.length > 0 && <Panel icon="flag" title="Worth telling next" note="The gaps a reader would ask about.">
          <View>{tell.map((t, i) => <Fragment key={t.id}>{i > 0 && <Divider />}<Go icon={t.icon} title={t.title} note={t.note} onPress={() => onOpen(t.projectId, t.part)} /></Fragment>)}</View>
        </Panel>}
        <Panel icon="zap" title="What to build next"><Go icon="star" title="Ideas for a project" note="From your work, for a dream company or for another role." onPress={onIdeas} /></Panel>
      </>}>
        <Row style={styles.between}><T size="lg" bold accessibilityRole="header">{building.length ? 'Going on now' : 'The latest'}</T><Pressable onPress={onAll} accessibilityRole="link"><More>All projects</More></Pressable></Row>
        {cards(now.slice(0, 4))}
        <IntoProjects />
      </Split>
    </>
  );
}
const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  between: { justifyContent: 'space-between' },
});
