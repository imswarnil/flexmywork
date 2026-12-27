// Everything about one skill or certificate being learned. Each change is saved as it is made; a text field when it is left.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { RemoveAsk } from '@/components/forms';
import { Sheet } from '@/components/popover';
import { Button, Field, Label, Outside, Row, Segmented, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { UPSKILL_STATUS, UPSKILL_STATUS_NAME, type UpskillDraft, type UpskillItem } from '@/data/upskill';
import { daysTo } from '@/data/upskill-plan';
import { useTheme } from '@/hooks/use-theme';

import { Checklist } from './checklist';
import { Finish } from './finish';
import { Face, whenOf } from './item-card';
import { PracticeLog } from './practice';
import { Reasons } from './reasons';
import type { UpskillList } from './use-list';

const NAMES = UPSKILL_STATUS.map((s) => UPSKILL_STATUS_NAME[s]);
const host = (l: string) => l.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

export function UpskillDetail({ item, list, onClose }: { item: UpskillItem; list: UpskillList; onClose: () => void }) {
  const theme = useTheme(), cert = item.kind === 'certificate', left = daysTo(item.examDate);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const [notes, setNotes] = useState(item.notes), [provider, setProvider] = useState(item.provider), [link, setLink] = useState(''), [why, setWhy] = useState('');
  const save = async (d: UpskillDraft) => { setBusy(true); const out = await list.save({ id: item.id, ...d }); setBusy(false); setProblem(typeof out === 'string' ? out : null); return typeof out !== 'string'; };
  const addLink = async () => { const l = link.trim(); if (l && (await save({ links: [...item.links, /^https?:\/\//.test(l) ? l : `https://${l}`] }))) setLink(''); };
  const addWhy = async () => { if (why.trim() && (await save({ reasons: [...item.reasons, { kind: 'self', label: why.trim() }] }))) setWhy(''); };
  return (
    <Sheet open onClose={onClose} title={item.name} width={560}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.top}><Face item={item} size={46} /><T size="sm" tone="soft" style={styles.flex}>{[cert ? 'Certificate' : 'Skill', whenOf(item)].join(' · ')}</T></View>
        {problem && <Warn>{problem}</Warn>}
        {!cert && <Segmented options={NAMES} value={UPSKILL_STATUS_NAME[item.status]} onChange={(n) => { save({ status: UPSKILL_STATUS[NAMES.indexOf(n)] }); }} />}
        {cert && item.status === 'planned' && <Row><Button icon="play" disabled={busy} onPress={() => save({ status: 'doing' })}>Start preparing</Button></Row>}
        {cert && item.status === 'doing' && left !== null && <View style={[styles.count, { backgroundColor: theme.sunken }]}><T size="xxl" bold mono>{Math.abs(left)}</T><T size="sm" tone="soft" style={styles.flex}>{left < 0 ? `${left === -1 ? 'day' : 'days'} since the exam. How did it go?` : left === 0 ? 'days left. It is today. Good luck.' : `${left === 1 ? 'day' : 'days'} to the exam`}</T></View>}
        {item.status === 'done' && (!cert || item.result === 'passed') && <Finish item={item} />}
        <View style={styles.part}>
          <Label>Why</Label>
          {item.reasons.length === 0 && <T size="sm" tone="soft">No reason written yet.</T>}
          <Reasons reasons={item.reasons} most={12} onLeave={onClose} />
          <View style={styles.add}><Field accessibilityLabel="Add a reason" placeholder="Add a reason of your own" value={why} onChangeText={setWhy} maxLength={300} onSubmitEditing={addWhy} box={styles.flex} /><Button quiet icon="plus" label="Add the reason" disabled={busy || !why.trim()} onPress={addWhy} /></View>
        </View>
        {cert
          ? <Row style={styles.fields}><DateField label="Exam date" value={item.examDate} onChange={(examDate) => { save({ examDate }); }} placeholder="Not booked yet" box={styles.half} /><Field label="Who gives it" value={provider} onChangeText={setProvider} maxLength={120} onBlur={() => { if (provider.trim() !== item.provider) save({ provider: provider.trim() }); }} box={styles.half} /></Row>
          : <DateField label="Target date" value={item.target} onChange={(target) => { save({ target }); }} placeholder="No date" />}
        <Checklist title={cert ? 'Preparation' : 'Steps'} note={!cert && !item.steps.length ? 'Small ones work best: something you can do in a day.' : undefined} lines={item.steps} most={40} busy={busy} onChange={(steps) => save({ steps })} />
        {cert && <Checklist title="Exam topics" note={item.topics.length ? undefined : 'Take them from the official exam guide. We never guess what an exam covers.'} lines={item.topics} most={80} busy={busy} onChange={(topics) => save({ topics })} paste={{ act: 'Paste topics from the exam guide', label: 'Paste the topics here', hint: 'Each line becomes a topic to tick. Bullets and numbers are taken off.' }} />}
        <PracticeLog item={item} busy={busy} onChange={(practice) => save({ practice })} />
        {cert && item.status !== 'planned' && <View style={styles.part}>
          <Label>Result</Label>
          {item.result === 'passed' ? <Row><T size="sm" style={styles.flex}>Passed.</T><Button quiet disabled={busy} onPress={() => save({ result: '', status: 'doing' })}>Undo</Button></Row> : <>
            <T size="sm" tone="soft">{item.result === 'failed' ? 'Not this time. Your topics and practice are kept, so you can go on from here. Set a new date when you have one.' : 'After the exam, tell us how it went.'}</T>
            <Row><Button icon="check" disabled={busy} onPress={() => save({ result: 'passed', status: 'done' })}>I passed</Button>{item.result !== 'failed' && <Button quiet disabled={busy} onPress={() => save({ result: 'failed', status: 'doing', examDate: '' })}>Not this time</Button>}</Row>
          </>}
        </View>}
        <View style={styles.part}>
          <Label>Links</Label>
          {item.links.map((l) => <Row key={l} style={styles.link}><View style={styles.flex}><Outside href={l}>{host(l)}</Outside></View><Button quiet icon="x" label={`Remove ${host(l)}`} disabled={busy} onPress={() => save({ links: item.links.filter((x) => x !== l) })} /></Row>)}
          {item.links.length < 10 && <View style={styles.add}><Field accessibilityLabel="Add a link" placeholder={cert ? 'The exam guide, a course' : 'A course, a book, a page'} value={link} onChangeText={setLink} maxLength={500} inputMode="url" autoCapitalize="none" onSubmitEditing={addLink} box={styles.flex} /><Button quiet icon="plus" label="Add the link" disabled={busy || !link.trim()} onPress={addLink} /></View>}
        </View>
        <Field tall label="Notes" value={notes} onChangeText={setNotes} maxLength={4000} placeholder="Anything you want to remember" onBlur={() => { if (notes.trim() !== item.notes) save({ notes: notes.trim() }); }} />
        <View style={[styles.foot, { borderColor: theme.line }]}><RemoveAsk what={item.name} note="Your skills and entries stay." onRemove={async () => { const said = await list.remove(item.id); if (!said) onClose(); return said; }} /></View>
      </ScrollView>
    </Sheet>
  );
}
const styles = StyleSheet.create({
  body: { padding: Spacing.three, gap: Spacing.four },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4 },
  flex: { flex: 1, minWidth: 0 },
  count: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.two + 2, borderRadius: Radius.card, padding: Spacing.three },
  part: { gap: Spacing.two + 2 },
  add: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  fields: { alignItems: 'flex-start' }, half: { flexGrow: 1, flexBasis: 180 },
  link: { flexWrap: 'nowrap' },
  foot: { borderTopWidth: 1, paddingTop: Spacing.three },
});
