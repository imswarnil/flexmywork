// The questions likely to come, as a short list. One is open: an entry of the person's own to answer with, and room for the answer.
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Pill, Row, T, Tick, Warn } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import type { Prepare } from '@/data/more';
import type { Likely } from '@/data/prepare-next';
import { KIND } from '@/data/sample';
import { whenOf } from '@/data/span';
import { useUpskill } from '@/data/upskill';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';

import { Note, type SaveNote } from './note';

function Open({ q, job, onSave, onReady }: { q: Likely; job: Prepare['job']; onSave: SaveNote; onReady: (id: string, on: boolean) => void }) {
  const theme = useTheme(), upskill = useUpskill();
  const [at, setAt] = useState(0), [learning, setLearning] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const entry = q.evidence[at]?.entry;
  const learn = async () => { setProblem(null); try { await upskill.save({ name: q.skill, reasons: [{ kind: 'job', id: job.id, label: [job.title, job.company].filter(Boolean).join(', ') }] }); setLearning(true); } catch (e) { setProblem(lineOf(e)); } };
  return (
    <View style={styles.inside}>
      {(q.why !== '' || q.tip !== '') && <View style={styles.proof}>{q.why !== '' && <T size="sm" tone="soft">They want to find out: {q.why}</T>}{q.tip !== '' && <T size="sm">{q.tip}</T>}</View>}
      {entry && (
        <View style={styles.proof}>
          <Row style={styles.between}><T size="sm" bold>Answer with this, from your log</T>{q.evidence.length > 1 && <Pill icon="refresh-cw" onPress={() => setAt((at + 1) % q.evidence.length)}>{`Another (${at + 1} of ${q.evidence.length})`}</Pill>}</Row>
          <View style={[styles.entry, { borderColor: KIND[entry.kind].color }]}>
            <T size="sm">{entry.text}</T>
            <Row gap={6}><T size="xs" tone="soft">{whenOf(entry)}{entry.project ? ` · ${entry.project}` : ''}</T>{entry.sensitive && <Pill icon="lock">Personal</Pill>}</Row>
          </View>
        </View>
      )}
      {q.gap && (
        <View style={[styles.gap, { backgroundColor: theme.warnBg }]}>
          <T size="sm" style={[styles.flex, { color: theme.warnText }]}>Nothing in your log shows this. If you did it, write the entry. If not, decide what you will say.</T>
          <Link href="/log" asChild><Button quiet icon="edit-3">Write an entry</Button></Link>
          {q.skill !== '' && (learning ? <Pill icon="check">On Upskill</Pill> : <Button quiet icon="trending-up" label={`Learn ${q.skill}`} onPress={learn}>Learn it</Button>)}
        </View>
      )}
      {problem && <Warn>{problem}</Warn>}
      <Note label="Your answer" start={q.note} placeholder={q.from === 'common' ? 'Three or four lines, the way you would say them' : 'What was going on, what you did, what came of it'} onSave={(text) => onSave(q.id, text)} />
      <Tick on={q.ready} onChange={(on) => onReady(q.id, on)} label={`I can answer this aloud: ${q.question}`}><T size="sm">I can answer this aloud</T></Tick>
    </View>
  );
}

export function Questions({ list, job, open, onOpen, onSave, onReady }: { list: Likely[]; job: Prepare['job']; /** The id of the open one, or ''. */ open: string; onOpen: (id: string) => void; onSave: SaveNote; onReady: (id: string, on: boolean) => void }) {
  const theme = useTheme();
  return (
    <Card pad={false}>
      {list.map((q, i) => (
        <View key={q.id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderColor: theme.line }]}>
          <Pressable onPress={() => onOpen(open === q.id ? '' : q.id)} accessibilityRole="button" accessibilityState={{ expanded: open === q.id }} accessibilityLabel={q.question}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.head, hovered && { backgroundColor: theme.hover }]}>
            <Icon name={q.ready ? 'check-circle' : 'circle'} size={17} color={q.ready ? theme.okText : theme.faint} />
            <T bold={open === q.id} numberOfLines={open === q.id ? undefined : 2} style={styles.flex}>{q.question}</T>
            {q.gap ? <Pill dot={Brand.sun}>Gap</Pill> : q.note && !q.ready ? <Pill>Written</Pill> : null}
            <Icon name={open === q.id ? 'chevron-up' : 'chevron-down'} size={16} tone="soft" />
          </Pressable>
          {open === q.id && <Open q={q} job={job} onSave={onSave} onReady={onReady} />}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 150 },
  between: { justifyContent: 'space-between' },
  row: { overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4, paddingVertical: 13, paddingHorizontal: Spacing.three + 2 },
  inside: { gap: Spacing.three, paddingHorizontal: Spacing.three + 2, paddingBottom: Spacing.three + 2 },
  proof: { gap: Spacing.two },
  entry: { borderLeftWidth: 3, paddingLeft: Spacing.two + 4, gap: 4 },
  gap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two + 2, borderRadius: Radius.control, padding: Spacing.two + 4 },
});
