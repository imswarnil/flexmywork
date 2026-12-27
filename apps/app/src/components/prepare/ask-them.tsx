// What the person wants to ask at the end: their own list, and a few plain ones that suit any job.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Field, Row, T, Warn } from '@/components/ui';
import { IconButton } from '@/components/popover';
import { Spacing } from '@/constants/theme';
import { linesOf } from '@/data/prepare-next';

import type { SaveNote } from './note';

const IDEAS = ['What would you want me to have done after three months?', 'Who would I work with most?', 'What is hard about this job right now?', 'How do you decide what to work on next?', 'What happens after today?'];

export function AskThem({ text, onSave }: { text: string; onSave: SaveNote }) {
  const mine = linesOf(text), [draft, setDraft] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const keep = async (next: string[]) => { setBusy(true); setProblem(null); const said = await onSave('ask', next.join('\n')); setProblem(said); setBusy(false); return !said; };
  const add = async (q: string) => { const line = q.replace(/\s+/g, ' ').trim(); if (line && !busy && await keep([...mine, line])) setDraft(''); };
  const ideas = IDEAS.filter((i) => !mine.includes(i));
  return (
    <Card>
      <T tone="soft">Two or three are enough. Ask what you really want to know.</T>
      {mine.map((q, i) => <View key={`${i} ${q}`} style={styles.line}><T style={styles.flex}>{q}</T><IconButton icon="x" label={`Remove: ${q}`} tone="soft" onPress={() => { if (!busy) keep(mine.filter((_, k) => k !== i)); }} /></View>)}
      <Field label="Your question" value={draft} onChangeText={setDraft} maxLength={300} onSubmitEditing={() => add(draft)} placeholder="What do you want to know?" />
      {problem && <Warn>{problem}</Warn>}
      <Row><Button icon="plus" disabled={busy || !draft.trim()} onPress={() => add(draft)}>Add it</Button></Row>
      {ideas.length > 0 && <View style={styles.ideas}><T size="sm" bold>Good for any job</T>{ideas.map((q) => <Pressable key={q} onPress={() => add(q)} accessibilityRole="button" accessibilityLabel={`Add: ${q}`} style={({ pressed }) => [styles.line, styles.idea, pressed && styles.pressed]}><Icon name="plus" size={15} tone="soft" /><T size="sm" style={styles.flex}>{q}</T></Pressable>)}</View>}
    </Card>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1, minWidth: 0 }, line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two }, ideas: { gap: Spacing.one }, idea: { paddingVertical: 6 }, pressed: { opacity: 0.6 } });
