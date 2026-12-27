// Write a strength, or something you work on. For a strength, lines from the log can be ticked as proof.
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Picker } from '@/components/picker';
import { Sheet } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Field, Pill, Row, T, Tick, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Line, Proof, StrengthDraft } from '@/data/skills';

import { whereOf } from './lines';
import type { SkillData } from './model';

const MOST = 8;
export function StrengthForm({ start, data, onSave, onClose, remove }: { start: StrengthDraft; data: SkillData; onSave: (s: StrengthDraft) => Promise<string | null>; onClose: () => void; remove: ReactNode }) {
  const work = start.kind === 'work';
  const [title, setTitle] = useState(start.title ?? ''), [text, setText] = useState(start.text ?? ''), [doing, setDoing] = useState(start.doing ?? '');
  const [skills, setSkills] = useState(start.skills ?? []), [proof, setProof] = useState<Proof[]>(start.proof ?? []);
  const [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const lines: Line[] = data.skills.filter((s) => skills.includes(s.name)).flatMap((s) => data.seen(s).lines);
  if (/help|mentor|teach/i.test(title)) lines.push(...data.evidence.helped.lines);
  const offered = lines.filter((l, i) => l.from === 'entry' && lines.findIndex((x) => x.text === l.text) === i).slice(0, 10);
  const own = proof.filter((p) => !offered.some((l) => l.text === p.text));
  const tick = (l: Line, on: boolean) => setProof(on ? [...proof, { entryId: data.live ? l.id : '', date: l.date, text: l.text }].slice(0, MOST) : proof.filter((p) => p.text !== l.text));
  const save = async () => {
    if (!title.trim()) { setProblem('Write what it is first.'); return; }
    setSaving(true);
    const said = await onSave({ id: start.id, kind: start.kind, title: title.trim(), text: text.trim(), skills, ...(work ? { doing: doing.trim() } : { proof }) });
    setSaving(false); setProblem(said);
    if (!said) onClose();
  };
  return (
    <Sheet open onClose={onClose} title={start.id ? 'Change it' : work ? 'Something you work on' : 'Add a strength'} icon={work ? 'trending-up' : 'zap'} width={520}
      foot={<>{problem && <Warn>{problem}</Warn>}<Row><Button onPress={save} disabled={saving}>{saving ? 'Saving.' : 'Save'}</Button><Button quiet onPress={onClose} disabled={saving}>Cancel</Button></Row></>}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Field label={work ? 'What is harder for you?' : 'What are you good at?'} value={title} onChangeText={setTitle} maxLength={120} autoFocus={!title} placeholder={work ? 'Like: I take on too much before I ask' : 'Like: Finding why something is slow'} hint="Say it as you would say it out loud." />
        <Field tall label={work ? 'When does it show?' : 'One example'} value={text} onChangeText={setText} maxLength={1000} placeholder={work ? 'One line about when it gets in the way' : 'What it was, what you did, and what changed'} />
        {work && <Field tall label="What do you do about it?" value={doing} onChangeText={setDoing} maxLength={1000} placeholder="Something you already do, and what is better since" hint="This is the part an interviewer listens for." />}
        <View style={styles.part}>
          <T size="sm" style={styles.label}>Skills it is about</T>
          <Row>{skills.map((k) => <Pill key={k} lead={<SkillIcon name={k} size={13} />} onRemove={() => setSkills(skills.filter((x) => x !== k))}>{k}</Pill>)}
            <Picker many skills icon="award" label="Pick skills" hint="Pick skills" value={skills} options={data.skills.map((s) => ({ id: s.name, label: s.name, icon: s.icon }))} empty="No skills in your list yet." onPick={(k) => setSkills(skills.includes(k) ? skills.filter((x) => x !== k) : [...skills, k].slice(0, 10))} />
          </Row>
        </View>
        {!work && <View style={styles.part}>
          <T size="sm" style={styles.label}>Proof from your log</T>
          {offered.length === 0 && own.length === 0 && <T size="sm" tone="soft">Pick a skill above, and the lines of your log that show it are listed here.</T>}
          {own.map((p) => <Tick key={p.text} on label={p.text} onChange={() => setProof(proof.filter((x) => x !== p))}><T size="sm">{p.text}</T><T size="xs" tone="soft">{whereOf(p)}</T></Tick>)}
          {offered.map((l) => <Tick key={l.id + l.text} label={l.text} on={proof.some((p) => p.text === l.text)} onChange={(on) => tick(l, on)}><T size="sm">{l.text}</T><T size="xs" tone="soft">{whereOf(l)}</T></Tick>)}
        </View>}
        {remove}
      </ScrollView>
    </Sheet>
  );
}
const styles = StyleSheet.create({ body: { padding: Spacing.three, gap: Spacing.three + 4 }, part: { gap: Spacing.two }, label: { fontWeight: 500 } });
