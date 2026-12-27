// One project in the list, and the small pieces that say its status and how long it took.
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { CompanyMark, ProjectBand, ProjectMark } from '@/components/marks';
import { SkillIcon } from '@/components/skill-icon';
import { Pill, Row, T } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { STATUS_NAME, type Company, type Project, type ProjectStatus } from '@/data/live';
import { KIND_NAME, kindOf, lasted, linkKind, when } from '@/data/project';
import { useTheme } from '@/hooks/use-theme';

import { resultLine } from '../../../../../services/app/src/results.mjs';

const STATUS_TONE: Record<ProjectStatus, string> = { idea: Brand.sun, building: Brand.orange, shipped: Brand.teal, paused: '#8b8f98' };
export function StatusPill({ status }: { status: Project['status'] }) {
  return status ? <Pill dot={STATUS_TONE[status]}>{STATUS_NAME[status]}</Pill> : null;
}

export function ProjectCard({ project: p, company, entries, onOpen }: { project: Project; company?: Company; entries: number; onOpen: () => void }) {
  const theme = useTheme();
  const long = lasted(p), dates = when(p);
  const changed = p.results[0] ? resultLine(p.results[0]) : p.outcome.split('\n')[0];
  const github = p.linkList.some((l) => linkKind(l).name === 'GitHub');
  return (
    <Pressable onPress={onOpen} accessibilityRole="link" accessibilityLabel={`Open ${p.name}`} style={({ hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [styles.card, { backgroundColor: theme.backgroundElement, borderColor: hovered || focused ? theme.text : theme.line, boxShadow: theme.lift }]}>
      {p.coverUrl && <Image source={{ uri: p.coverUrl }} style={styles.cover} contentFit="cover" alt="" />}
      {!p.coverUrl && !p.iconUrl && <ProjectBand project={p} height={132} />}
      {!p.coverUrl && !!p.iconUrl && <Image source={{ uri: p.iconUrl }} style={styles.cover} contentFit="cover" alt="" />}
      <View style={styles.body}>
        <Row gap={Spacing.two + 4} style={styles.head}>
          {!!p.coverUrl && <ProjectMark project={p} size={40} />}
          <View style={styles.flex}>
            <T bold numberOfLines={2}>{p.name}</T>
            <Row gap={5} style={styles.nowrap}>{company && <CompanyMark name={company.name} icon={company.icon} size={15} />}<T size="xs" tone="soft" numberOfLines={1} style={styles.shrink}>{company ? company.name : KIND_NAME[kindOf(p)]}</T>{company?.confidential && <Icon name="lock" size={11} tone="soft" />}</Row>
          </View>
        </Row>
        {(p.summary || p.about) !== '' && <T size="sm" tone="soft" numberOfLines={3}>{p.summary || p.about}</T>}
        {changed !== '' && <Row gap={6} style={styles.nowrap}><Icon name="trending-up" size={14} color={theme.accent} /><T size="sm" bold numberOfLines={1} style={styles.shrink}>{changed}</T></Row>}
        <View style={styles.flex} />
        {p.tech.length > 0 && <Row gap={6}>{p.tech.slice(0, 4).map((t) => <Pill key={t} lead={<SkillIcon name={t} size={13} />}>{t}</Pill>)}{p.tech.length > 4 && <T size="xs" tone="soft">and {p.tech.length - 4} more</T>}</Row>}
        <Row style={styles.foot}>
          <StatusPill status={p.status} />
          <T size="xs" tone="soft" numberOfLines={1} style={styles.shrink} {...({ title: dates } as object)}>{long || dates}</T>
          <View style={styles.flex} />
          {github && <Icon name="github" size={14} tone="soft" />}
          <T size="xs" tone="soft">{entries} {entries === 1 ? 'entry' : 'entries'}</T>
        </Row>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  nowrap: { flexWrap: 'nowrap' },
  card: { flexGrow: 1, flexBasis: 280, maxWidth: 420, borderWidth: 1, borderRadius: Radius.card, overflow: 'hidden' },
  cover: { width: '100%', height: 132 },
  body: { padding: Spacing.three, gap: Spacing.two + 2, flex: 1 },
  head: { flexWrap: 'nowrap' },
  foot: { flexWrap: 'nowrap' },
});
