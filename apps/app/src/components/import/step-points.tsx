// Step 3: every point under a job becomes an entry of the work log, in the words of the resume. We guess
// what kind of work it was, the project and the tags; the person changes, cuts, joins or leaves out.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { Card, Field, Pill, Row, T, Tick, Toggle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { JobRead, Point, Proposal, Saved } from '@/data/import-api';
import { monthLabel } from '@/data/live';
import { KIND, type Kind } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

import { addProject, fileUnder, halves, mergeNext, setPoint, splitPoint, toAll } from './model';
import { Act, Group, count, useLook } from './parts';

type Props = { p: Proposal; change: (p: Proposal) => void; saved: Saved; /** Sort points into projects too? */ byProject: boolean };
const KINDS = Object.keys(KIND) as Kind[];
const KIND_ICON = { worked: 'briefcase', learned: 'book-open', challenge: 'flag' } as const;
const WHY: Record<Point['projectWhy'], string> = { heading: 'its heading in the resume', saved: 'you have this project', named: 'it is named in the point', repeated: 'the name comes back', '': '' };

/** "Between May 2026 and now": when a job's points were done, as near as the resume says. */
export function between(j: JobRead) {
  const a = j.start.value, b = j.end.value;
  if (!a && !b) return 'No dates yet';
  if (!a) return `Around ${monthLabel(b)}`;
  return a === b && !j.current ? `In ${monthLabel(a)}` : `Between ${monthLabel(a)} and ${j.current || !b ? 'now' : monthLabel(b)}`;
}

export function StepPoints({ p, change, saved, byProject, setByProject }: Props & { setByProject: (on: boolean) => void }) {
  const jobs = p.jobs.filter((j) => j.on && j.points.length);
  if (!jobs.length) return <Group title="No work points" note="There were no points under the jobs you chose. Go on to the rest.">{null}</Group>;
  return (
    <>
      <Card><Toggle icon="folder" on={byProject} onChange={setByProject}>Sort these points into projects too</Toggle><T size="sm" tone="soft">{byProject ? 'Each point shows the project we think it belongs to. Press it to change it.' : 'Each point goes under its company, and that is enough. You can add projects at any time later.'}</T></Card>
      {jobs.map((j) => <Job key={j.id} j={j} p={p} change={change} saved={saved} byProject={byProject} />)}
    </>
  );
}

function Job({ j, p, change, saved, byProject }: Props & { j: JobRead }) {
  const on = j.points.filter((x) => x.on).length, twins = j.points.filter((x) => x.twin).length;
  const [tag, setTag] = useState('');
  return (
    <Group title={j.company.value || 'Job'} note={[j.title.value, between(j)].filter(Boolean).join(' · ')}
      action={<Row>
        <T size="sm" tone="soft">{on} of {j.points.length}</T>
        {on < j.points.length - twins ? <Act onPress={() => change(toAll(p, j.id, { on: true }))}>Use all</Act> : <Act onPress={() => change(toAll(p, j.id, { on: false }))}>Leave all out</Act>}
        <Drop label="Change all" icon="edit-3" width={270} menu={(close) => (
          <>
            <MenuLabel>Kind, for the chosen ones</MenuLabel>
            {KINDS.map((k) => <MenuItem key={k} icon={KIND_ICON[k]} onPress={() => { change(toAll(p, j.id, { kind: k })); close(); }}>{KIND[k].label}</MenuItem>)}
            <MenuLabel>Add a tag to them</MenuLabel>
            <View style={styles.inMenu}><Field placeholder="Write a tag, then Enter" value={tag} onChangeText={setTag} onSubmitEditing={() => { const t = tag.trim().toLowerCase().replace(/^#/, '').slice(0, 24); if (t) change(toAll(p, j.id, { tag: t })); setTag(''); close(); }} accessibilityLabel="Tag for all" /></View>
            {byProject && <><MenuLabel>Project</MenuLabel>
            <Projects p={p} saved={saved} job={j} value="" pick={(next, id) => { change(toAll(next, j.id, { project: id })); close(); }} /></>}
          </>
        )} />
      </Row>}>
      {twins > 0 && <T size="sm" tone="soft">{count(twins, 'point')} {twins === 1 ? 'is' : 'are'} already in your log, so {twins === 1 ? 'it is' : 'they are'} not ticked.</T>}
      <View>{j.points.map((x, i) => <PointRow key={x.id} x={x} last={i === j.points.length - 1} j={j} p={p} change={change} saved={saved} byProject={byProject} />)}</View>
    </Group>
  );
}

function PointRow({ x, last, j, p, change, saved, byProject }: Props & { x: Point; last: boolean; j: JobRead }) {
  const theme = useTheme(), look = useLook();
  const [draft, setDraft] = useState<string | null>(null), [tag, setTag] = useState<string | null>(null);
  const project = p.projects.find((r) => r.id === x.project), parts = halves(x.text);
  const keep = () => { if (draft?.trim()) change(setPoint(p, x.id, { text: draft.trim() })); setDraft(null); };
  const show = () => look(x.line, x.to);
  return (
    <View style={[styles.point, !last && { borderBottomWidth: 1, borderColor: theme.line }]}>
      <Tick on={x.on} onChange={(on) => { show(); change(setPoint(p, x.id, { on })); }} label={`Add: ${x.text}`}>{null}</Tick>
      <View style={[styles.body, !x.on && styles.off]}>
        {draft === null
          ? <Pressable onPress={() => { show(); setDraft(x.text); }} accessibilityRole="button" accessibilityLabel={`Edit: ${x.text}`}><T size="sm" style={styles.words}>{x.text}</T></Pressable>
          : <View style={styles.edit}><Field tall autoFocus value={draft} onChangeText={setDraft} accessibilityLabel="The words of this point" onBlur={keep} /></View>}
        {x.twin !== '' && <Row gap={5}><Icon name="copy" size={12} tone="soft" /><T size="xs" tone="soft">Already in your log</T></Row>}
        {x.on && (
          <Row gap={6}>
            <Drop bare hint={`Kind: ${KIND[x.kind].label}`} width={220} label={<Pill dot={KIND[x.kind].color}>{KIND[x.kind].label}</Pill>} menu={(close) => KINDS.map((k) => <MenuItem key={k} icon={KIND_ICON[k]} selected={k === x.kind} onPress={() => { change(setPoint(p, x.id, { kind: k })); close(); }}>{KIND[k].label}</MenuItem>)} />
            {byProject && <Drop bare hint={project ? `Project: ${project.name}` : 'Pick a project'} width={280} label={<Pill icon="folder">{project ? project.name : 'Project'}</Pill>} menu={(close) => (
              <>
                {project && WHY[x.projectWhy] !== '' && <MenuLabel>{`Guessed: ${WHY[x.projectWhy]}`}</MenuLabel>}
                <Projects p={p} saved={saved} job={j} value={x.project} pick={(next, id) => { change(fileUnder(next, [x.id], id)); close(); }} />
              </>
            )} />}
            {x.tags.map((t) => <Pill key={t} onRemove={() => change(setPoint(p, x.id, { tags: x.tags.filter((o) => o !== t) }))}>{t}</Pill>)}
            {x.skills.filter((s) => !x.tags.some((t) => t.toLowerCase() === s.toLowerCase())).map((s) => <Pill key={s} icon="tool" onRemove={() => change(setPoint(p, x.id, { skills: x.skills.filter((o) => o !== s) }))}>{s}</Pill>)}
            {tag === null ? <Pill icon="plus" label="Add a tag" onPress={() => setTag('')}>tag</Pill>
              : <Field box={styles.tag} autoFocus value={tag} onChangeText={setTag} accessibilityLabel="New tag" placeholder="tag" onBlur={() => setTag(null)} onSubmitEditing={() => { const t = tag.trim().toLowerCase().replace(/^#/, '').slice(0, 24); if (t && !x.tags.includes(t)) change(setPoint(p, x.id, { tags: [...x.tags, t].slice(0, 10) })); setTag(null); }} />}
          </Row>
        )}
      </View>
      <Drop bare hint="More for this point" width={250} label={<IconLook />} menu={(close) => (
        <>
          <MenuItem icon="edit-2" onPress={() => { setDraft(x.text); close(); }}>Change the words</MenuItem>
          <MenuItem icon="search" onPress={() => { show(); close(); }}>Show it in the resume</MenuItem>
          {!last && <MenuItem icon="arrow-down" onPress={() => { change(mergeNext(p, x.id)); close(); }}>Join with the next one</MenuItem>}
          {parts && <MenuItem icon="scissors" note={`${parts[0].slice(0, 34)}... | ${parts[1].slice(0, 34)}...`} onPress={() => { change(splitPoint(p, x.id, parts)); close(); }}>Cut into two</MenuItem>}
          <MenuItem icon={x.on ? 'x' : 'check'} onPress={() => { change(setPoint(p, x.id, { on: !x.on })); close(); }}>{x.on ? 'Leave it out' : 'Use it'}</MenuItem>
        </>
      )} />
    </View>
  );
}
const IconLook = () => <View style={styles.more}><Icon name="more-horizontal" size={16} tone="soft" /></View>;

/** Pick a project of this resume, a saved one, or write a new name. */
function Projects({ p, saved, job, value, pick }: { p: Proposal; saved: Saved; job: JobRead; value: string; pick: (p: Proposal, id: string) => void }) {
  const [name, setName] = useState('');
  const here = p.projects.filter((r) => r.on || r.savedId), others = saved.projects.filter((s) => !p.projects.some((r) => r.savedId === s.id));
  const has = (n: string) => n.toLowerCase().includes(name.trim().toLowerCase());
  const add = () => { if (name.trim()) { const [next, id] = addProject(p, name, job.id); pick(next, id); } };
  return (
    <>
      <View style={styles.inMenu}><Field value={name} onChangeText={setName} placeholder="Find, or name a new project" accessibilityLabel="Project name" onSubmitEditing={add} /></View>
      {name.trim() !== '' && ![...here, ...saved.projects].some((r) => r.name.toLowerCase() === name.trim().toLowerCase()) && <MenuItem icon="plus" onPress={add}>{`New project: ${name.trim()}`}</MenuItem>}
      {value !== '' && <MenuItem icon="x" onPress={() => pick(p, '')}>No project</MenuItem>}
      {here.filter((r) => has(r.name)).map((r) => <MenuItem key={r.id} icon="folder" note={r.savedId ? 'Saved already' : 'From this resume'} selected={r.id === value} onPress={() => pick(p, r.id)}>{r.name}</MenuItem>)}
      {others.filter((r) => has(r.name)).slice(0, 12).map((r) => <MenuItem key={r.id} icon="folder" note="Saved already" onPress={() => { const [next, id] = addProject(p, r.name, '', r.id); pick(next, id); }}>{r.name}</MenuItem>)}
    </>
  );
}

const styles = StyleSheet.create({
  point: { flexDirection: 'row', gap: Spacing.one, paddingVertical: Spacing.two + 2, alignItems: 'flex-start' },
  body: { flex: 1, gap: Spacing.two, minWidth: 0 },
  off: { opacity: 0.55 },
  words: { lineHeight: 20, paddingTop: 5 },
  edit: { minWidth: 0 },
  tag: { width: 110 },
  more: { padding: 8 },
  inMenu: { paddingHorizontal: 8, paddingVertical: 4 },
});
