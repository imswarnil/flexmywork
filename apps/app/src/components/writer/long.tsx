// The two longer things we write from the log: "Sum up my work" for a review, and a letter for one job. Both are shown to
// be copied. Nothing of them is kept.
import { useState, type ReactNode } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Button, Card, Label, Pill, Row, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { saidYes, useWriter, type Task } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { FirstTime, Spent, useWriting } from './improve';

function Copy({ text, task }: { text: string; task: 'review' | 'letter' }) {
  const [said, setSaid] = useState('Copy');
  const copy = async () => { try { if (Platform.OS === 'web') await navigator.clipboard.writeText(text); else await Share.share({ message: text }); track('writing_taken', { task }); setSaid('Copied'); } catch { setSaid('Could not copy'); } };
  return <Button icon="copy" onPress={copy}>{said}</Button>;
}

/** The press, the first-time words, the wait and what went wrong: the same for both. */
function Asking({ task, word, wait, busy, done, problem, ask, children }: { task: Task; word: string; wait: string; busy: boolean; done: boolean; problem: string | null; ask: () => void; children?: ReactNode }) {
  const { costs } = useWriter(), [first, setFirst] = useState(false);
  if (first) return <FirstTime onYes={() => { setFirst(false); ask(); }}><Button quiet onPress={() => setFirst(false)}>Not now</Button></FirstTime>;
  return (
    <>
      <Row>{children}<Button quiet icon={done ? 'refresh-cw' : 'feather'} disabled={busy} onPress={() => (saidYes() ? ask() : setFirst(true))}>{busy ? 'One moment' : done ? 'Write it again' : word}</Button></Row>
      <T size="xs" tone="soft">{busy ? wait : done ? 'Read it before you use it. It is not saved here.' : `Uses up to ${costs[task] ?? 16} credits.`}</T>
      {problem && <Warn>{problem}</Warn>}
      <SeePro when={problem} />
    </>
  );
}

const TIMES = [{ id: 'month', label: 'Month' }, { id: 'quarter', label: '3 months' }, { id: 'half', label: '6 months' }, { id: 'year', label: 'Year' }] as const;
export function SumUp() {
  const { on } = useWriter(), { out, busy, problem, run, clear } = useWriting('review');
  const [period, setPeriod] = useState<(typeof TIMES)[number]['id']>('quarter');
  if (!on) return null;
  const text = out?.lines.map((l) => `- ${l.text}`).join('\n') ?? '';
  return (
    <Card>
      <Label>Sum up my work</Label>
      <T size="sm" tone="soft">For an appraisal, or a talk with your manager. Every line comes from your own entries.</T>
      <Row gap={6}>{TIMES.map((t) => <Pill key={t.id} selected={period === t.id} onPress={() => { if (!busy && t.id !== period) { setPeriod(t.id); clear(); } }}>{t.label}</Pill>)}</Row>
      {out && !busy && <View style={styles.lines}>{out.lines.map((l) => <T key={l.text} size="sm" selectable>{l.text}</T>)}</View>}
      {out && !busy && <T size="xs" tone="soft">From {out.read === out.of ? `${out.read}` : `${out.read} of ${out.of}`} entries. Personal ones are left out.</T>}
      <Asking task="review" word="Sum it up" wait="Reading your entries. This takes about 15 seconds." busy={busy} done={!!out} problem={problem} ask={() => run({ period })}>{out && !busy && <Copy text={text} task="review" />}</Asking>
      {out && !busy && <Spent used={out.credits} />}
    </Card>
  );
}

export function Letter({ job }: { job: { title: string; company: string; text: string } }) {
  const theme = useTheme(), { on } = useWriter(), { out, busy, problem, run } = useWriting('letter');
  if (!on) return null;
  return (
    <View style={styles.lines}>
      <Label>A letter for this job</Label>
      <T size="sm" tone="soft">Short, and only about work your log shows.</T>
      {out && !busy && <View style={[styles.letter, { backgroundColor: theme.backgroundSelected }]}><T selectable>{out.text}</T></View>}
      <Asking task="letter" word="Write a letter" wait="Reading the job and your log. This takes about 15 seconds." busy={busy} done={!!out} problem={problem} ask={() => run({ job })}>{out && !busy && <Copy text={out.text} task="letter" />}</Asking>
      {out && !busy && <Spent used={out.credits} />}
    </View>
  );
}

const styles = StyleSheet.create({ lines: { gap: Spacing.two + 2 }, letter: { borderRadius: Radius.card, padding: Spacing.three } });
