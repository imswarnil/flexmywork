// A list to tick, add to and take from. With `paste`, several lines at once become lines of the list.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/popover';
import { Button, Field, Label, More, Progress, Row, T, Tick } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Tick as Line } from '@/data/upskill';
import { linesOf } from '@/data/upskill-plan';

type Draft = { id?: string; text: string; done?: boolean };
export function Checklist({ title, note, lines, most, onChange, paste, busy }: { title: string; note?: string; lines: Line[]; most: number; onChange: (lines: Draft[]) => Promise<boolean>; paste?: { act: string; label: string; hint: string }; busy: boolean }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [pasted, setPasted] = useState('');
  const as = lines.map(({ id, text: t, done }): Draft => ({ id, text: t, done })), done = lines.filter((l) => l.done).length, full = lines.length >= most;
  const found = linesOf(pasted, lines.map((l) => l.text), most);
  const add = async () => { if (text.trim() && !full && (await onChange([...as, { text: text.trim() }]))) setText(''); };
  const take = async () => { if (await onChange([...as, ...found.map((t) => ({ text: t }))])) { setPasted(''); setOpen(false); } };
  return (
    <View style={styles.list}>
      <Row style={styles.head}><Label>{title}</Label>{lines.length > 0 && <T size="xs" tone="soft" mono>{done} of {lines.length}</T>}</Row>
      {note && <T size="sm" tone="soft">{note}</T>}
      {lines.length > 0 && <Progress value={done / lines.length} />}
      {lines.map((l) => (
        <View key={l.id} style={styles.line}>
          <View style={styles.flex}><Tick on={l.done} disabled={busy} label={l.text} onChange={(on) => { onChange(as.map((x) => (x.id === l.id ? { ...x, done: on } : x))); }}><T size="sm" tone={l.done ? 'soft' : 'text'}>{l.text}</T></Tick></View>
          <IconButton icon="x" label={`Remove ${l.text}`} onPress={() => { if (!busy) onChange(as.filter((x) => x.id !== l.id)); }} />
        </View>
      ))}
      {full ? <T size="xs" tone="soft">The list is full.</T> : <View style={styles.add}><Field accessibilityLabel={`Add to ${title.toLowerCase()}`} placeholder="Add one" value={text} onChangeText={setText} maxLength={200} onSubmitEditing={add} box={styles.flex} /><Button quiet icon="plus" label={`Add to ${title.toLowerCase()}`} disabled={busy || !text.trim()} onPress={add} /></View>}
      {paste && !full && (open
        ? <View style={styles.list}>
          <Field tall label={paste.label} value={pasted} onChangeText={setPasted} hint={paste.hint} maxLength={20000} autoFocus />
          <Row><Button disabled={busy || !found.length} onPress={take}>{found.length ? `Add ${found.length} ${found.length === 1 ? 'line' : 'lines'}` : 'Add lines'}</Button><Button quiet onPress={() => setOpen(false)}>Cancel</Button></Row>
        </View>
        : <More onPress={() => setOpen(true)}>{paste.act}</More>)}
    </View>
  );
}
const styles = StyleSheet.create({
  list: { gap: Spacing.two + 2 }, flex: { flex: 1, minWidth: 0 },
  head: { justifyContent: 'space-between' },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  add: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
