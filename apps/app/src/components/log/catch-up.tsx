// "Catch up": write or paste several days at once. Each line becomes an entry with a day, shown here to change, untick or
// keep. Nothing is saved before the press, and what could not be saved stays on the screen.
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { DateField, dateLabel } from '@/components/date-field';
import { Button, Field, Pill, Row, T, Tick, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { MOST, kindOf, split, tagsOf } from '@/data/catch-up';
import { KIND, type Kind } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

type Item = { key: number; date: string; text: string; kind: Kind; on: boolean; known: boolean };
const KINDS: Kind[] = ['worked', 'learned', 'challenge'];
const flat = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function CatchUp({ onSaved, onClose }: { onSaved: (n: number) => void; onClose: () => void }) {
  const theme = useTheme(), { entries, add, error } = useStore();
  const [text, setText] = useState(''), [items, setItems] = useState<Item[] | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const found = split(text, new Date());
  const read = () => {
    const have = new Set(entries.map((e) => flat(e.text)));
    setItems(found.map((l, key) => ({ ...l, key, kind: kindOf(l.text), known: have.has(flat(l.text)), on: !have.has(flat(l.text)) })));
  };
  const set = (key: number, change: Partial<Item>) => setItems((all) => all && all.map((i) => (i.key === key ? { ...i, ...change } : i)));
  const chosen = items?.filter((i) => i.on && i.text.trim().length >= 3) ?? [];
  const save = async () => {
    setBusy(true); setProblem('');
    let saved = 0;
    // one after another, the oldest first, so that they stand in the right order
    for (const i of [...chosen].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
      if (!(await add(tagsOf(i.text).text, i.kind, tagsOf(i.text).tags, undefined, false, { date: i.date }))) break;
      saved++; setItems((all) => all && all.filter((x) => x.key !== i.key));
    }
    setBusy(false); track('caught_up', { entries: saved });
    if (saved === chosen.length) onSaved(saved); else setProblem(`${saved} of ${chosen.length} saved. The rest is still here.`);
  };
  if (!items) return (
    <View style={styles.panel}>
      <T size="sm" tone="soft">One line for each thing. Put the day on a line of its own, or leave it out for today.</T>
      <Field label="What you did" tall value={text} onChangeText={setText} maxLength={20000} autoFocus placeholder={'Monday\nFixed the export that failed on large files\nHelped Sam plan the move\n\nFriday\nShipped the new sign-up page'} hint="Notes, a stand-up message or a to-do list can be pasted as they are. Leave out passwords and customers' details." />
      <Row><Button iconAfter="arrow-right" disabled={!found.length} onPress={read}>{found.length ? `Look at ${found.length} ${found.length === 1 ? 'entry' : 'entries'}` : 'Look at them'}</Button><Button quiet onPress={onClose}>Cancel</Button></Row>
      {found.length === MOST && <T size="xs" tone="soft">{MOST} at a time. Do the rest after these.</T>}
    </View>
  );
  return (
    <View style={styles.panel}>
      <T size="sm" tone="soft">Change a day or a word, and untick what you do not want.</T>
      {items.map((i) => (
        <View key={i.key} style={[styles.item, { borderColor: theme.line }, !i.on && styles.off]}>
          <Tick on={i.on} onChange={(on) => set(i.key, { on })} label={`Keep: ${i.text.slice(0, 60)}`}><View /></Tick>
          <View style={styles.words}>
            <TextInput value={i.text} onChangeText={(t) => set(i.key, { text: t })} multiline numberOfLines={Math.max(1, Math.ceil(i.text.length / 62))} accessibilityLabel="Entry" maxLength={2000} style={[styles.input, { color: theme.text }]} />
            <Row gap={6}>
              <DateField value={i.date} onChange={(date) => date && set(i.key, { date })} max={today()} placeholder={dateLabel(i.date)} />
              {KINDS.map((k) => <Pill key={k} dot={KIND[k].color} selected={i.kind === k} onPress={() => set(i.key, { kind: k })}>{KIND[k].label}</Pill>)}
            </Row>
            {i.known && <T size="xs" tone="soft">You already have this one.</T>}
          </View>
        </View>
      ))}
      {(problem !== '' || error) && <Warn>{[problem, error].filter(Boolean).join(' ')}</Warn>}
      <Row><Button icon="check" disabled={busy || !chosen.length} onPress={save}>{busy ? 'Saving.' : `Save ${chosen.length} ${chosen.length === 1 ? 'entry' : 'entries'}`}</Button><Button quiet disabled={busy} onPress={() => setItems(null)}>Back to the text</Button></Row>
    </View>
  );
}
const styles = StyleSheet.create({
  panel: { padding: Spacing.three + 4, gap: Spacing.three },
  item: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start', borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three },
  off: { opacity: 0.55 }, words: { flex: 1, minWidth: 0, gap: Spacing.two },
  input: { fontSize: 16, lineHeight: 23, padding: 0, minHeight: 24 },
});
