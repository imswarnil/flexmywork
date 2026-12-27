// The days up to the interview: what is left, a little each day. A day that was missed is spread again by itself.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Notice, Row, T, Tick } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Prepare } from '@/data/more';
import { useTheme } from '@/hooks/use-theme';

const DAY = 86400000;
const name = (date: string, last: boolean) => {
  const n = Math.round((Date.parse(date) - Date.parse(new Date().toISOString().slice(0, 10))) / DAY);
  const day = new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  return `${n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : day}${last ? ', the interview' : ''}`;
};

const FIRST = 4;

export function Days({ prep: p, onReady, onCheck }: { prep: Prepare; onReady: (themeId: string, on: boolean) => void; onCheck: (id: string, on: boolean) => void }) {
  const theme = useTheme(), [all, setAll] = useState(false);
  if (!p.days.length) return <Notice icon="calendar" title={p.date ? 'The day has been.' : 'When is the interview?'}>{p.date ? 'Set a new day at the top when there is a next round.' : 'Set the day at the top, and what is left is spread over the days before it.'}</Notice>;
  const later = p.days.length - FIRST - 1, shown = all || later < 1 ? p.days : [...p.days.slice(0, FIRST), p.days[p.days.length - 1]];
  return (
    <Card>
      <T size="sm" tone="soft">Questions your log does not answer come first, while there is time.</T>
      {shown.map((d, i) => (
        <View key={d.date} style={[styles.day, { borderColor: i ? theme.line : theme.accent }]}>
          <T bold>{name(d.date, i === shown.length - 1)}</T>
          {d.items.map((id) => {
            const t = p.themes.find((x) => x.id === id), c = p.checklist.find((x) => x.id === id);
            if (t) return <Tick key={id} on={t.ready} onChange={(on) => onReady(id, on)} label={t.question}><T size="sm" style={styles.words}>{p.gaps.includes(id) ? 'Find an answer: ' : 'Practise aloud: '}{t.kind === 'skill' ? t.title : t.question}</T></Tick>;
            return c ? <Tick key={id} on={c.done} onChange={(on) => onCheck(id, on)} label={c.text}><T size="sm" style={styles.words}>{c.text}</T></Tick> : null;
          })}
          {!d.items.length && <Row><T size="sm" tone="soft">Nothing left. Rest.</T></Row>}
        </View>
      ))}
      {!all && later > 0 && <Row><Button quiet icon="chevron-down" onPress={() => setAll(true)}>{`Show ${later} more ${later === 1 ? 'day' : 'days'}`}</Button></Row>}
    </Card>
  );
}
const styles = StyleSheet.create({ day: { borderLeftWidth: 3, paddingLeft: Spacing.three, gap: Spacing.two, paddingVertical: Spacing.one }, words: { flexShrink: 1 } });
