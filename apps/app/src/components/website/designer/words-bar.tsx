// What stands beside the words while they are written on the page: where they belong, Save and Cancel. And the same words as
// plain boxes, for what is not on the page yet and for whoever would rather not write on it.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Field as Box, Row, T, Warn } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { SiteDesk } from '../use-site';
import { FIELD_NAME, long, MOST, problemOf, type Field, type Words } from './words';

const where = (field: Field, desk: SiteDesk) => (!desk.live ? 'This is the made-up person, so nothing is kept.' : field === 'looking' ? 'This belongs to your page. It is saved as a draft.'
  : desk.site.published ? 'This is from your profile. Saving changes it there, and on your public page within a minute.' : 'This is from your profile. Saving changes it there too.');

export function WordsBar({ words, desk, phone }: { words: Words; desk: SiteDesk; phone: boolean }) {
  const theme = useTheme(), { writing, busy } = words;
  if (!writing) return null;
  const wrong = problemOf(writing.field, writing.text) ?? words.problem;
  return (
    <View style={[styles.bar, phone ? [styles.phone, { borderColor: theme.line }] : { boxShadow: theme.float }, { backgroundColor: theme.raised }]}>
      <View style={styles.words}><T size="sm" bold>{FIELD_NAME[writing.field]}</T><T size="xs" tone={wrong ? 'text' : 'soft'} accessibilityLiveRegion="polite" style={wrong ? { color: theme.danger } : undefined}>{wrong ?? where(writing.field, desk)}</T></View>
      <Row style={styles.nowrap}><Button quiet onPress={words.stop}>Cancel</Button><Button disabled={busy || !!problemOf(writing.field, writing.text)} onPress={() => { void words.keep(writing.field, writing.text); }}>{busy ? 'Saving' : 'Save'}</Button></Row>
    </View>
  );
}

export function WordsForm({ fields, words, desk }: { fields: Field[]; words: Words; desk: SiteDesk }) {
  const [typed, setTyped] = useState<Partial<Record<Field, string>>>({});
  const changed = fields.filter((f) => typed[f] !== undefined && typed[f]!.trim() !== words.of(f)), wrong = changed.map((f) => problemOf(f, typed[f]!)).find(Boolean) ?? words.problem;
  const save = async () => { for (const f of changed) if (await words.keep(f, typed[f]!)) setTyped((t) => ({ ...t, [f]: undefined })); else return; };
  return (
    <View style={styles.form}>
      {fields.map((f) => <Box key={f} label={FIELD_NAME[f]} tall={long(f)} maxLength={MOST[f]} value={typed[f] ?? words.of(f)} onChangeText={(text) => setTyped((t) => ({ ...t, [f]: text }))} />)}
      {wrong && <Warn>{wrong}</Warn>}
      <T size="xs" tone="soft">{where(fields[0], desk)}</T>
      <Row><Button disabled={!changed.length || words.busy || changed.some((f) => problemOf(f, typed[f]!))} onPress={() => { void save(); }}>{words.busy ? 'Saving' : 'Save'}</Button></Row>
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, borderRadius: Radius.card, paddingVertical: 10, paddingHorizontal: 14, maxWidth: 640 },
  phone: { borderRadius: 0, borderBottomWidth: 1, maxWidth: '100%' },
  words: { flex: 1, minWidth: 220, gap: 1 },
  nowrap: { flexWrap: 'nowrap' },
  form: { gap: 10 },
});
