// Skills: what you can do and how well, and what you want to learn. An entry in the log can name the
// skills it shows. A signed-in person's are saved to their account; on sample data they are kept
// until the page is reloaded.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Choice, RemoveAsk } from '@/components/forms';
import { Button, Card, Field, Label, Notice, Pill, Row, Screen, Split, T, Toggle, Warn, liveOr } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { LEVELS, type Level, type Skill } from '@/data/live';
import { LOG_SKILLS, PROFILE, SKILLS } from '@/data/sample';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';

type Source = {
  skills: Skill[]; loading?: boolean; failed?: string | null; reload?: () => void;
  save: (s: { name: string; level?: Level | ''; wantToLearn?: boolean }) => Promise<string | null>;
  remove: (id: string) => Promise<string | null>;
  /** How many loaded entries show this skill. */
  shown: (name: string) => number;
  note: string;
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function SkillRow({ skill, src }: { skill: Skill; src: Source }) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const change = async (patch: { level?: Level | ''; wantToLearn?: boolean }) => setProblem(await src.save({ name: skill.name, ...patch }));
  const n = src.shown(skill.name);
  return (
    <View style={styles.skill}>
      <Row style={styles.between}>
        <Row style={styles.name}><T bold>{skill.name}</T>{skill.level && <Pill dot={Brand.teal}>{cap(skill.level)}</Pill>}{n > 0 && <T size="xs" tone="soft">{n} {n === 1 ? 'entry' : 'entries'}</T>}</Row>
        <Button quiet label={open ? `Close ${skill.name}` : `Change ${skill.name}`} onPress={() => setOpen(!open)}>{open ? 'Close' : 'Change'}</Button>
      </Row>
      {open && <View style={styles.edit}>
        <Choice label="Level" none="Not set" options={LEVELS} names={cap} value={skill.level ?? ''} onChange={(level) => change({ level })} />
        <Toggle on={skill.wantToLearn} onChange={(wantToLearn) => change({ wantToLearn })}>I want to learn this, or get better at it</Toggle>
        <Row><RemoveAsk what={skill.name} onRemove={() => src.remove(skill.id)} /></Row>
        <T size="xs" tone="soft">A skill is known by its name. To rename it, remove it and add it again.</T>
      </View>}
      {problem && <Warn>{problem}</Warn>}
    </View>
  );
}

function SkillsScreen({ src }: { src: Source }) {
  const [name, setName] = useState('');
  const [level, setLevel] = useState<Level | ''>('');
  const [want, setWant] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const have = src.skills.filter((s) => !s.wantToLearn), learn = src.skills.filter((s) => s.wantToLearn);
  const add = async () => {
    if (!name.trim()) return setProblem('Write the skill first.');
    setSaving(true);
    const said = await src.save({ name: name.trim(), level: level || undefined, wantToLearn: want });
    setSaving(false);
    setProblem(said);
    if (!said) { setName(''); setLevel(''); setWant(false); }
  };
  return (
    <Screen title="Skills" lede="What you can do, how well, and what you want to learn next. Entries in your log can name the skills they show.">
      <Split
        side={<>
          <Card>
            <Label>Add a skill</Label>
            <Field label="Skill" value={name} onChangeText={setName} maxLength={40} placeholder="Like: PostgreSQL" onSubmitEditing={add} />
            <Choice label="Level" none="Not set" options={LEVELS} names={cap} value={level} onChange={setLevel} />
            <Toggle on={want} onChange={setWant}>I want to learn this</Toggle>
            {problem && <Warn>{problem}</Warn>}
            <Row><Button onPress={add} disabled={saving}>{saving ? 'Saving.' : 'Add skill'}</Button></Row>
            <T size="xs" tone="soft">{src.note}</T>
          </Card>
          <Card><Label>How skills are used</Label><T size="sm" tone="soft">Pick skills when you write an entry. Later, resumes and the learning plan count what your log shows for each one, and never claim a skill it does not show.</T></Card>
        </>}>
        {src.loading ? <Notice loading>Loading your skills.</Notice>
          : src.failed ? <Notice error={src.failed} onRetry={src.reload} />
          : src.skills.length === 0 ? <Notice title="No skills yet.">Add the first one, or import your resume to fill them in.</Notice>
          : <>
            <Card>
              <Row style={styles.between}><Label>What you can do</Label><T size="xs" tone="soft">{have.length}</T></Row>
              {have.length === 0 && <T size="sm" tone="soft">Nothing here yet.</T>}
              {have.map((s) => <SkillRow key={s.id} skill={s} src={src} />)}
            </Card>
            <Card>
              <Row style={styles.between}><Label>What you want to learn</Label><T size="xs" tone="soft">{learn.length}</T></Row>
              {learn.length === 0 && <T size="sm" tone="soft">Nothing here yet. Switch on &quot;I want to learn this&quot; for a skill.</T>}
              {learn.map((s) => <SkillRow key={s.id} skill={s} src={src} />)}
            </Card>
          </>}
      </Split>
    </Screen>
  );
}

function LiveSkills() {
  const { skills, loading, failed, reload, saveSkill, removeSkill } = useWork();
  const { entries } = useStore();
  return <SkillsScreen src={{ skills, loading, failed, reload, save: saveSkill, remove: removeSkill, note: 'Saved to your account.', shown: (name) => entries.filter((e) => e.skills?.some((s) => s.toLowerCase() === name.toLowerCase())).length }} />;
}

const SAMPLE: Skill[] = [
  ...PROFILE.skills.map((name, i) => ({ id: `s${i}`, name, level: (['expert', 'advanced', 'advanced', 'advanced', 'advanced', 'intermediate'] as const)[i] ?? ('intermediate' as const), wantToLearn: name === 'Go' })),
  ...SKILLS.slice(0, 2).map((s, i) => ({ id: `w${i}`, name: s.name, level: 'beginner' as const, wantToLearn: true })),
];
function SampleSkills() {
  const { entries } = useStore();
  const [skills, setSkills] = useState(SAMPLE);
  return <SkillsScreen src={{
    skills, note: 'Sample data: kept until the page is reloaded.',
    save: async (s) => {
      setSkills((all) => {
        const old = all.find((x) => x.name.toLowerCase() === s.name.toLowerCase());
        const next: Skill = { id: old?.id ?? `n${all.length}`, name: old?.name ?? s.name, level: s.level === undefined ? old?.level : s.level || undefined, wantToLearn: s.wantToLearn ?? old?.wantToLearn ?? false };
        return (old ? all.map((x) => (x === old ? next : x)) : [...all, next]).sort((a, b) => a.name.localeCompare(b.name));
      });
      return null;
    },
    remove: async (id) => { setSkills((all) => all.filter((x) => x.id !== id)); return null; },
    shown: (name) => entries.filter((e) => e.tags.some((t) => (LOG_SKILLS[name] ?? []).includes(t))).length,
  }} />;
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.two },
  name: { flexShrink: 1 },
  skill: { gap: Spacing.two, paddingVertical: 4 },
  edit: { gap: Spacing.two, paddingBottom: Spacing.two },
});

export default liveOr(LiveSkills, SampleSkills);
