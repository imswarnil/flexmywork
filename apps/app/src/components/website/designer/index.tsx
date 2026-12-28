// The designer: the person's page over the whole window, changed on the page itself. Press a section for its own bar, press the
// words at the top to write them, bring a hidden section back at any "+", and pick the look of the whole page from the strip
// under it. Every change is the same `design`, order and sections the rest of the Website page works with, saved as a draft by
// the same call (use-site.ts), and it goes public only by Publish. Opened at /website?design=1.
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { T } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAppearance } from '@/lib/appearance';

import { isHex } from '../design';
import type { Parts } from '../parts';
import { ACCENT_COLOR, flip, PART_NAME, SITE_ORDER, type PublicPage, type SitePart } from '../site';
import { swatch } from '../themes';
import type { SiteDesk } from '../use-site';
import { AddList } from './add-list';
import { TopBar } from './top-bar';
import { Canvas } from './canvas';
import { Dock, type Room } from './dock';
import { useHistory } from './history';
import { drawn, putBefore, step, type Place } from './moves';
import { placeName, Tools } from './tools';
import { useWords } from './words';
import { WordsBar } from './words-bar';

export type DesignerProps = { desk: SiteDesk; parts: Parts; onClose: () => void; onPublish: () => void; /** To the tab where what is on the page is chosen. */ onContent: () => void; /** To where the address is chosen. */ onAddress: () => void; /** What was just published, in words. */ said: string | null };
export function Designer(props: DesignerProps) {
  const theme = useTheme();
  if (!props.desk.page) return null;
  return (
    // Escape is ours on the web: it lets go of what is chosen first
    <Modal transparent visible animationType="none" onRequestClose={Platform.OS === 'web' ? undefined : props.onClose}>
      <SafeAreaView style={[styles.all, { backgroundColor: theme.background }]}><Desk {...props} page={props.desk.page} /></SafeAreaView>
    </Modal>
  );
}

function Desk({ desk, parts, page: made, onClose, onPublish, onContent, onAddress, said }: DesignerProps & { page: PublicPage }) {
  const theme = useTheme(), { scheme } = useAppearance(), width = useWindowDimensions().width, phone = width < 860 || Platform.OS !== 'web';
  const { site } = desk, { edit, undo, redo } = useHistory(desk), words = useWords(desk, parts.profile, edit);
  const [device, setDevice] = useState<'desktop' | 'phone'>(phone ? 'phone' : 'desktop'), [side, setSide] = useState<'light' | 'dark'>(scheme);
  const [room, setRoom] = useState<Room | null>(phone ? null : 'Themes'), [selected, setSelected] = useState<Place | null>(null), [adding, setAdding] = useState<{ before: SitePart | null } | null>(null);
  const [told, setTold] = useState(''), [follow, setFollow] = useState<{ part: Place; n: number } | null>(null);
  const page = { ...made, ...words.fresh, about: made.about ? words.fresh.about ?? made.about : '' }, shown = drawn(page, site.order), hidden = SITE_ORDER.filter((p) => !shown.includes(p));

  const go = (part: Place) => setFollow((f) => ({ part, n: (f?.n ?? 0) + 1 }));
  const move = (part: SitePart, order: SitePart[]) => {
    if (order.join() === site.order.join()) return;
    edit((s) => ({ ...s, order }));
    go(part);
    setTold(`${PART_NAME[part]} is number ${order.filter((p) => shown.includes(p)).indexOf(part) + 1} of ${shown.length} now.`);
  };
  const onStep = (part: SitePart, by: -1 | 1) => move(part, step(site.order, shown, part, by));
  const hide = (part: SitePart) => { edit((s) => flip(s, part, false)); setSelected(null); setTold(`${PART_NAME[part]} is hidden. A plus between two sections brings it back.`); };
  const bring = (part: SitePart, before: SitePart | null) => {
    edit((s) => ({ ...flip(s, part, true), order: putBefore(s.order, part, before) }), { now: true });
    setAdding(null); setSelected(part); go(part); setTold(`${PART_NAME[part]} is back.`);
  };
  const pick = (place: Place | null) => { setSelected(place); if (place) setAdding(null); };
  const paintOf = () => { const [ground, ink, accent] = swatch(site.theme, site.design.variation), own = site.design.colours ?? {}; const a = own.accent ?? (site.accent === 'theme' ? accent : ACCENT_COLOR[site.accent]); return { ground: own.background ?? ground, ink: own.text ?? ink, accent: isHex(a) ? a : accent }; };

  const key = (e: KeyboardEvent) => {
    const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable]'), mod = e.metaKey || e.ctrlKey;
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault(); e.stopPropagation();
      if (words.writing) words.stop(); else if (adding) setAdding(null); else if (selected) setSelected(null); else onClose();
    } else if (mod && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? redo : undo)?.(); }
    else if (e.altKey && !typing && selected && selected !== 'top' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); onStep(selected, e.key === 'ArrowUp' ? -1 : 1); }
  };
  const keys = useRef(key);
  useEffect(() => { keys.current = key; });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const hear = (e: KeyboardEvent) => keys.current(e);
    document.addEventListener('keydown', hear);
    return () => document.removeEventListener('keydown', hear);
  }, []);

  const paint = paintOf();
  const tools = selected && <Tools key={selected} place={selected} desk={desk} edit={edit} words={words} paint={paint} phone={phone} shown={shown} onStep={onStep} onHide={hide} onClose={() => setSelected(null)} onContent={onContent} />;
  const adder = adding && <AddList hidden={hidden} site={site} parts={parts} phone={phone} onAdd={(part) => bring(part, adding.before)} onContent={onContent} onClose={() => setAdding(null)} />;
  const say = desk.error ?? said;
  return (
    <>
      <TopBar desk={desk} phone={phone} device={device} setDevice={setDevice} undo={undo} redo={redo} onClose={onClose} onPublish={onPublish} onAddress={onAddress} />
      {phone && <WordsBar words={words} desk={desk} phone />}
      <View style={styles.canvas}>
        <Canvas page={page} chat={desk.can.chat ? site.chat : null} device={device} side={side} phone={phone} order={shown} selected={selected} onSelect={pick} tools={phone ? null : tools}
          canAdd={hidden.length > 0} adding={adding} onAdding={(at) => { setAdding(at); if (at) setSelected(null); }} adder={phone ? null : adder} onMove={(part, before) => move(part, putBefore(site.order, part, before))} onStep={onStep}
          writing={words.writing} onBegin={words.begin} onWrite={words.write} onKeep={() => { if (words.writing) void words.keep(words.writing.field, words.writing.text); }} onStop={words.stop} wordsBar={phone ? null : <WordsBar words={words} desk={desk} phone={false} />} onKey={key} follow={follow} />
        {say && <View style={[styles.toast, { backgroundColor: desk.error ? theme.dangerBg : theme.raised, boxShadow: theme.float }]} accessibilityLiveRegion="polite"><Icon name={desk.error ? 'alert-circle' : 'check'} size={15} color={desk.error ? theme.danger : theme.okText} /><T size="sm" style={{ color: desk.error ? theme.danger : theme.text, flexShrink: 1 }}>{say}</T></View>}
      </View>
      {phone && !words.writing && (adder || tools)}
      {!(phone && (adding || selected || words.writing)) && <Dock site={site} page={page} edit={edit} paint={paint} phone={phone} room={room} setRoom={setRoom} side={side} setSide={setSide} />}
      <T accessibilityLiveRegion="polite" style={styles.told}>{told || (selected ? `${placeName(selected)} is chosen.` : '')}</T>
    </>
  );
}
const styles = StyleSheet.create({
  all: { flex: 1 },
  canvas: { flex: 1, minHeight: 0 },
  toast: { position: 'absolute', bottom: 16, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: Radius.card, paddingVertical: 10, paddingHorizontal: 16, maxWidth: '92%' },
  told: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
