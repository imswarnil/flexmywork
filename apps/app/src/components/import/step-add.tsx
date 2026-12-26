// Step 5: everything that will be added, in one look, before the person says yes. And what came of it.
import { StyleSheet, View } from 'react-native';

import { Flexa } from '@/components/flexa';
import { Icon, type IconName } from '@/components/icon';
import { SeePro } from '@/components/billing/see-pro';
import { Button, Card, Row, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import type { Confirmed, Proposal, Saved } from '@/data/import-api';
import { KIND } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

import { counts, problems } from './model';
import { Act, Group, count } from './parts';
import { between } from './step-points';

const PART: Record<string, string> = { name: 'name', headline: 'headline', place: 'place', about: 'summary', links: 'links', education: 'education', languages: 'languages', certificates: 'certificates' };

export function StepAdd({ p, body, saved, go }: { p: Proposal; body: Confirmed; saved: Saved; go: (step: number) => void }) {
  const theme = useTheme(), n = counts(body, saved.skills), bad = problems(p);
  const rows: [IconName, string, number, string, number][] = [
    ['edit-3', count(n.entries, 'entry', 'entries'), n.entries, 'in your work log, marked as from your resume', 2],
    ['briefcase', count(n.companies, 'company', 'companies'), n.companies, n.merged ? `and ${count(n.merged, 'job')} joined to what you have` : 'with your title, place and dates', 1],
    ['folder', count(n.projects, 'project'), n.projects, body.projects.filter((x) => !x.savedId).map((x) => x.name).slice(0, 4).join(', '), 3],
    ['tool', count(n.skills, 'skill'), n.skills, 'with no level yet', 3],
    ['user', 'Your profile', n.profile, Object.keys(body.profile ?? {}).map((k) => PART[k] ?? k).join(', '), 0],
  ];
  const some = rows.filter(([, , k]) => k > 0);
  return (
    <>
      {bad.map((b) => <Warn key={b.id + b.text}>{b.text}{'  '}<T size="sm" bold style={{ color: theme.warnText, textDecorationLine: 'underline' }} onPress={() => go(b.step)} accessibilityRole="link">Go there</T></Warn>)}
      <Group title="This is what will be added" note="Nothing else is touched. You can undo the whole import afterwards.">
        {some.length ? <View style={styles.tiles}>
          {some.map(([icon, title, , note, step]) => (
            <View key={title} style={[styles.tile, { borderColor: theme.line, backgroundColor: theme.background }]}>
              <Icon name={icon} size={18} color={Brand.orange} />
              <T size="lg" bold>{title}</T>
              <T size="sm" tone="soft">{note}</T>
              <Act onPress={() => go(step)}>Change</Act>
            </View>
          ))}
        </View> : <T tone="soft">Nothing is ticked. Go back and choose what to bring in.</T>}
      </Group>
      {body.entries.length > 0 && (
        <Group title="In your work log" note="No exact day is made up. Each entry keeps the time of its job, so your streak and your calendar stay true.">
          {p.jobs.filter((j) => body.entries.some((e) => e.job === j.id)).map((j) => (
            <View key={j.id} style={styles.job}>
              <T bold>{j.company.value}</T>
              <T size="xs" tone="soft">{between(j)}</T>
              {body.entries.filter((e) => e.job === j.id).map((e, i) => (
                <Row key={i} style={styles.entry}><View style={[styles.dot, { backgroundColor: KIND[e.kind].color }]} /><T size="sm" style={styles.flex} numberOfLines={2}>{e.text}</T>{e.project !== '' && <T size="xs" tone="soft">{body.projects.find((x) => x.key === e.project)?.name ?? p.projects.find((x) => x.id === e.project)?.name}</T>}</Row>
              ))}
            </View>
          ))}
        </Group>
      )}
    </>
  );
}

/** After: what was made, where to see it, and the way back. */
export function Result({ title, lines, guest, undo, undoing, failed, open, again }: { title: string; lines: string[]; guest?: boolean; undo?: () => void; undoing?: boolean; failed?: string | null; open: { icon: IconName; label: string; go: () => void }[]; again: () => void }) {
  return (
    <Card style={styles.done}>
      <Flexa mood="joy" size={84} />
      <T size="xl" bold accessibilityRole="header" style={styles.center}>{title}</T>
      {lines.map((l) => <T key={l} tone="soft" style={styles.center}>{l}</T>)}
      {failed && <Warn>{failed}</Warn>}
      <SeePro when={failed} />
      <Row style={styles.middle}>{open.map((o, i) => <Button key={o.label} quiet={i > 0} icon={o.icon} onPress={o.go}>{o.label}</Button>)}</Row>
      <Row style={styles.middle} gap={Spacing.three}>
        {undo && <Act icon="rotate-ccw" onPress={undo}>{undoing ? 'Taking it back' : 'Undo this import'}</Act>}
        <Act icon="file-plus" onPress={again}>{guest ? 'Try another resume' : 'Import another resume'}</Act>
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  tile: { flexGrow: 1, flexBasis: 200, borderWidth: 1, borderRadius: 14, padding: Spacing.three, gap: 3 },
  job: { gap: 5, paddingTop: Spacing.one },
  entry: { flexWrap: 'nowrap', alignItems: 'flex-start', gap: Spacing.two },
  dot: { width: 7, height: 7, borderRadius: 4, marginTop: 6 },
  flex: { flex: 1 },
  done: { alignItems: 'center', paddingVertical: Spacing.five, gap: Spacing.two + 2 },
  center: { textAlign: 'center' },
  middle: { justifyContent: 'center', paddingTop: Spacing.one },
});
