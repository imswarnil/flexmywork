// Add a skill or a certificate to learn. A certificate can start with steps that hold for any exam.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Sheet } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Field, Pill, Row, Segmented, T, Toggle, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { suggest } from '@/data/skill-list';
import type { UpskillItem, UpskillKind } from '@/data/upskill';
import { PREPARE } from '@/data/upskill-plan';

import type { UpskillList } from './use-list';

const KINDS = ['Skill', 'Certificate'] as const;
export function AddUpskill({ list, kind: first = 'skill', onClose, onMade }: { list: UpskillList; kind?: UpskillKind; onClose: () => void; onMade: (i: UpskillItem) => void }) {
  const [kind, setKind] = useState<UpskillKind>(first), [name, setName] = useState(''), [why, setWhy] = useState(''), [provider, setProvider] = useState('');
  const [date, setDate] = useState(''), [steps, setSteps] = useState(true), [start, setStart] = useState(true), [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const cert = kind === 'certificate', ideas = cert ? [] : suggest(name, [name], 5);
  const save = async () => {
    if (!name.trim()) { setProblem('Write what you want to learn first.'); return; }
    setSaving(true);
    const out = await list.save({ kind, name: name.trim(), status: start ? 'doing' : 'planned', reasons: why.trim() ? [{ kind: 'self', label: why.trim() }] : [], ...(cert ? { provider: provider.trim(), examDate: date, steps: steps ? PREPARE.map((text) => ({ text })) : [] } : { target: date }) });
    setSaving(false);
    if (typeof out === 'string') setProblem(out); else onMade(out);
  };
  return (
    <Sheet open onClose={onClose} title="Add to Upskill" icon="trending-up" width={480}
      foot={<>{problem && <Warn>{problem}</Warn>}<Row><Button icon="plus" onPress={save} disabled={saving}>{saving ? 'Saving.' : 'Add'}</Button><Button quiet onPress={onClose} disabled={saving}>Cancel</Button></Row></>}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Segmented options={KINDS} value={cert ? 'Certificate' : 'Skill'} onChange={(k) => setKind(k === 'Skill' ? 'skill' : 'certificate')} icons={{ Skill: 'book-open', Certificate: 'award' }} />
        <View style={styles.box}>
          <Field autoFocus label={cert ? 'Which certificate?' : 'What do you want to learn?'} value={name} onChangeText={(t) => { setName(t); setProblem(null); }} maxLength={120} placeholder={cert ? 'Its name, as the exam calls it' : 'Like: Kubernetes, Negotiation'} />
          {ideas.length > 0 && <Row gap={6}>{ideas.map((i) => <Pill key={i} lead={<SkillIcon name={i} size={13} />} onPress={() => setName(i)}>{i}</Pill>)}</Row>}
        </View>
        <Field label="Why?" value={why} onChangeText={setWhy} maxLength={300} placeholder="One line. It helps on the slow days." hint="Jobs and goals that ask for it can be added from their own pages." />
        {cert && <Field label="Who gives it" value={provider} onChangeText={setProvider} maxLength={120} placeholder="If you know it" />}
        <DateField label={cert ? 'Exam date' : 'Target date'} value={date} onChange={setDate} placeholder="Not yet" />
        {cert && <View style={styles.box}><Toggle on={steps} onChange={setSteps} icon="check-square">Start with a checklist</Toggle><T size="xs" tone="soft">General steps: read the exam guide, list its topics, practise, book, revise. We do not know what your exam asks, so take that from its own guide.</T></View>}
        <Toggle on={start} onChange={setStart} icon="play">I am starting it now</Toggle>
      </ScrollView>
    </Sheet>
  );
}
const styles = StyleSheet.create({ body: { padding: Spacing.three, gap: Spacing.three + 4 }, box: { gap: 6 } });
