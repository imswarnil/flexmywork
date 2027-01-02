// Everything about one skill: how well, its group, the person's note, and what their log and projects show.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { RemoveAsk } from '@/components/forms';
import { Select } from '@/components/picker';
import { Cols, Sheet } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Field, Label, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { GROUPS, GROUP_NAME, savedAs, wayOf, type SkillGroup } from '@/data/skill-groups';
import { useTheme } from '@/hooks/use-theme';

import { QuoteLine } from './lines';
import { entriesText, groupOf, lastOf, type Skill, type SkillData, type SkillPatch } from './model';
import { WayPick } from './way';

const MAX_NOTE = 600;
export function SkillDetail({ skill, data, onClose }: { skill: Skill; data: SkillData; onClose: () => void }) {
  const theme = useTheme(), router = useRouter();
  const [note, setNote] = useState(skill.note ?? ''), [problem, setProblem] = useState<string | null>(null), [saving, setSaving] = useState(false);
  const seen = data.seen(skill), last = lastOf(skill, seen), kept = skill.note ?? '';
  const save = async (patch: Omit<SkillPatch, 'name'>) => { const said = await data.save({ name: skill.name, ...patch }); setProblem(said); return said; };
  const saveNote = async (text: string) => { setSaving(true); await save({ note: text.trim() }); setSaving(false); };
  const keep = (text: string) => { const next = note.trim() ? `${note.trim()}\n${text}` : text; if (next.length > MAX_NOTE) { setProblem('The note is full. Make it shorter first.'); return; } setNote(next); saveNote(next); };
  const go = (href: Parameters<typeof router.navigate>[0]) => { onClose(); router.navigate(href); };
  return (
    <Sheet open onClose={onClose} title={skill.name} width={920}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <SkillIcon name={skill.name} icon={skill.icon} size={46} />
          <T size="sm" tone="soft" style={styles.flex}>{seen.count > 0 ? `${entriesText(seen.count)} in your log${last ? `, last on ${dateLabel(last)}` : ''}.` : data.reading ? 'Reading your log.' : `Not in your log yet.${last ? ` You said you last used it in ${dateLabel(last)}.` : ''}`}</T>
        </View>
        {problem && <Warn>{problem}</Warn>}
        <Cols sideWidth={430} side={<>
        <View style={styles.part}>
          <Label>What your log shows</Label>
          {seen.lines.length === 0 && <T size="sm" tone="soft">{data.unread ?? (data.reading ? 'Reading your log.' : `No entry or project names it yet. Name ${skill.name} in an entry and it is counted here.`)}</T>}
          {seen.lines.map((l) => <QuoteLine key={`${l.from}${l.id}`} line={l}>{note.includes(l.text) ? <T size="xs" tone="soft">In your note</T> : <Pill icon="plus" label={`Keep this line as your note: ${l.text}`} onPress={() => keep(l.text)}>Keep as note</Pill>}</QuoteLine>)}
          {seen.projects.length > 0 && <Row gap={6}><T size="xs" tone="soft">Projects</T>{seen.projects.map((p) => <Pill key={p.id} icon="layers" onPress={() => go({ pathname: '/projects', params: { project: p.id } })}>{p.name}</Pill>)}</Row>}
        </View>
        </>}>
        <WayPick group={groupOf(skill)} way={wayOf(skill)} onChange={(way) => save(savedAs(way, skill))} />
        {skill.wantToLearn && <Row><Button quiet icon="trending-up" onPress={() => go('/learn')}>Plan it in Upskill</Button></Row>}
        <Select label="Group" value={groupOf(skill)} options={GROUPS.map((g) => ({ id: g, label: GROUP_NAME[g] }))} onChange={(g) => save({ group: g as SkillGroup })} />
        <View style={styles.part}>
          <Field tall label="Where and how you used it" value={note} onChangeText={setNote} maxLength={MAX_NOTE} placeholder="One or two lines in your own words" hint="Only you see this." />
          {note.trim() !== kept && <Row><Button onPress={() => saveNote(note)} disabled={saving}>{saving ? 'Saving.' : 'Save note'}</Button><Button quiet onPress={() => setNote(kept)} disabled={saving}>Undo</Button></Row>}
        </View>
        <View style={styles.part}><RemoveAsk what={skill.name} note="Your entries stay as they are." onRemove={async () => { const said = await data.remove(skill.id); if (!said) onClose(); return said; }} /></View>
        </Cols>
      </ScrollView>
    </Sheet>
  );
}
const styles = StyleSheet.create({
  body: { padding: Spacing.three, gap: Spacing.three + 4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4 },
  flex: { flex: 1, minWidth: 0 },
  part: { gap: Spacing.two + 4 },
  foot: { borderTopWidth: 1, paddingTop: Spacing.three },
});
