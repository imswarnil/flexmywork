// After a practice interview: what was in each answer, what to work on, and what the log had that was not said. Counts, never a grade.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Done, Label, Pill, Progress, Row, Split, T, Tick, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import type { Asked, Interview } from '@/data/interview';
import { useMore } from '@/data/more';
import { KIND } from '@/data/sample';
import { whenOf } from '@/data/span';
import { useUpskill } from '@/data/upskill';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

function Has({ on, children }: { on: boolean; children: string }) {
  const theme = useTheme();
  return <Row gap={6}><Icon name={on ? 'check-circle' : 'circle'} size={15} color={on ? theme.okText : theme.faint} /><T size="sm" tone={on ? 'text' : 'soft'}>{children}</T></Row>;
}

function One({ q, n, interview, ready, onReady, onAgain }: { q: Asked; n: number; interview: Interview; ready: boolean; onReady: (on: boolean) => void; onAgain: () => void }) {
  const theme = useTheme(), upskill = useUpskill();
  const [learning, setLearning] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const { answer, look } = q, left = interview.entries.filter((e) => look?.unsaid.includes(e.id));
  const learn = async () => {
    setProblem(null);
    try { await upskill.save({ name: q.skill!, reasons: [{ kind: 'job', id: interview.job.id, label: [interview.job.title, interview.job.company].filter(Boolean).join(', ') }] }); setLearning(true); }
    catch (e) { setProblem(lineOf(e)); }
  };
  return (
    <Card>
      <Row style={styles.between}><T size="sm" tone="soft">Question {n}</T><Pill>{q.from}</Pill></Row>
      <T size="lg" bold>{q.q}</T>
      {!answer ? <T size="sm" tone="soft">You did not get to this one.</T> : <>
        {answer.text ? <T>{answer.text}</T> : <T tone="soft">You passed.</T>}
        {answer.again !== '' && <View style={[styles.further, { borderColor: theme.edge }]}><T size="sm" bold>{answer.again}</T><T tone={answer.more ? 'text' : 'soft'}>{answer.more || 'No answer.'}</T></View>}
      </>}
      {answer && look && look.words > 0 && (
        <Row gap={Spacing.three} accessibilityLabel="What was in it">
          <T size="sm" bold>{look.words} {look.words === 1 ? 'word' : 'words'}</T>
          {look.story && <><Has on={look.own}>What you did</Has><Has on={look.result}>What came of it</Has><Has on={look.number}>A number</Has></>}
        </Row>
      )}
      {look && look.work.length > 0 && (
        <View style={styles.list}><Label>Work on this</Label>{look.work.map((w) => <Row key={w} gap={8} style={styles.line}><Icon name="arrow-right" size={14} tone="soft" style={styles.arrow} /><T size="sm" style={styles.flex}>{w}</T></Row>)}</View>
      )}
      {look && look.words > 0 && look.work.length === 0 && <Done>Everything we count is there. Say it once more aloud, and it is yours.</Done>}
      {left.length > 0 && (
        <View style={styles.list}>
          <Label>In your log, and not mentioned</Label>
          {left.map((e) => (
            <View key={e.id} style={[styles.entry, { borderColor: theme.line, backgroundColor: theme.background }]}>
              <View style={[styles.dot, { backgroundColor: KIND[e.kind].color }]} />
              <View style={styles.flex}><T size="sm">{e.text}</T><Row gap={6}><T size="xs" tone="soft">{whenOf(e)}{e.project ? ` · ${e.project}` : ''}</T>{e.sensitive && <Pill icon="lock">Personal</Pill>}</Row></View>
            </View>
          ))}
        </View>
      )}
      {q.skill && q.backing.length === 0 && <T size="sm" tone="soft">Nothing in your log shows {q.skill} yet.</T>}
      {problem && <Warn>{problem}</Warn>}
      <Row style={styles.between}>
        <Row>
          <Button quiet icon="rotate-ccw" onPress={onAgain}>{answer ? 'Answer again' : 'Answer it'}</Button>
          {q.skill && q.backing.length === 0 && (learning ? <Pill icon="check">On Upskill</Pill> : <Button quiet icon="trending-up" label={`Learn ${q.skill}`} onPress={learn}>Learn it</Button>)}
        </Row>
        {q.themeId && <Tick on={ready} onChange={onReady} label={`I can answer this aloud: ${q.q}`}><T size="sm">I can answer this aloud</T></Tick>}
      </Row>
    </Card>
  );
}

export function Review({ interview, onAgain, onNew, onPrepare }: { interview: Interview; /** Asks these questions, once more or for the first time. */ onAgain: (ids: string[]) => void; onNew: () => void; onPrepare: () => void }) {
  const more = useMore(), jobId = interview.job.id;
  const [ready, setReady] = useState<Record<string, boolean>>({}), [problem, setProblem] = useState<string | null>(null);
  // What was already ticked in Prepare. The review reads well without it, for example once the job is removed.
  useEffect(() => { let gone = false; more.prepare(jobId).then((p) => { if (!gone) setReady(Object.fromEntries(p.themes.map((t) => [t.id, t.ready]))); }, () => {}); return () => { gone = true; }; }, [more, jobId]);
  useEffect(() => { track('practice_reviewed'); }, []);
  const mark = async (themeId: string, on: boolean) => {
    setProblem(null); setReady((r) => ({ ...r, [themeId]: on }));
    try { await more.prepareNote({ jobId, themeId, ready: on }); } catch (e) { setProblem(lineOf(e)); setReady((r) => ({ ...r, [themeId]: !on })); }
  };
  const qs = interview.questions, said = qs.filter((q) => q.answer?.text), stories = said.filter((q) => q.look?.story), left = qs.filter((q) => !q.answer);
  const counts: [string, number, number][] = [['answered', said.length, qs.length], ...(stories.length ? [['say what you did', stories.filter((q) => q.look!.own).length, stories.length], ['say what came of it', stories.filter((q) => q.look!.result).length, stories.length], ['have a number', stories.filter((q) => q.look!.number).length, stories.length]] as [string, number, number][] : [])];
  return (
    <Split side={<>
      <Card>
        <Label>This practice</Label>
        {counts.map(([what, n, of]) => <View key={what} style={styles.count}><T size="sm"><T size="sm" bold>{n} of {of}</T> {what}</T><Progress value={of ? n / of : 0} color={Brand.teal} /></View>)}
        <T size="xs" tone="soft">Counted from your words, and only in English, so it can miss something you did say. No grade is given.</T>
      </Card>
      <Card>
        <Label>Next</Label>
        {left.length > 0 && <Button icon="play" onPress={() => onAgain(left.map((q) => q.id))}>{`Go on with ${left.length === 1 ? 'the last one' : `the other ${left.length}`}`}</Button>}
        <Button quiet={left.length > 0} icon="mic" onPress={onNew}>Practise again</Button>
        <Button quiet icon="clipboard" onPress={onPrepare}>Back to Prepare</Button>
        {interview.resume && <T size="xs" tone="soft">The resume asked about: {interview.resume.name}.</T>}
      </Card>
    </>}>
      {problem && <Warn>{problem}</Warn>}
      {qs.map((q, i) => <One key={q.id} q={q} n={i + 1} interview={interview} ready={!!q.themeId && ready[q.themeId] === true} onReady={(on) => mark(q.themeId!, on)} onAgain={() => onAgain([q.id])} />)}
    </Split>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 3 },
  between: { justifyContent: 'space-between', gap: Spacing.two },
  further: { borderLeftWidth: 2, paddingLeft: Spacing.two + 4, gap: 4 },
  list: { gap: Spacing.two },
  line: { alignItems: 'flex-start', flexWrap: 'nowrap' },
  arrow: { marginTop: 4 },
  entry: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two + 2, borderWidth: 1, borderRadius: 12, padding: Spacing.two + 4 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  count: { gap: 6 },
});
