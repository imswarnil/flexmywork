// "Remind me": which days, what time, and it goes into the person's own calendar. We send nothing and are told nothing.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Button, Pill, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { DAY_NAMES, googleOf, icsOf, type Remind } from '@/data/remind';
import { track } from '@/lib/analytics';
import { reminded } from '@/lib/first-steps';

const TIMES = ['12:30', '17:00', '17:30', '18:00', '20:00', '21:30'];
export function RemindForm({ onDone }: { onDone?: () => void }) {
  const [r, setR] = useState<Remind>({ days: [1, 2, 3, 4, 5], time: '17:30' });
  const [said, setSaid] = useState('');
  const pick = (d: number) => setR({ ...r, days: r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d] });
  const put = (where: 'file' | 'google') => {
    if (!r.days.length) return setSaid('Pick at least one day.');
    if (where === 'google') Linking.openURL(googleOf(r, new Date())).catch(() => {});
    else {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([icsOf(r, new Date())], { type: 'text/calendar' }));
      a.href = url; a.download = 'flexmywork-reminder.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
    reminded(); track('reminder_made', { calendar: where });
    setSaid(where === 'google' ? 'Press Save in Google Calendar, and it is set.' : 'Open the file that was saved, and your calendar adds it.');
    onDone?.();
  };
  return (
    <View style={styles.form}>
      <Row gap={6} accessibilityLabel="Days">{[1, 2, 3, 4, 5, 6, 0].map((d) => <Pill key={d} selected={r.days.includes(d)} onPress={() => pick(d)}>{DAY_NAMES[d]}</Pill>)}</Row>
      <Row gap={6} accessibilityRole="radiogroup" accessibilityLabel="Time">{TIMES.map((t) => <Pill key={t} icon="clock" selected={r.time === t} onPress={() => setR({ ...r, time: t })}>{t}</Pill>)}</Row>
      <Row><Button icon="calendar" onPress={() => put('google')}>Google Calendar</Button><Button quiet icon="download" onPress={() => put('file')}>Apple, Outlook or another</Button></Row>
      <T size="sm" tone="soft" accessibilityLiveRegion="polite">{said || 'It sits in your own calendar. We do not email you, and we cannot see it.'}</T>
    </View>
  );
}
const styles = StyleSheet.create({ form: { gap: Spacing.three } });
