// A closer reading of the resume, by a model: which line belongs to which job and project, and what kind of work it was. The words stay the
// resume's own (services/app/src/resume-closer.mjs). Our rules have read it already, so when this fails nothing is lost.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Flexa } from '@/components/flexa';
import { Button, Card, Row, T, Warn } from '@/components/ui';
import { Spent } from '@/components/writer/improve';
import { Spacing } from '@/constants/theme';
import { saidYes, sayYes, useWriter } from '@/data/writer';

export type Closer = { state: 'offer' | 'busy' | 'done' } | { state: 'failed'; why: string };
export function CloserCard({ closer, used, onRead }: { closer: Closer; /** Credits it took. */ used: number; onRead: () => void }) {
  const { on, costs } = useWriter(), [ok, setOk] = useState(saidYes);
  if (!on) return null;
  const busy = closer.state === 'busy', says = busy ? ['Reading it closely', 'Putting every line under its job and its project. This takes about fifteen seconds.']
    : closer.state === 'done' ? ['Read closely', 'Every line is under its job and its project now. The words are your resume’s own. Look them over, then add them.']
    : ['Shall Flexa read it more closely?', 'It sorts every line under its job and project, and sees what you learned and what was hard. Your words stay as they are.'];
  return (
    <Card>
      <View style={styles.row} accessibilityLiveRegion="polite">
        <Flexa mood={busy ? 'talk' : closer.state === 'done' ? 'happy' : 'idle'} size={44} />
        <View style={styles.words}><T bold>{says[0]}</T><T size="sm" tone="soft">{says[1]}</T></View>
      </View>
      {!ok && closer.state === 'offer' && <T size="sm" tone="soft">For this we send the text of your resume, without your name, address, email, phone number and links, to a language model that runs at Amazon Web Services in India. It is not used to train a model. Work at a company you marked confidential is left out.</T>}
      {closer.state === 'failed' && <><Warn>{closer.why} What we read before is still here.</Warn><SeePro when={closer.why} /></>}
      {(closer.state === 'offer' || closer.state === 'failed') && <Row><Button onPress={() => { sayYes(); setOk(true); onRead(); }}>{closer.state === 'failed' ? 'Try again' : 'Read it closely'}</Button><T size="xs" tone="soft">Uses up to {costs.resume ?? 17} credits, mostly half of that.</T></Row>}
      {closer.state === 'done' && <Spent used={used} />}
    </Card>
  );
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three }, words: { flex: 1, minWidth: 0, gap: 2 } });
