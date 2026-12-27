// The top of Prepare: which interview is next, when it is, and the one thing to do now.
import { StyleSheet, View } from 'react-native';

import { DateField, dateLabel } from '@/components/date-field';
import { Face } from '@/components/interview/face';
import { Button, Card, Pill, Progress, Row, T, useWide } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import type { Prepare } from '@/data/more';
import { daysTo, inDays, type Next } from '@/data/prepare-next';
import { useTheme } from '@/hooks/use-theme';

const weekday = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long' });

export function Hero({ prep: p, today, status, next, ready, practised, onDate, onGo, onPractice }: {
  prep: Prepare; today: string; status: string; next: Next; ready: { done: number; of: number }; practised: number; onDate: (date: string) => void; onGo: () => void; onPractice: () => void;
}) {
  const theme = useTheme(), wide = useWide(700), n = p.date ? daysTo(p.date, today) : null;
  return (
    <Card style={styles.card}>
      <View style={styles.job}>
        <Face mood="idle" size={wide ? 92 : 58} />
        <View style={styles.words}>
          <T size={wide ? 'xl' : 'lg'} bold>{p.job.title}</T>
          <Row>{!!p.job.company && <T tone="soft" style={styles.shrink}>{p.job.company}</T>}<Pill>{status}</Pill></Row>
          <T bold>{n === null ? 'No day yet' : `${n < 0 ? 'It was' : 'Interview'} ${inDays(n)}, ${weekday(p.date)} ${dateLabel(p.date)}`}</T>
          <Row><DateField value={p.date} onChange={onDate} trigger={<Pill icon="calendar">{p.date ? 'Change the day' : 'Set the day'}</Pill>} />{p.date !== '' && <Pill icon="x" onPress={() => onDate('')}>No day</Pill>}</Row>
        </View>
      </View>
      <View style={[styles.next, { backgroundColor: theme.sunken }]}>
        <T size="sm" tone="soft">Do this now</T>
        <T size="lg" bold>{next.what}</T>
        <T size="sm" tone="soft" numberOfLines={3}>{next.why}</T>
        <Row style={styles.buttons}>
          <Button icon={next.go === 'practice' ? 'mic' : 'arrow-right'} onPress={onGo}>{next.act}</Button>
          {next.go !== 'practice' && <Button quiet icon="mic" onPress={onPractice}>Practice interview</Button>}
        </Row>
      </View>
      <View style={styles.count}>
        <Row style={styles.between}><T size="sm"><T size="sm" bold>{ready.done} of {ready.of}</T> answers ready</T><T size="sm" tone="soft">{practised === 0 ? 'No practice yet' : `${practised} practice ${practised === 1 ? 'interview' : 'interviews'} kept`}</T></Row>
        <Progress value={ready.of ? ready.done / ready.of : 0} color={Brand.teal} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  job: { flexGrow: 1, flexBasis: 300, flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minWidth: 0 },
  words: { flex: 1, minWidth: 180, gap: 6 },
  shrink: { flexShrink: 1 },
  next: { flexGrow: 1, flexBasis: 300, minWidth: 0, borderRadius: Radius.card, padding: Spacing.three, gap: 6 },
  buttons: { marginTop: 6 },
  count: { flexBasis: '100%', gap: 6 },
  between: { justifyContent: 'space-between' },
});
