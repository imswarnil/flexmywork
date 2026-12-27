// What was practised, a line a time, with the hours if they want to count them.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField, dateLabel } from '@/components/date-field';
import { IconButton } from '@/components/popover';
import { Button, Field, Label, More, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Practice, UpskillItem } from '@/data/upskill';
import { dayOf, practised } from '@/data/upskill-plan';

const FEW = 5;
export function PracticeLog({ item, onChange, busy }: { item: UpskillItem; onChange: (p: Practice[]) => Promise<boolean>; busy: boolean }) {
  const [text, setText] = useState(''), [date, setDate] = useState(() => dayOf(new Date())), [hours, setHours] = useState(''), [all, setAll] = useState(false), [problem, setProblem] = useState('');
  const lines = [...item.practice].sort((a, b) => b.date.localeCompare(a.date)), total = practised(item);
  const add = async () => {
    const h = hours.trim() ? Number(hours.replace(',', '.')) : undefined;
    if (h !== undefined && !(h > 0 && h <= 24)) { setProblem('Hours: a number up to 24, like 1.5.'); return; }
    setProblem('');
    if (await onChange([{ date, text: text.trim(), ...(h === undefined ? {} : { hours: h }) }, ...lines])) { setText(''); setHours(''); }
  };
  return (
    <View style={styles.list}>
      <Row style={styles.head}><Label>Practice log</Label>{total > 0 && <T size="xs" tone="soft">{total} hours so far</T>}</Row>
      <Field label="What did you practise?" value={text} onChangeText={setText} maxLength={200} placeholder="Like: a practice exam, and what was hard" />
      <Row style={styles.form}><DateField label="Day" value={date} onChange={(d) => setDate(d || dayOf(new Date()))} max={dayOf(new Date())} box={styles.day} /><Field label="Hours" value={hours} onChangeText={setHours} maxLength={5} inputMode="decimal" placeholder="1.5" box={styles.hours} /><Button quiet icon="plus" disabled={busy || !text.trim()} onPress={add}>Add</Button></Row>
      {problem !== '' && <T size="sm">{problem}</T>}
      {(all ? lines : lines.slice(0, FEW)).map((p, i) => (
        <View key={`${p.date}${p.text}${i}`} style={styles.line}><View style={styles.flex}><T size="sm">{p.text}</T><T size="xs" tone="soft">{[dateLabel(p.date), p.hours ? `${p.hours} ${p.hours === 1 ? 'hour' : 'hours'}` : ''].filter(Boolean).join(' · ')}</T></View><IconButton icon="x" label={`Remove ${p.text}`} onPress={() => { if (!busy) onChange(lines.filter((x) => x !== p)); }} /></View>
      ))}
      {lines.length > FEW && <More onPress={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${lines.length}`}</More>}
    </View>
  );
}
const styles = StyleSheet.create({
  list: { gap: Spacing.two + 2 }, flex: { flex: 1, minWidth: 0 },
  head: { justifyContent: 'space-between' }, form: { alignItems: 'flex-end' },
  day: { flexGrow: 1, flexBasis: 140 }, hours: { width: 84 },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
