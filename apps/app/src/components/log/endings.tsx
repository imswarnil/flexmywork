// Ways to go on, while somebody writes: what the entry does not say yet, with blanks that only they can fill. Ours come from fixed rules, at
// once and for nothing. With help with writing on, others are written for this very sentence when they pause. The first stands in grey
// behind their last letter (ghost.tsx), all of them under the box. `useEndings` makes them, `Endings` shows them.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Flexa } from '@/components/flexa';
import { Drop } from '@/components/popover';
import { Pill, Row, T } from '@/components/ui';
import { Feather, FirstTime, useWriting } from '@/components/writer/improve';
import { Spacing } from '@/constants/theme';
import { aheadOf, endingsFor } from '@/data/finish';
import type { Kind } from '@/data/sample';
import { asIWrite, oftenAlone, roomAlone, saidYes, setAsIWrite, usedAlone, useWriter, wantsAlone } from '@/data/writer';
import { track } from '@/lib/analytics';

const PAUSE = 650, ENOUGH = 3, /** Words more before it is asked again by itself. */ FURTHER = 5;
const wordsIn = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
type Given = { text: string; kind: Kind; /** Where it belongs: what is confidential never leaves. */ place: object; /** Personal, or something sensitive in it: only our own rules then. */ off: boolean };
export function useEndings({ text, kind, place, off }: Given) {
  const writer = useWriter(), { on } = writer, [yes, setYes] = useState(saidYes), { out, busy, run } = useWriting('finish');
  const [settled, setSettled] = useState(''), [hidden, setHidden] = useState(false), [auto, setAuto] = useState<boolean | null>(null), [about, setAbout] = useState('');
  const asked = useRef({ times: 0, at: 0 }), may = on && !off;
  useEffect(() => { const t = setTimeout(() => setSettled(text), PAUSE); return () => clearTimeout(t); }, [text]);
  // the next entry begins anew
  useEffect(() => { if (!text) asked.current = { times: 0, at: 0 }; }, [text]);
  if (!text && hidden) setHidden(false);
  const ask = async (words = text, alone = false) => {
    asked.current = { times: asked.current.times + 1, at: wordsIn(words) }; setAbout(words);
    const got = await run({ text: words, kind, ...place });
    if (got && alone) usedAlone(got.credits);
  };
  const calm = settled === text && text.length > 0, blank = /\[[^\]]+\]/.test(text), count = wordsIn(text);
  useEffect(() => {
    const { times, at } = asked.current;
    if (calm && may && !hidden && !blank && count >= ENOUGH && times < oftenAlone() && (!times || count >= at + FURTHER) && asIWrite() && roomAlone()) ask(text, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the person pauses, and not when one of our own answers comes
  }, [settled, text, may]);
  const written = !!out && about === text && !busy, ends = hidden || blank || !calm ? [] : written ? out.ends : endingsFor(text, kind);
  return {
    ends, busy: busy && calm && !hidden, from: written ? 'model' as const : 'rules' as const, may, ask, hide: () => setHidden(true),
    /** The one that can stand right behind the last letter. */
    ahead: ends.find((e) => aheadOf(text, e)) ?? null,
    yes, auto: auto ?? wantsAlone(writer, yes), /** They read where their text goes, and said yes. */ agreed: () => { setYes(true); setAsIWrite(true); setAuto(true); ask(); }, setAuto: (next: boolean) => { setAsIWrite(next); setAuto(next); },
  };
}

export function Endings({ e, onUse }: { e: ReturnType<typeof useEndings>; onUse: (ending: string) => void }) {
  if (!e.ends.length && !e.busy) return null;
  const use = (end: string) => { track('ending_used', { from: e.from }); if (e.from === 'model') track('writing_taken', { task: 'finish' }); onUse(end); };
  return (
    <Row gap={6} accessibilityLabel="Ways to go on" accessibilityLiveRegion="polite">
      <Flexa mood={e.busy ? 'talk' : 'idle'} still={!e.busy} size={18} />
      {e.ends.slice(0, 3).map((end) => <Pill key={end} label={`Go on with: ${end}`} onPress={() => use(end)}>{end}</Pill>)}
      {e.may && !e.busy && (!e.yes ? <Drop bare width={380} hint="Suggestions written for this sentence, as you write" label={<Feather>Suggest as I write</Feather>} menu={(close) => <View style={styles.menu}><FirstTime onYes={() => { close(); e.agreed(); }} /></View>} />
        : <><Pill icon="refresh-cw" label="Write others for this sentence" onPress={() => e.ask()}>Others</Pill>
          {!e.auto ? <Pill icon="edit-3" label="Suggest as I write, from now on" onPress={() => { e.setAuto(true); e.ask(); }}>Suggest as I write</Pill> : <Drop bare width={280} hint="Suggestions as you write" label={<Pill icon="sliders" />} menu={(close) => <View style={styles.menu}>
            <T size="sm">When you pause, we write a way to go on. It takes a credit or two, and never more than half of your month.</T>
            <Row><Pill onPress={() => { e.setAuto(false); close(); }}>Only when I press</Pill></Row>
          </View>} />}</>)}
      <Pill icon="x" label="No suggestions for this entry" onPress={e.hide} />
    </Row>
  );
}
const styles = StyleSheet.create({ menu: { padding: Spacing.three, gap: Spacing.two } });
