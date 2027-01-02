// "Your application details": what every form asks again, written once.
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { FormBar, formStyles } from '@/components/forms';
import { IconButton } from '@/components/popover';
import { Button, Card, Field, Label, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { FIELD, useApplying, type Answer, type Apply, type FieldKey } from '@/data/apply';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

const GROUPS: { title: string; keys: FieldKey[] }[] = [
  { title: 'How to reach you', keys: ['firstName', 'lastName', 'email', 'phone', 'city', 'country'] },
  { title: 'Links', keys: ['linkedin', 'github', 'website'] },
  { title: 'What they ask next', keys: ['notice', 'payNow', 'payWanted', 'permission', 'relocate'] },
];

export function ApplyDetails({ start, fresh, saveLabel = 'Save', onSaved, onCancel }: { start: Apply; /** Nothing was saved yet: what is here is a suggestion. */ fresh: boolean; saveLabel?: string; onSaved: (a: Apply) => void; onCancel?: () => void }) {
  const api = useApplying(), theme = useTheme();
  const [a, setA] = useState(start);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const answer = (i: number, change: Partial<Answer>) => setA({ ...a, answers: a.answers.map((x, n) => (n === i ? { ...x, ...change } : x)) });
  const save = async () => {
    setSaving(true); setProblem(null);
    try { const kept = await api.save({ ...a, answers: a.answers.filter((x) => x.q.trim() || x.a.trim()) }); track('apply_details_saved', { is_new: fresh, answers: kept.answers.length }); onSaved(kept); }
    catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  return (
    <>
      <T tone="soft">{fresh ? 'We took what your profile says. Read it, change it, and leave empty what you do not want on a form.' : 'Leave empty what you do not want on a form.'} Only you see this. It is never on your page or your resume.</T>
      {GROUPS.map((g) => (
        <View key={g.title} style={formStyles.grid}>
          <View style={{ flexBasis: '100%' }}><Label>{g.title}</Label></View>
          {g.keys.map((k) => <Field key={k} label={FIELD[k].label} placeholder={FIELD[k].hint} value={a[k]} onChangeText={(v) => setA({ ...a, [k]: v })} maxLength={FIELD[k].max} box={formStyles.half}
            {...(k === 'email' ? { inputMode: 'email', autoCapitalize: 'none' } as const : k === 'phone' ? { inputMode: 'tel' } as const : ['linkedin', 'github', 'website'].includes(k) ? { inputMode: 'url', autoCapitalize: 'none' } as const : {})} />)}
        </View>
      ))}
      <Label>Answers you give again and again</Label>
      <T size="sm" tone="soft">Used only when a form asks the same question. We do not keep answers about gender, race, religion, health, a criminal record, or id and bank numbers.</T>
      {a.answers.map((x, i) => (
        <Card key={i}>
          <Row style={{ alignItems: 'flex-end', flexWrap: 'nowrap' }}><Field label="The question" value={x.q} onChangeText={(q) => answer(i, { q })} maxLength={300} placeholder="Why do you want to work here?" box={{ flex: 1 }} /><IconButton icon="trash-2" label="Remove this answer" onPress={() => setA({ ...a, answers: a.answers.filter((_, n) => n !== i) })} /></Row>
          <Field label="Your answer" tall value={x.a} onChangeText={(v) => answer(i, { a: v })} maxLength={2000} />
        </Card>
      ))}
      {a.answers.length < 30 && <Row><Button quiet icon="plus" onPress={() => setA({ ...a, answers: [...a.answers, { q: '', a: '' }] })}>Add an answer</Button></Row>}
      <View style={[styles.stay, { backgroundColor: theme.background, borderColor: theme.line }]}><FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel={saveLabel} /></View>
    </>
  );
}

const styles = StyleSheet.create({
  // stays in sight at the foot of the window while the form is scrolled
  stay: { borderTopWidth: 1, paddingVertical: Spacing.two + 4, marginBottom: -Spacing.three, ...(Platform.OS === 'web' ? ({ position: 'sticky', bottom: 0 } as object) : {}) },
});
