// Step 1: what we read about the person, beside the resume itself, and what still needs a look.
import { View, StyleSheet } from 'react-native';

import { Icon } from '@/components/icon';
import { Row, T, Tick } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Proposal } from '@/data/import-api';

import { setPerson, takePerson, toCheck, type PersonPart } from './model';
import { Act, Group, ReadField, count, useLook } from './parts';

const PARTS: [PersonPart, string, boolean][] = [['name', 'Name', false], ['headline', 'Headline', false], ['place', 'Where you are', false], ['about', 'Summary', true]];

export function StepRead({ p, change, go }: { p: Proposal; change: (p: Proposal) => void; go: (step: number) => void }) {
  const look = useLook();
  const points = p.jobs.reduce((n, j) => n + j.points.length, 0), check = toCheck(p).filter((c) => c.where !== 'person').length;
  const found: [string, number, number][] = [[count(p.jobs.length, 'job'), p.jobs.length, 1], [count(points, 'work point'), points, 2], [count(p.projects.length, 'project'), p.projects.length, 3], [count(p.skills.length, 'skill'), p.skills.length, 3], [count(p.education.length, 'place of study', 'places of study'), p.education.length, 3], [count(p.certificates.length, 'certificate'), p.certificates.length, 3], [count(p.languages.length, 'language'), p.languages.length, 3]];
  return (
    <>
      <Group title="Here is what we read" note="Nothing is saved yet. Change anything that is not right.">
        <View style={styles.found}>
          {found.filter(([, n]) => n > 0).map(([words, , step]) => <Act key={words} icon="check" onPress={() => go(step)}>{words}</Act>)}
        </View>
        {check > 0 && <Row gap={6} style={styles.look}><Icon name="eye" size={14} tone="soft" /><T size="sm" tone="soft" style={styles.words}>{count(check, 'part')} of your jobs and education could use a look. They are marked on the next pages.</T></Row>}
      </Group>
      <Group title="You">
        {PARTS.map(([part, label, tall]) => {
          const f = p.profile[part], differs = !!f.was && f.was.trim() !== f.value.trim() && !!f.value.trim();
          return (
            <ReadField key={part} label={label} read={f} tall={tall} onChange={(v) => change(setPerson(p, part, v))} box={styles.full} quietNone={part !== 'name'}
              action={differs ? <Tick on={f.on} onChange={(on) => change(takePerson(p, part, on))} label={`Use this ${label.toLowerCase()} in place of the saved one`}><T size="sm">Use this in place of what is saved now</T><T size="xs" tone="soft" numberOfLines={2}>Saved now: {f.was}</T></Tick> : f.was && f.was.trim() === f.value.trim() ? <T size="xs" tone="soft">The same as in your profile.</T> : undefined} />
          );
        })}
      </Group>
      {p.other.length > 0 && (
        <Group title="Not used" note="These parts have no place of their own here. They stay in your resume.">
          {p.other.map((o) => <Act key={`${o.heading}${o.line}`} icon="corner-down-right" onPress={() => look(o.line, o.line + o.lines.length)}>{o.heading || 'Other lines'}</Act>)}
        </Group>
      )}
    </>
  );
}
const styles = StyleSheet.create({ found: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four, rowGap: Spacing.one }, full: { flexBasis: 'auto' }, look: { flexWrap: 'nowrap', alignItems: 'flex-start' }, words: { flexShrink: 1 } });
