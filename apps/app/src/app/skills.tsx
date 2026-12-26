// Skills: what you can do, how well, when you last did it, and what you are learning. An entry in the
// log can name the skills it shows. A signed-in person's are saved to their account; on sample data
// they are kept until the page is reloaded. The parts are in `components/skills/`.
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { useKept } from '@/components/files/use-kept';
import { AddSkill } from '@/components/skills/add';
import { lastOf, monthOf, rankOf, type Seen, type Skill, type Source } from '@/components/skills/model';
import { SkillCloud, SkillRow } from '@/components/skills/views';
import { Card, Field, Label, Notice, Pill, Row, Screen, Segmented, Split, T, liveOr } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { LOG_SKILLS, PROFILE, SKILLS, type Entry } from '@/data/sample';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';

const VIEWS = ['List', 'Cloud'] as const;
const SORTS = ['Strongest', 'Recent', 'Name'] as const;
const SHOW = ['All', 'Hands-on', 'Learning', 'Not used for a while'] as const;
type Show = (typeof SHOW)[number];

function SkillsScreen({ src }: { src: Source }) {
  const [view, setView] = useKept('fmw-skills-view', VIEWS, 'List');
  const [sort, setSort] = useKept('fmw-skills-sort', SORTS, 'Strongest');
  const [show, setShow] = useState<Show>('All');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const old = monthOf(730);
  const fits: Record<Show, (s: Skill) => boolean> = {
    All: () => true, 'Hands-on': (s) => !!s.handsOn, Learning: (s) => s.wantToLearn,
    'Not used for a while': (s) => { const last = lastOf(s, src.seen(s.name)); return !s.wantToLearn && last !== '' && last < old; },
  };
  const shows = SHOW.filter((k) => k === 'All' || src.skills.some(fits[k])), on = shows.includes(show) ? show : 'All';
  const words = q.trim().toLowerCase();
  const shown = src.skills.filter((s) => fits[on](s) && s.name.toLowerCase().includes(words)).sort((a, b) => {
    const x = src.seen(a.name), y = src.seen(b.name), name = a.name.localeCompare(b.name);
    if (sort === 'Name') return name;
    if (sort === 'Recent') return lastOf(b, y).localeCompare(lastOf(a, x)) || name;
    return Number(a.wantToLearn) - Number(b.wantToLearn) || rankOf(b) - rankOf(a) || y.count - x.count || name;
  });
  return (
    <Screen title="Skills" lede="What you can do, how well, and what you are learning. Entries in your log show the proof.">
      <Split side={<>
        <AddSkill src={src} />
        <Card><Label>How skills are used</Label><T size="sm" tone="soft">Pick skills when you write an entry. Resumes and the learning plan then count what your log shows for each one, and never claim a skill you did not list.</T></Card>
      </>}>
        {src.loading ? <Notice loading>Loading your skills.</Notice>
          : src.failed ? <Notice error={src.failed} onRetry={src.reload} />
          : src.skills.length === 0 ? <Notice title="No skills yet.">Add the first one, or import your resume to fill them in.</Notice>
          : <Card>
            <Row style={styles.top}>
              <Label>{`${src.skills.length} ${src.skills.length === 1 ? 'skill' : 'skills'}`}</Label>
              <Segmented options={VIEWS} value={view} onChange={setView} icons={{ List: 'list', Cloud: 'cloud' }} />
            </Row>
            {src.skills.length > 5 && <Row style={styles.top}>
              {shows.length > 1 && <Row gap={6}>{shows.map((k) => <Pill key={k} selected={k === on} onPress={() => setShow(k)}>{k}</Pill>)}</Row>}
              <Field accessibilityLabel="Find a skill" placeholder="Find a skill" value={q} onChangeText={setQ} maxLength={40} box={styles.find} />
            </Row>}
            {view === 'Cloud'
              ? <><SkillCloud skills={shown} src={src} onPick={(id) => { setView('List'); setOpen(id); }} /><T size="xs" tone="soft" style={styles.center}>Bigger means your log shows it more. A dashed line means you are learning it.</T></>
              : <>
                {src.skills.length > 5 && <Row gap={6}><T size="xs" tone="soft">Order</T>{SORTS.map((k) => <Pill key={k} selected={k === sort} onPress={() => setSort(k)}>{k}</Pill>)}</Row>}
                {shown.map((s) => <SkillRow key={s.id} skill={s} src={src} open={open === s.id} onOpen={(o) => setOpen(o ? s.id : null)} />)}
              </>}
            {shown.length === 0 && <T size="sm" tone="soft">Nothing matches that.</T>}
          </Card>}
      </Split>
    </Screen>
  );
}

/** Counts once for the whole list: which entries name each skill, and the newest month. */
function seenIn(entries: Entry[], namesOf: (e: Entry) => string[]) {
  const all = new Map<string, Seen>();
  for (const e of entries) {
    const month = e.span ? e.span.to || monthOf(0) : monthOf(e.daysAgo);
    for (const name of new Set(namesOf(e).map((n) => n.toLowerCase()))) {
      const was = all.get(name);
      all.set(name, { count: (was?.count ?? 0) + 1, last: was && was.last > month ? was.last : month });
    }
  }
  return (name: string): Seen => all.get(name.toLowerCase()) ?? { count: 0, last: '' };
}

function LiveSkills() {
  const { skills, loading, failed, reload, saveSkill, removeSkill } = useWork();
  const { entries } = useStore();
  return <SkillsScreen src={{ skills, loading, failed, reload, save: saveSkill, remove: removeSkill, note: 'Saved to your account.', seen: seenIn(entries, (e) => e.skills ?? []) }} />;
}

const SAMPLE: Skill[] = [
  ...PROFILE.skills.map((name, i) => ({ id: `s${i}`, name, level: name === 'Go' ? undefined : (['expert', 'advanced', 'advanced', 'advanced', 'advanced', 'intermediate'] as const)[i] ?? ('intermediate' as const), wantToLearn: name === 'Go', handsOn: name !== 'Go' })),
  ...SKILLS.slice(0, 2).map((s, i) => ({ id: `w${i}`, name: s.name, wantToLearn: true })),
];
function SampleSkills() {
  const { entries } = useStore();
  const [skills, setSkills] = useState(SAMPLE);
  return <SkillsScreen src={{
    skills, note: 'Sample data: kept until the page is reloaded.',
    save: async (s) => {
      setSkills((all) => {
        const was = all.find((x) => x.name.toLowerCase() === s.name.toLowerCase());
        const wantToLearn = s.wantToLearn ?? was?.wantToLearn ?? false;
        const next: Skill = { ...was, ...s, id: was?.id ?? `n${all.length}`, name: was?.name ?? s.name, wantToLearn, level: wantToLearn ? undefined : (s.level === undefined ? was?.level : s.level || undefined) };
        return was ? all.map((x) => (x === was ? next : x)) : [...all, next];
      });
      return null;
    },
    remove: async (id) => { setSkills((all) => all.filter((x) => x.id !== id)); return null; },
    seen: seenIn(entries, (e) => Object.entries(LOG_SKILLS).filter(([, tags]) => e.tags.some((t) => (tags as string[]).includes(t))).map(([name]) => name)),
  }} />;
}

const styles = StyleSheet.create({
  top: { justifyContent: 'space-between', gap: Spacing.two + 2 },
  find: { width: 190 },
  center: { textAlign: 'center' },
});

export default liveOr(LiveSkills, SampleSkills);
