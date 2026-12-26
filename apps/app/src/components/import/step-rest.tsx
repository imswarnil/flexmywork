// Step 4: projects, skills, education, certificates, links and languages. Skills get no level: a resume
// does not say it, and we do not guess it.
import { StyleSheet, View } from 'react-native';

import { SkillIcon } from '@/components/skill-icon';
import { Button, Field, Pill, Row, T, Tick } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Proposal } from '@/data/import-api';
import { iconFor } from '@/lib/skill-names';

import { allSkills, ownProject, setListed, setProject, setSkill, setStudy, taken, type ListPart } from './model';
import { Certainty, Group, count, useLook } from './parts';

const LISTS: [ListPart, string, string][] = [['certificates', 'Certificates', 'Certificate'], ['languages', 'Languages', 'Language'], ['links', 'Links', 'Link']];

export function StepRest({ p, change, byProject }: { p: Proposal; change: (p: Proposal) => void; byProject: boolean }) {
  const look = useLook();
  const fresh = p.skills.filter((s) => !s.have), known = p.skills.length - fresh.length, projects = byProject ? p.projects : p.projects.filter(ownProject), uses = (id: string) => !byProject ? 0 : taken(p).filter((t) => t.point.project === id).length;
  const none = !projects.length && !p.skills.length && !p.education.length && LISTS.every(([k]) => !p[k].length);
  if (none) return <Group title="Nothing more was found" note="No projects, skills or education in this resume. Go on to the last page.">{null}</Group>;
  return (
    <>
      {projects.length > 0 && (
        <Group title="Projects" note="From headings and names in your resume.">
          {projects.map((r) => {
            const job = p.jobs.find((j) => j.id === r.job), n = uses(r.id);
            const about = [job?.company.value, n ? count(n, 'point') : '', r.highlights.length ? count(r.highlights.length, 'highlight') : ''].filter(Boolean).join(' · ');
            if (r.savedId) return <Row key={r.id} style={styles.gap}><Pill icon="folder">{r.name}</Pill><T size="sm" tone="soft">You have this one already.{n ? ` ${count(n, 'point')} will go to it.` : ''}</T></Row>;
            return (
              <Tick key={r.id} on={r.on} onChange={(on) => change(setProject(p, r.id, { on }))} label={`Add the project ${r.name}`}>
                <Row style={styles.gap}><Field box={styles.name} value={r.name} onChangeText={(name) => change(setProject(p, r.id, { name }))} onFocus={() => look(r.line)} accessibilityLabel="Project name" /><Certainty sure={r.sure} /></Row>
                {about !== '' && <T size="xs" tone="soft">{about}</T>}
                {r.on && r.about !== '' && <Field tall value={r.about} onChangeText={(about) => change(setProject(p, r.id, { about }))} onFocus={() => look(r.line)} accessibilityLabel={`About ${r.name}`} />}
              </Tick>
            );
          })}
        </Group>
      )}
      {p.skills.length > 0 && (
        <Group title="Skills" note={`We leave the level empty. ${known ? `${count(known, 'skill')} you already have ${known === 1 ? 'is' : 'are'} not shown.` : 'You can set it later.'}`}
          action={fresh.length > 1 ? <Button quiet onPress={() => change(allSkills(p, !fresh.every((s) => s.on)))}>{fresh.every((s) => s.on) ? 'Leave all out' : 'Use all'}</Button> : undefined}>
          <Row gap={6}>{fresh.map((s) => <Pill key={s.name} selected={s.on} lead={<SkillIcon icon={iconFor(s.name)} name={s.name} size={13} />} label={`${s.on ? 'Leave out' : 'Add'} ${s.name}`} onPress={() => { look(s.line); change(setSkill(p, s.name, !s.on)); }}>{s.name}</Pill>)}</Row>
          {!fresh.length && <T size="sm" tone="soft">You have every one of them already.</T>}
        </Group>
      )}
      {p.education.length > 0 && (
        <Group title="Education">
          {p.education.map((e, i) => (
            <Tick key={i} on={e.on} onChange={(on) => change(setStudy(p, i, { on }))} label={`Add ${e.degree || e.school}`}>
              <View style={styles.study}>
                <Field label="Degree" box={styles.wide} value={e.degree} onChangeText={(degree) => change(setStudy(p, i, { degree }))} onFocus={() => look(e.line)} />
                <Field label="School" box={styles.wide} value={e.school} onChangeText={(school) => change(setStudy(p, i, { school }))} onFocus={() => look(e.line)} />
                <Field label="From" box={styles.year} value={e.start} onChangeText={(start) => change(setStudy(p, i, { start }))} onFocus={() => look(e.line)} />
                <Field label="To" box={styles.year} value={e.end} onChangeText={(end) => change(setStudy(p, i, { end }))} onFocus={() => look(e.line)} />
              </View>
              <Row>{e.have ? <T size="xs" tone="soft">Already in your profile</T> : <Certainty sure={e.sure} />}</Row>
            </Tick>
          ))}
        </Group>
      )}
      {LISTS.map(([part, title, one]) => p[part].length > 0 && (
        <Group key={part} title={title}>
          <View style={part === 'languages' && styles.pairs}>{p[part].map((x, i) => (
            <View key={i} style={part === 'languages' && styles.pair}><Tick on={x.on} onChange={(on) => change(setListed(p, part, i, { on }))} label={`Add ${x.value}`}>
              <Row style={styles.gap}><Field box={styles.name} value={x.value} onChangeText={(value) => change(setListed(p, part, i, { value }))} onFocus={() => look(x.line)} accessibilityLabel={one} />{x.have && <T size="xs" tone="soft">You have it</T>}</Row>
            </Tick></View>
          ))}</View>
        </Group>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  gap: { gap: Spacing.two },
  pairs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three },
  pair: { flexGrow: 1, flexBasis: 180 },
  name: { flexGrow: 1, flexBasis: 120, maxWidth: 520 },
  study: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  wide: { flexGrow: 1, flexBasis: 170 },
  year: { flexGrow: 0, width: 72 },
});
