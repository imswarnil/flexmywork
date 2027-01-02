// A suggestion beside the text it is for, to take or to leave: for a line of a resume, where the page itself is what the person looks at.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Button, Pill, Row, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { saidYes, type How } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { FirstTime, Spent, useWriting, WAYS, type TextTask } from './improve';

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

const styles = StyleSheet.create({
  panel: { gap: Spacing.two + 4, padding: Spacing.three },
  yours: { gap: 2 },
  said: { borderRadius: Radius.card, padding: Spacing.three, minHeight: 72 },
});
