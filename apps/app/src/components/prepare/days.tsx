// The days up to the interview: what is left, a little each day. A day that was missed is spread again by itself.
import { StyleSheet, View } from 'react-native';

import { Card, Row, T, Tick } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Prepare } from '@/data/more';
import { useTheme } from '@/hooks/use-theme';

const DAY = 86400000;
const name = (date: string, last: boolean) => {
  const n = Math.round((Date.parse(date) - Date.parse(new Date().toISOString().slice(0, 10))) / DAY);
  const day = new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  return `${n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : day}${last ? ', the interview' : ''}`;
};

export function Days({ prep: p, onReady, onCheck }: { prep: Prepare; onReady: (themeId: string, on: boolean) => void; onCheck: (id: string, on: boolean) => void }) {
  const theme = useTheme();
  return (
    <Card>
      <T size="lg" bold accessibilityRole="header">Day by day</T>
      <T size="sm" tone="soft">Questions your log does not answer come first, while there is time.</T>
      {p.days.map((d, i) => (
        <View key={d.date} style={[styles.day, { borderColor: i ? theme.line : theme.accent }]}>
          <T bold>{name(d.date, i === p.days.length - 1)}</T>
          {d.items.map((id) => {
            const t = p.themes.find((x) => x.id === id), c = p.checklist.find((x) => x.id === id);
            if (t) return <Tick key={id} on={t.ready} onChange={(on) => onReady(id, on)} label={t.question}><T size="sm" style={styles.words}>{p.gaps.includes(id) ? 'Find an answer: ' : 'Practise aloud: '}{t.kind === 'skill' ? t.title : t.question}</T></Tick>;
            return c ? <Tick key={id} on={c.done} onChange={(on) => onCheck(id, on)} label={c.text}><T size="sm" style={styles.words}>{c.text}</T></Tick> : null;
          })}
          {!d.items.length && <Row><T size="sm" tone="soft">Nothing left. Rest.</T></Row>}
        </View>
      ))}
    </Card>
  );
}
const styles = StyleSheet.create({ day: { borderLeftWidth: 3, paddingLeft: Spacing.three, gap: Spacing.two, paddingVertical: Spacing.one }, words: { flexShrink: 1 } });
