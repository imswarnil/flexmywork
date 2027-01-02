// Ways to go on, under the box while somebody writes: what the entry does not say yet, with blanks that only they can fill. Ours come from
// fixed rules, at once and for nothing. With help with writing on, a press asks for others made for this very sentence, or they come by
// themselves, once for an entry (the composer gives each entry a fresh one, by its key).
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Flexa } from '@/components/flexa';
import { Drop } from '@/components/popover';
import { Pill, Row, T } from '@/components/ui';
import { Feather, FirstTime, useWriting } from '@/components/writer/improve';
import { Spacing } from '@/constants/theme';
import { endingsFor } from '@/data/finish';
import type { Kind } from '@/data/sample';
import { asIWrite, saidYes, setAsIWrite, useWriter } from '@/data/writer';
import { track } from '@/lib/analytics';

const PAUSE = 800, ENOUGH = 5;
export function Endings({ text, kind, place, off, onUse }: { text: string; kind: Kind; /** Where it belongs: what is confidential never leaves. */ place: object; /** Personal, or something sensitive in it: only our own rules then. */ off: boolean; onUse: (ending: string) => void }) {
  const { on } = useWriter(), { out, busy, run } = useWriting('finish');
  const [settled, setSettled] = useState(''), [hidden, setHidden] = useState(false), [auto, setAuto] = useState(asIWrite), [about, setAbout] = useState('');
  const asked = useRef(false), may = on && !off;
  useEffect(() => { const t = setTimeout(() => setSettled(text), PAUSE); return () => clearTimeout(t); }, [text]);
  const ask = async (words = text) => { asked.current = true; setAbout(words); await run({ text: words, kind, ...place }); };
  const calm = settled === text && text.length > 0, blank = /\[[^\]]+\]/.test(text), rules = calm ? endingsFor(text, kind) : [];
  useEffect(() => {
    if (calm && may && asIWrite() && !asked.current && !blank && text.trim().split(/\s+/).length >= ENOUGH) ask(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the person pauses, and not when one of our own answers comes
  }, [settled, text, may]);
  const ends = out && about === text && !busy ? out.ends : rules, from = out && about === text ? 'model' : 'rules';
  if (hidden || blank || !calm || (!ends.length && !busy)) return null;
  const use = (e: string) => { track('ending_used', { from }); if (from === 'model') track('writing_taken', { task: 'finish' }); onUse(e); };
  return (
    <View style={styles.part}>
      <Row gap={6} accessibilityLabel="Ways to go on" accessibilityLiveRegion="polite">
        <Flexa mood={busy ? 'talk' : 'idle'} still={!busy} size={18} />
        {ends.slice(0, 3).map((e) => <Pill key={e} label={`Go on with: ${e}`} onPress={() => use(e)}>{e}</Pill>)}
        {may && !busy && (saidYes() ? <Pill icon="refresh-cw" label="Write others for this sentence" onPress={() => ask()}>Others</Pill>
          : <Drop bare width={380} hint="Write others for this sentence" label={<Feather>Others</Feather>} menu={(close) => <View style={styles.menu}><FirstTime onYes={() => { close(); ask(); }} /></View>} />)}
        <Pill icon="x" label="No endings for this entry" onPress={() => setHidden(true)} />
      </Row>
      {may && from === 'model' && <Row gap={6}><T size="xs" tone="soft">{auto ? 'One comes by itself for each entry, for a credit or two.' : 'Uses a credit or two each time.'}</T><Pill onPress={() => { setAsIWrite(!auto); setAuto(!auto); }}>{auto ? 'Only when I press' : 'Suggest as I write'}</Pill></Row>}
    </View>
  );
}
const styles = StyleSheet.create({ part: { gap: Spacing.one + 2 }, menu: { padding: Spacing.three } });
