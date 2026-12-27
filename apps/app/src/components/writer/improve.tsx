// "Improve": a suggestion for one text, shown beside what is there. The person takes it, asks for another way of
// saying it, or closes it. Every place that offers help with writing uses the pieces here.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Drop } from '@/components/popover';
import { Icon } from '@/components/icon';
import { Button, Pill, Row, T, Warn } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { lineOf } from '@/data/use-load';
import { saidYes, sayYes, useWriter, write, type Given, type How, type Task } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

type TextTask = 'entry' | 'line' | 'project' | 'summary';
const WAYS: { id: How; label: string }[] = [{ id: 'clear', label: 'Clearer' }, { id: 'short', label: 'Shorter' }, { id: 'fix', label: 'Spelling only' }];
export const enough = (text: string) => text.trim().split(/\s+/).length >= 3;
const credits = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`;

/** Said once, before anything is sent for the first time on this device. */
export function FirstTime({ children, onYes }: { children?: ReactNode; onYes: () => void }) {
  return (
    <View style={styles.stack}>
      <T bold>Before the first time</T>
      <T size="sm">To suggest words, we send this text and a few of your latest entries to a language model that runs at Amazon Web Services in India. That shows it how you write.</T>
      <T size="sm" tone="soft">Private entries, confidential companies and their names, and your pay are never sent. The text is not used to train a model. You decide what is kept.</T>
      <Row><Button onPress={() => { sayYes(); onYes(); }}>Go on</Button>{children}</Row>
    </View>
  );
}

/** The button of every kind of help with writing: the feather is orange, so it is easy to find. */
export const Feather = ({ children }: { children: string }) => <Pill lead={<Icon name="feather" size={13} color={Brand.orange} />}>{children}</Pill>;

/** Said when it is pressed before there is anything to work on. */
export const TooShort = ({ children, close }: { children: string; close: () => void }) => <View style={styles.panel}><T size="sm">{children}</T><Row><Button quiet onPress={close}>Close</Button></Row></View>;

/** What it took and what is left. */
export function Spent({ used }: { used: number }) {
  const { left } = useWriter();
  return <T size="xs" tone="soft">{used > 0 ? `${credits(used)} used. ` : ''}{left.toLocaleString('en-US')} left this month.</T>;
}

/** One job, from the press to the answer. `run` asks once more; two presses at once are one. */
export function useWriting<T extends Task>(task: T) {
  const [out, setOut] = useState<Given<T> | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const going = useRef(false), gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const run = async (body: object) => {
    if (going.current) return null;
    going.current = true; setBusy(true); setProblem(null);
    try { const got = await write(task, body); if (!gone.current) setOut(got); return got; }
    catch (e) { if (!gone.current) setProblem(lineOf(e)); return null; }
    finally { going.current = false; if (!gone.current) setBusy(false); }
  };
  return { out, busy, problem, run, clear: () => setOut(null) };
}

export function ImprovePanel({ task, text, body, onUse, close }: { task: TextTask; text: string; body?: object; onUse: (text: string) => void; close: () => void }) {
  const theme = useTheme();
  const { out, busy, problem, run } = useWriting(task);
  const [how, setHow] = useState<How>('clear'), [ok, setOk] = useState(saidYes);
  const ask = (way: How) => { setHow(way); run({ ...body, text: text.trim(), ...(task === 'summary' ? {} : { how: way }) }); };
  // Opening it is the press that asks: the first answer comes without a second one.
  const first = useRef(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it opens
  useEffect(() => { if (ok && !first.current) { first.current = true; ask('clear'); } }, [ok]);
  if (!ok) return <View style={styles.panel}><FirstTime onYes={() => setOk(true)}><Button quiet onPress={close}>Not now</Button></FirstTime></View>;
  return (
    <View style={styles.panel}>
      {task !== 'summary' && <Row gap={6}>{WAYS.map((w) => <Pill key={w.id} selected={how === w.id} onPress={() => { if (!busy) ask(w.id); }}>{w.label}</Pill>)}</Row>}
      {task !== 'summary' && <View style={styles.yours}><T size="xs" tone="soft">Yours</T><T size="sm" tone="soft" numberOfLines={5}>{text.trim()}</T></View>}
      <View style={[styles.said, { backgroundColor: theme.backgroundSelected }]} accessibilityLiveRegion="polite">
        {busy ? <T tone="soft">{task === 'summary' ? 'Reading your resume. This takes about ten seconds.' : 'Looking at your words.'}</T>
          : out ? <T selectable>{out.same ? 'This is already good as it is. Nothing to change.' : out.text}</T>
            : <T tone="soft">Nothing to show.</T>}
      </View>
      {problem && <Warn>{problem}</Warn>}
      <SeePro when={problem} />
      <Row>
        {out && !out.same && !busy && <Button icon="check" onPress={() => { track('writing_taken', { task }); onUse(out.text); close(); }}>Use this</Button>}
        {problem && !busy && <Button quiet icon="refresh-cw" onPress={() => ask(how)}>Try again</Button>}
        <Button quiet onPress={close}>{out && !out.same ? 'Keep mine' : 'Close'}</Button>
      </Row>
      {out && !busy && <Spent used={out.credits} />}
    </View>
  );
}

/**
 * The button with its panel. It is not there when help with writing is off. With too few words it
 * says what it needs. With `back`
 * it offers the person's own words again for as long as the suggestion stands unchanged.
 */
export function Improve({ task, text, body, onUse, face, back }: { task: TextTask; text: string; body?: object; onUse: (text: string) => void; /** How the button looks, when a pill does not fit. */ face?: ReactNode; back?: boolean }) {
  const { on } = useWriter();
  const [was, setWas] = useState<{ mine: string; used: string } | null>(null);
  if (!on) return null;
  const use = (next: string) => { setWas({ mine: text, used: next }); onUse(next); };
  return (
    <Row gap={6} style={styles.inline}>
      <Drop bare width={400} hint="Suggest better words for this" label={face ?? <Feather>Improve</Feather>} menu={(close) => !enough(text) ? <TooShort close={close}>Write a few words first, at least three. Then press Improve and we suggest a clearer way to say it.</TooShort> : <ImprovePanel task={task} text={text} body={body} onUse={use} close={close} />} />
      {back && was && was.used.trim() === text.trim() && <Pill icon="rotate-ccw" onPress={() => { onUse(was.mine); setWas(null); }}>Put mine back</Pill>}
    </Row>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.two + 2 },
  panel: { gap: Spacing.two + 4, padding: Spacing.three },
  yours: { gap: 2 },
  said: { borderRadius: Radius.card, padding: Spacing.three, minHeight: 72 },
  inline: { flexWrap: 'nowrap' },
});
