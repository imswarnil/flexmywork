// "Improve these lines": every line of one job on a resume, asked for with one press and shown under each other, yours above
// ours. The person ticks the ones they want and takes them together. Each line is the same small job as "Improve this line",
// one after the other, so what we suggest is held to that line alone and a line we could not help with stops nothing.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Sheet } from '@/components/popover';
import { Button, Row, T, Tick, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { lineOf } from '@/data/use-load';
import { saidYes, useWriter, write } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';
import { ApiError } from '@/lib/api';
import { track } from '@/lib/analytics';

import { FirstTime, Spent } from './improve';

/** One line: its id on the page, its words, and what says whether it may leave: the entry behind it, its company and project. */
export type LineIn = { id: string; text: string; from?: string; companyId?: string; projectId?: string };
type Got = { text?: string; same?: boolean; problem?: string };

export function ImproveLines({ name, lines, more, onUse, close }: { name: string; lines: LineIn[]; /** How many lines are left for another time. */ more: number; onUse: (all: { id: string; text: string }[]) => void; close: () => void }) {
  const theme = useTheme(), { costs } = useWriter(), [ok, setOk] = useState(saidYes);
  const [got, setGot] = useState<Record<string, Got>>({}), [off, setOff] = useState<string[]>([]), [state, setState] = useState<'ask' | 'busy' | 'done'>('ask'), [used, setUsed] = useState(0), [stop, setStop] = useState<string | null>(null);
  const gone = useRef(false), going = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const run = async () => {
    if (going.current) return;
    going.current = true; setState('busy'); setStop(null);
    let bad = 0;
    for (const l of lines.filter((x) => !got[x.id]?.text && !got[x.id]?.same)) {
      if (gone.current) return;
      try {
        const out = await write('line', { text: l.text, how: 'clear', id: l.from, companyId: l.companyId, projectId: l.projectId });
        if (gone.current) return;
        bad = 0; setUsed((n) => n + out.credits); setGot((all) => ({ ...all, [l.id]: out.same ? { same: true } : { text: out.text } }));
      } catch (e) {
        if (gone.current) return;
        const problem = lineOf(e), status = e instanceof ApiError ? e.status : 0;
        // The day or the month is used up, or there is no answer at all: the rest would only fail the same way.
        if (status !== 422 || /credits/.test(problem) || ++bad > 2) { setStop(problem); break; }
        setGot((all) => ({ ...all, [l.id]: { problem } }));
      }
    }
    going.current = false; setState('done');
  };
  const better = lines.filter((l) => got[l.id]?.text), picked = better.filter((l) => !off.includes(l.id)), read = lines.filter((l) => got[l.id]).length;
  const use = () => { track('writing_taken', { task: 'line' }); onUse(picked.map((l) => ({ id: l.id, text: got[l.id].text! }))); close(); };
  const foot = state === 'ask' ? undefined : (
    <Row style={styles.foot}>
      <T size="sm" tone="soft" style={styles.flex} accessibilityLiveRegion="polite">{state === 'busy' ? `Line ${Math.min(read + 1, lines.length)} of ${lines.length}` : better.length ? `${picked.length} of ${better.length} picked` : 'Nothing to change'}</T>
      <Button quiet onPress={close}>{better.length ? 'Keep mine' : 'Close'}</Button>
      {better.length > 0 && <Button icon="check" disabled={!picked.length || state === 'busy'} onPress={use}>{`Use ${picked.length === 1 ? 'this one' : `these ${picked.length}`}`}</Button>}
    </Row>
  );
  return (
    <Sheet open onClose={close} title="Improve these lines" icon="feather" width={820} foot={foot}>
      <View style={styles.body}>
        {!ok ? <FirstTime onYes={() => { setOk(true); void run(); }}><Button quiet onPress={close}>Not now</Button></FirstTime>
          : state === 'ask' && <>
            <T>{`We look at ${lines.length === 1 ? 'the line' : `the ${lines.length} lines`} under ${name} and suggest a clearer way to say each one. Figures and names stay as you wrote them.`}</T>
            <T size="sm" tone="soft">{`Uses up to ${(costs.line ?? 4) * lines.length} credits, mostly far fewer. Nothing changes on your resume until you say so.${more ? ` ${more} more ${more === 1 ? 'line is' : 'lines are'} left for another time.` : ''}`}</T>
            <Row><Button icon="feather" onPress={() => void run()}>Suggest better words</Button></Row>
          </>}
        {ok && state !== 'ask' && lines.map((l) => {
          const g = got[l.id];
          return (
            <View key={l.id} style={[styles.line, { borderColor: theme.line }]}>
              <T size="sm" tone="soft">{l.text}</T>
              {g?.text ? <View style={[styles.new, { backgroundColor: theme.backgroundSelected }]}><Tick on={!off.includes(l.id)} label={`Use: ${g.text}`} onChange={(on) => setOff((all) => (on ? all.filter((x) => x !== l.id) : [...all, l.id]))}><T>{g.text}</T></Tick></View>
                : <T size="sm">{g?.same ? 'Good as it is.' : g?.problem ?? (state === 'busy' ? 'Waiting.' : 'Not looked at.')}</T>}
            </View>
          );
        })}
        {stop && <Warn>{stop}</Warn>}
        <SeePro when={stop} />
        {state === 'done' && stop && read < lines.length && <Row><Button quiet icon="refresh-cw" onPress={() => void run()}>Try the rest again</Button></Row>}
        {state === 'done' && <Spent used={used} />}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three, padding: Spacing.three + 4 },
  line: { gap: Spacing.two, paddingBottom: Spacing.three, borderBottomWidth: 1 },
  new: { borderRadius: Radius.card, padding: Spacing.two + 4 },
  foot: { flexWrap: 'nowrap', alignItems: 'center' },
  flex: { flex: 1, minWidth: 0 },
});
