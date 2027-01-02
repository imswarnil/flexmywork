// Ask for it: what to say, from the person's own log. The words are theirs, with the day; only the order of the talk is ours.
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { Button, Card, Notice, Panel, Row, Split, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { PayStore } from '@/data/pay';
import { useLoad } from '@/data/use-load';

const TALK = [
  ['Start with what you did', 'Pick two or three points. Say what changed for the team or the customer.'],
  ['Say your number once', 'Name what you ask for, then stop talking.'],
  ['Show where it comes from', 'A published figure with its year and source, a range from a posting, or another offer.'],
  ['Ask what happens next', 'Agree on a day for the answer. If it is no, ask what would make it a yes.'],
] as const;

export function AskForIt({ store }: { store: PayStore }) {
  const router = useRouter(), { data, loading, error, reload } = useLoad(() => store.points());
  if (loading && !data) return <Notice loading shape="cards">Reading your log.</Notice>;
  if (!data) return <Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} />;
  return (
    <Split side={<Panel icon="message-square" title="How the talk can go"><View style={styles.steps}>{TALK.map(([title, words]) => <View key={title}><T size="sm" bold>{title}</T><T size="sm" tone="soft">{words}</T></View>)}</View></Panel>}>
      <Row style={styles.top}><View style={styles.words}><T bold accessibilityRole="header">Points from your own log</T><T size="sm" tone="soft">{data.since ? `Since your last change of pay, ${dateLabel(data.since)}. ` : ''}We looked for numbers and results in {data.entries} {data.entries === 1 ? 'entry' : 'entries'}. Personal entries are left out.</T></View></Row>
      {data.points.length === 0
        ? <Notice flexa="idle" title="No points yet" action={<Button icon="edit-3" onPress={() => router.navigate('/log')}>Open your log</Button>}>Entries that say what changed, with a number, show up here.</Notice>
        : data.points.map((p) => (
          <Card key={`${p.kind}${p.id}`} style={styles.point}>
            <T>{`"${p.text}"`}</T>
            <T size="sm" tone="soft">{[p.date && dateLabel(p.date), p.why].filter(Boolean).join('. ')}</T>
          </Card>
        ))}
    </Split>
  );
}
const styles = StyleSheet.create({ steps: { gap: Spacing.three }, top: { alignItems: 'flex-start' }, words: { flex: 1, minWidth: 0, gap: 2 }, point: { gap: 6 } });
