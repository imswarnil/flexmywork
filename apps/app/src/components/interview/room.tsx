// The room: Flexa asks one question at a time, you speak or type, and now and then he asks one thing further.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Field, Pill, Progress, Row, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import type { Asked, Interview } from '@/data/interview';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { useDictation } from '@/lib/speech';
import type { useVoice } from '@/lib/voice';

import { Face } from './face';
import { useInterviews } from './use-interviews';

/** What is said to one question. A new one is made for each, so what was still being heard never lands in the next. */
function Box({ last, busy, here, onMic, onSend }: { last: boolean; busy: boolean; here: boolean; onMic: () => void; onSend: (text: string) => void }) {
  const [text, setText] = useState(''), before = useRef('');
  const mic = useDictation((said) => setText([before.current, said].filter(Boolean).join(' ')));
  const { stop } = mic;
  useEffect(() => { if (!here) stop(); });   // the page stays in memory after somebody left it, and must not go on listening
  const speak = () => { if (mic.recording) { mic.stop(); return; } before.current = text.trim(); onMic(); mic.start(); track('voice_used'); };
  const send = (said: string) => { if (mic.recording) mic.stop(); onSend(said); };
  return (
    <>
      <Field label="Your answer" tall value={text} onChangeText={setText} maxLength={3000} editable={!busy} placeholder="Say it the way you would in the room." />
      {mic.problem && <Warn>{mic.problem}</Warn>}
      <Row style={styles.between}>
        <Row>
          {mic.supported && <Button quiet icon={mic.recording ? 'square' : 'mic'} disabled={busy} onPress={speak}>{mic.recording ? 'Stop' : text ? 'Go on speaking' : 'Speak'}</Button>}
          <Button icon="check" disabled={busy || !text.trim()} onPress={() => send(text.trim())}>{busy ? 'Saving' : last ? 'Finish' : 'Answer'}</Button>
        </Row>
        <Button quiet disabled={busy} onPress={() => send('')}>Pass</Button>
      </Row>
      {mic.supported && <T size="xs" tone="soft">{mic.recording ? 'Listening. Your browser turns this into text, and we never get the sound.' : 'Speaking uses your browser, and the company that makes it may process the sound. We never get it.'}</T>}
    </>
  );
}

export function Room({ interview, ids, voice, here, sound, onSound, onAnswered, onDone }: {
  interview: Interview; /** The questions to ask, in this order. */ ids: string[]; voice: ReturnType<typeof useVoice>; /** The page is the one on the screen. */ here: boolean; sound: boolean; onSound: (on: boolean) => void;
  onAnswered: (q: Asked) => void; onDone: () => void;
}) {
  const theme = useTheme(), interviews = useInterviews();
  const [at, setAt] = useState(0), [further, setFurther] = useState('');
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const q = interview.questions.find((x) => x.id === ids[at]) ?? interview.questions[0], asked = further || q.q, last = at === ids.length - 1;
  const { say, hush } = voice;
  useEffect(() => { if (sound && here) say(asked); return hush; }, [asked, sound, here, say, hush]);
  const send = async (text: string) => {
    hush(); setBusy(true); setProblem(null);
    try {
      const got = await interviews.answer(interview.id, q.id, further ? { more: text } : { text });
      onAnswered(got);
      if (!further && got.answer?.again) setFurther(got.answer.again);
      else if (last) { onDone(); return; }
      else { setFurther(''); setAt(at + 1); }
    } catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  return (
    <Card style={styles.room}>
      <Row style={styles.between}>
        <T size="sm" tone="soft">Question {at + 1} of {ids.length}</T>
        <Row>
          {voice.supported && <Button quiet icon={sound ? 'volume-2' : 'volume-x'} label={sound ? 'Turn the voice off' : 'Turn the voice on'} onPress={() => onSound(!sound)} />}
          <Button quiet icon="log-out" onPress={() => { hush(); onDone(); }}>End here</Button>
        </Row>
      </Row>
      <Progress value={at / ids.length} />
      <View style={styles.ask}>
        <View style={styles.face}><Face mood={voice.speaking ? 'talk' : 'listen'} /></View>
        <View style={[styles.bubble, { backgroundColor: theme.sunken }]} accessibilityLiveRegion="polite">
          {further !== '' && <T size="sm" tone="soft">{q.q}</T>}
          <T size="lg" bold>{asked}</T>
          <Row>
            <Pill icon={further ? 'corner-down-right' : undefined}>{further ? 'One thing more' : q.from}</Pill>
            {voice.supported && <Pill icon="repeat" onPress={() => (voice.speaking ? hush() : say(asked))}>{voice.speaking ? 'Stop' : 'Say it again'}</Pill>}
          </Row>
        </View>
      </View>
      {problem && <Warn>{problem}</Warn>}
      <Box key={`${q.id} ${further}`} last={last && !!further} busy={busy} here={here} onMic={hush} onSend={send} />
    </Card>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.two },
  room: { gap: Spacing.three, maxWidth: 860, width: '100%', alignSelf: 'center' },
  ask: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  face: { minHeight: 150, alignItems: 'center', justifyContent: 'center' },
  bubble: { flexGrow: 1, flexShrink: 1, flexBasis: 280, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two + 4 },
});
