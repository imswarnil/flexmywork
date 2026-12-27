// "In a few words": the answer to a question written from the entries under it. Each sentence shows the days of the
// entries it stands on. It is not kept with the chat: the entries are the answer, this is a reading of them.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Drop } from '@/components/popover';
import { Button, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Source } from '@/data/ask-chats';
import { saidYes, useWriter } from '@/data/writer';

import { FirstTime, Spent, useWriting } from './improve';

function Panel({ q, sources, whenOf, close }: { q: string; sources: Source[]; whenOf: (s: Source) => string; close: () => void }) {
  const { out, busy, problem, run } = useWriting('answer'), [ok, setOk] = useState(saidYes), first = useRef(false);
  const ask = () => { run({ q, entries: sources.map((s) => s.id) }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it opens
  useEffect(() => { if (ok && !first.current) { first.current = true; ask(); } }, [ok]);
  const days = (ids: string[]) => ids.map((id) => sources.find((s) => s.id === id)).filter((s): s is Source => !!s).map(whenOf).join(', ');
  if (!ok) return <View style={styles.panel}><FirstTime onYes={() => setOk(true)}><Button quiet onPress={close}>Not now</Button></FirstTime></View>;
  return (
    <View style={styles.panel} accessibilityLiveRegion="polite">
      {busy && <T tone="soft">Reading these entries.</T>}
      {out && !out.lines.length && <T>These entries do not answer it. Try other words, or a longer time.</T>}
      {out?.lines.map((l, i) => <View key={i} style={styles.line}><T selectable>{l.text}</T><T size="xs" tone="soft">{days(l.from)}</T></View>)}
      {!!out?.leftOut && <T size="xs" tone="soft">{out.leftOut === 1 ? 'One entry was' : `${out.leftOut} entries were`} not read, because it is private or confidential.</T>}
      {problem && <Warn>{problem}</Warn>}
      <SeePro when={problem} />
      <Row>{problem && !busy && <Button quiet icon="refresh-cw" onPress={ask}>Try again</Button>}<Button quiet onPress={close}>Close</Button></Row>
      {out && <Spent used={out.credits} />}
    </View>
  );
}

export function ShortAnswer(props: { q: string; sources: Source[]; whenOf: (s: Source) => string }) {
  const { on } = useWriter();
  if (!on || props.q.trim().split(/\s+/).length < 3) return null;
  return <Drop bare width={420} hint="Say it in a few words" label={<Pill icon="feather">In a few words</Pill>} menu={(close) => <Panel {...props} close={close} />} />;
}

const styles = StyleSheet.create({ panel: { gap: Spacing.two + 4, padding: Spacing.three }, line: { gap: 2 } });
