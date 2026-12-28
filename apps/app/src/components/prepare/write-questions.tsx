// "Write questions for this job": about eight questions made from the posting and the log (services/app/src/writer-tasks.mjs, `questions`),
// kept with the job. A practice interview asks them too.
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Button, Card, Row, T, Warn } from '@/components/ui';
import { FirstTime } from '@/components/writer/improve';
import { Spacing } from '@/constants/theme';
import { useMore, type Prepare } from '@/data/more';
import { lineOf } from '@/data/use-load';
import { saidYes, spent, useWriter } from '@/data/writer';
import { track } from '@/lib/analytics';

export function WriteQuestions({ jobId, hasText, had, onWritten }: { jobId: string; hasText: boolean; /** Some were written before: these take their place. */ had: boolean; onWritten: (p: Prepare) => void }) {
  const more = useMore(), { on, costs, left } = useWriter(), going = useRef(false);
  const [busy, setBusy] = useState(false), [first, setFirst] = useState(false), [problem, setProblem] = useState<string | null>(null);
  if (!on) return null;
  const ask = async () => {
    if (going.current) return;
    going.current = true; setBusy(true); setProblem(null); setFirst(false); track('writing_asked', { task: 'questions' });
    try { const out = await more.prepareQuestions(jobId); spent(out.left); onWritten(out.prepare); } catch (e) { setProblem(lineOf(e)); }
    going.current = false; setBusy(false);
  };
  return (
    <Card>
      {first ? <FirstTime onYes={ask}><Button quiet onPress={() => setFirst(false)}>Not now</Button></FirstTime> : (
        <Row style={styles.row}>
          <View style={styles.words}>
            <T bold>{had ? 'These questions were written for this job' : 'Questions written for this job'}</T>
            <T size="sm" tone="soft" accessibilityLiveRegion="polite">{busy ? 'Reading the posting and your log. This takes about fifteen seconds.' : !hasText ? 'Add the text of the posting first: the questions come from it.' : had ? 'Write new ones when your log has grown. Your notes on these go with them.' : 'From the posting and what your log shows, with what to answer each one with.'}</T>
          </View>
          <Button quiet={had} icon="feather" disabled={busy || !hasText} onPress={() => (saidYes() ? ask() : setFirst(true))}>{busy ? 'Writing.' : had ? 'Write new ones' : 'Write them'}</Button>
        </Row>
      )}
      {!first && !busy && <T size="xs" tone="soft">Uses up to {costs.questions ?? 16} credits. {left.toLocaleString('en-US')} left this month.</T>}
      {problem && <Warn>{problem}</Warn>}
      <SeePro when={problem} />
    </Card>
  );
}

const styles = StyleSheet.create({ row: { justifyContent: 'space-between', gap: Spacing.three }, words: { flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 2 } });
