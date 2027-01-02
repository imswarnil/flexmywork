// "Improve": better words for one text, put where the old ones stand, with the way back beside them. Every place that offers help with
// writing uses the pieces here.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Drop } from '@/components/popover';
import { Flexa } from '@/components/flexa';
import { Button, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { lineOf } from '@/data/use-load';
import { saidYes, sayYes, useWriter, write, type Given, type How, type Task } from '@/data/writer';
import { track } from '@/lib/analytics';

export type TextTask = 'entry' | 'line' | 'project' | 'summary';
export const WAYS: { id: How; label: string }[] = [{ id: 'clear', label: 'Clearer' }, { id: 'short', label: 'Shorter' }, { id: 'fix', label: 'Spelling only' }];
export const enough = (text: string) => text.trim().split(/\s+/).length >= 3;
const credits = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`;

/** Said once, before anything is sent for the first time on this device. */
export function FirstTime({ children, onYes }: { children?: ReactNode; onYes: () => void }) {
  return (
    <View style={styles.stack}>
      <T bold>Before the first time</T>
      <T size="sm">To suggest words, we send this text and a few of your latest entries to a language model that runs at Amazon Web Services in India. That shows it how you write.</T>
      <T size="sm" tone="soft">Personal entries, confidential companies and their names, and your pay are never sent. The text is not used to train a model. You decide what is kept.</T>
      <Row><Button onPress={() => { sayYes(); onYes(); }}>Go on</Button>{children}</Row>
    </View>
  );
}

/** The button of every kind of help with writing: Flexa stands on it, so it is easy to find. */
export const Feather = ({ children }: { children: string }) => <Pill lead={<Flexa still size={15} />}>{children}</Pill>;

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

type Ask = { task: TextTask; text: string; body?: object; onUse: (text: string) => void; /** How the button looks, when a pill does not fit. */ face?: ReactNode; /** Nothing may be sent: personal, or something sensitive in it. */ off?: boolean };
/**
 * Better words, put where the old ones stand. Nothing is asked twice: one press and the text changes, and for as long as it stands unchanged the
 * person can have their own back, or ask for it shorter or with only the spelling corrected. `button` and `after` go where the page has room.
 */
export function useImprove({ task, text, body, onUse, face, off }: Ask): { button: ReactNode; after: ReactNode } {
  const { on } = useWriter(), { busy, problem, run, clear } = useWriting(task);
  const [ok, setOk] = useState(saidYes), [was, setWas] = useState<{ mine: string; used: string; how: How; same: boolean; late: boolean; credits: number } | null>(null);
  const now = useRef(text);
  useEffect(() => { now.current = text; }, [text]);
  if (!on || off) return { button: null, after: null };
  const put = (next: string) => { track('writing_taken', { task }); onUse(next); };
  const ask = async (how: How, mine = text) => {
    const shown = now.current, got = await run({ ...body, text: mine.trim(), ...(task === 'summary' ? {} : { how }) });
    if (!got) return;
    // somebody who went on writing keeps what they wrote: the suggestion waits for a press
    const late = now.current !== shown && !got.same;
    setWas({ mine, used: got.same ? mine : got.text, how, same: !!got.same, late, credits: got.credits });
    if (!got.same && !late) put(got.text);
  };
  const label = face ?? <Feather>Improve</Feather>, stands = !!was && was.used.trim() === text.trim();
  const button = busy ? <Row gap={6} style={styles.inline} accessibilityLiveRegion="polite"><Flexa mood="talk" size={20} /><T size="xs" tone="soft">Writing</T></Row>
    : !ok || !enough(text) ? <Drop bare width={380} hint="Suggest better words for this" label={label} menu={(close) => !enough(text) ? <TooShort close={close}>Write a few words first, at least three. Then press here and we say it more clearly.</TooShort> : <View style={styles.panel}><FirstTime onYes={() => { setOk(true); close(); ask('clear'); }}><Button quiet onPress={close}>Not now</Button></FirstTime></View>} />
    : <Pressable onPress={() => { clear(); ask('clear'); }} accessibilityRole="button" accessibilityLabel="Say this more clearly" {...({ title: 'Say this more clearly' } as object)}>{label}</Pressable>;
  const ways = WAYS.filter((w) => w.id !== was?.how);
  const after = busy ? null
    : problem ? <View style={styles.stack}><Warn>{problem}</Warn><SeePro when={problem} /><Row><Button quiet icon="refresh-cw" onPress={() => ask(was?.how ?? 'clear')}>Try again</Button><Button quiet onPress={clear}>Leave it</Button></Row></View>
    : was?.late ? <Row gap={6} accessibilityLiveRegion="polite"><T size="sm" tone="soft">You went on writing, so we left your words.</T><Pill icon="check" onPress={() => { setWas({ ...was, late: false, mine: text }); put(was.used); }}>Use ours</Pill><Pill icon="x" onPress={() => setWas(null)}>Keep mine</Pill></Row>
    : stands && was ? <Row gap={6} accessibilityLiveRegion="polite">
      <T size="sm" tone="soft">{was.same ? 'Already good as it is.' : SAID[was.how]}</T>
      {!was.same && <Pill icon="rotate-ccw" onPress={() => { onUse(was.mine); setWas(null); }}>Put mine back</Pill>}
      {task !== 'summary' && ways.map((w) => <Pill key={w.id} onPress={() => ask(w.id, was.mine)}>{w.label}</Pill>)}
      <Spent used={was.credits} />
    </Row> : null;
  return { button, after };
}
const SAID: Record<How, string> = { clear: 'Said more clearly.', short: 'Made shorter.', fix: 'Spelling corrected.' };

/** Button and line together, for a place that holds both, like the head of a field. */
export function Improve(ask: Omit<Ask, 'off'>) {
  const { button, after } = useImprove(ask);
  return button || after ? <Row gap={8} style={styles.both}>{after}{button}</Row> : null;
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.two + 2 },
  panel: { gap: Spacing.two + 4, padding: Spacing.three },
  inline: { flexWrap: 'nowrap', alignItems: 'center' },
  both: { justifyContent: 'flex-end', flexShrink: 1 },
});
