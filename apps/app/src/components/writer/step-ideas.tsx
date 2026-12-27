// "Suggest steps" for a goal: a few next steps, each added by a press.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Drop } from '@/components/popover';
import { Button, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { saidYes, useWriter } from '@/data/writer';
import { track } from '@/lib/analytics';

import { Feather, FirstTime, Spent, TooShort, enough, useWriting } from './improve';

type Props = { title: string; why: string; steps: string[]; onTake: (step: string) => void };
function Panel({ title, why, steps, onTake, close }: Props & { close: () => void }) {
  const { out, busy, problem, run } = useWriting('steps'), [ok, setOk] = useState(saidYes), first = useRef(false);
  const ask = () => { run({ title: title.trim(), why: why.trim(), steps }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it opens
  useEffect(() => { if (ok && !first.current) { first.current = true; ask(); } }, [ok]);
  if (!ok) return <View style={styles.panel}><FirstTime onYes={() => setOk(true)}><Button quiet onPress={close}>Not now</Button></FirstTime></View>;
  return (
    <View style={styles.panel} accessibilityLiveRegion="polite">
      {busy && <T tone="soft">Thinking about your goal.</T>}
      {out?.steps.map((s) => (
        <Row key={s} style={styles.step}><T style={styles.words}>{s}</T>{steps.includes(s) ? <T size="xs" tone="soft">Added</T> : <Button quiet icon="plus" label={`Add: ${s}`} onPress={() => { track('writing_taken', { task: 'steps' }); onTake(s); }} />}</Row>
      ))}
      {problem && <Warn>{problem}</Warn>}
      <SeePro when={problem} />
      <Row>{problem && !busy && <Button quiet icon="refresh-cw" onPress={ask}>Try again</Button>}<Button quiet onPress={close}>Done</Button></Row>
      {out && <Spent used={out.credits} />}
    </View>
  );
}

export function StepIdeas(props: Props) {
  const { on } = useWriter();
  if (!on) return null;
  return <Drop bare width={420} hint="Suggest steps for this goal" label={<Feather>Suggest steps</Feather>} menu={(close) => !enough(props.title) ? <TooShort close={close}>Write the goal first, in three words or more. Then we suggest steps for it.</TooShort> : <Panel {...props} close={close} />} />;
}

const styles = StyleSheet.create({ panel: { gap: Spacing.two + 4, padding: Spacing.three }, step: { flexWrap: 'nowrap', justifyContent: 'space-between' }, words: { flex: 1, minWidth: 0 } });
