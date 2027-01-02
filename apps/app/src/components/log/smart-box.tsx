// The box an entry is written in. It grows with the words, and shows behind the last letter how a word or a phrase of the person's own goes on:
// Tab or the right arrow takes it, Escape leaves it. That comes from their log on this device; nothing is sent (data/finish.ts).
import { useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { blankIn, ghostFor, knownFrom } from '@/data/finish';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

export type Box = RefObject<ComponentRef<typeof TextInput> | null>;
/** Marks a part of the text, so that the next key writes over it. Once the box shows the new words. */
export const markIn = (box: Box, at: { from: number; to: number }) => { setTimeout(() => { const el = box.current as unknown as HTMLTextAreaElement | null; el?.focus(); el?.setSelectionRange?.(at.from, at.to); }, 30); };
const touch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

type Props = { box: Box; text: string; setText: (text: string) => void; names: string[]; placeholder: string; onSave: () => void; /** No suggestions now: somebody is speaking. */ off?: boolean };
export function SmartBox({ box, text, setText, names, placeholder, onSave, off }: Props) {
  const theme = useTheme(), { entries } = useStore(), key = names.join('\n');
  const known = useMemo(() => knownFrom(entries.filter((e) => !e.sensitive).map((e) => e.text), key ? key.split('\n') : []), [entries, key]);
  const [at, setAt] = useState<{ start: number; end: number } | null>(null), [inside, setInside] = useState(false), [left, setLeft] = useState(''), [finger, setFinger] = useState(false);
  const counted = useRef(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows whether this is a touch screen
  useEffect(() => { setFinger(touch()); }, []);
  useEffect(() => { if (!text) counted.current = false; }, [text]);
  // the place of the cursor is told a moment after the letter, so one behind still counts as the end
  const last = !at || (at.start === at.end && at.end >= text.length - 1), ghost = inside && !off && last && left !== text ? ghostFor(known, text) : null;
  const take = () => { if (!ghost) return; setText(ghost.text); setAt(null); if (!counted.current) { counted.current = true; track('ghost_used'); } };
  const key_ = (e: { nativeEvent: object; preventDefault: () => void }) => {
    const { key: k, metaKey, ctrlKey, shiftKey } = e.nativeEvent as { key: string; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean };
    if (k === 'Enter' && (metaKey || ctrlKey)) { e.preventDefault(); onSave(); return; }
    if (ghost && !shiftKey && (k === 'Tab' || k === 'ArrowRight')) { e.preventDefault(); take(); return; }
    if (ghost && k === 'Escape') { e.preventDefault(); setLeft(text); return; }
    // from one blank of an ending to the next
    const next = k === 'Tab' && !shiftKey ? blankIn(text, at?.end ?? 0) : null;
    if (next) { e.preventDefault(); markIn(box, next); }
  };
  return (
    <View style={styles.wrap}>
      <View style={styles.box}>
        <T style={[styles.letters, styles.copy]} aria-hidden><T style={styles.unseen}>{text || ' '}</T>{ghost && <T style={{ color: theme.faint }}>{ghost.rest}</T>}{ghost && !finger && Platform.OS === 'web' ? <T size="xs" style={{ color: theme.faint }}>{'  Tab'}</T> : '\u200b'}</T>
        <TextInput ref={box} value={text} onChangeText={setText} multiline placeholder={placeholder} placeholderTextColor={theme.textSecondary} accessibilityLabel="New entry"
          accessibilityHint="Command or Control with Enter saves. Tab takes the words shown behind yours, Escape leaves them."
          onFocus={() => setInside(true)} onBlur={() => setInside(false)} onSelectionChange={(e) => setAt(e.nativeEvent.selection)} onKeyPress={key_}
          style={[styles.letters, styles.input, { color: theme.text }]} />
      </View>
      {ghost && finger && <Pressable {...({ onMouseDown: (e: Event) => e.preventDefault() } as object)} onPress={take} accessibilityRole="button" accessibilityLabel={`Add ${ghost.rest}`} style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}><T size="sm" numberOfLines={1}>{`… ${ghost.rest.trim()}`}</T></Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minWidth: 0, gap: Spacing.two },
  box: { minHeight: 76 },
  letters: { fontSize: 16, lineHeight: 23 },
  // the unseen copy gives the box its height, and holds the grey words where the next letter would stand
  copy: { minHeight: 76, ...({ whiteSpace: 'pre-wrap', overflowWrap: 'break-word' } as object) },
  unseen: { fontSize: 16, lineHeight: 23, ...({ color: 'transparent' } as object) },
  input: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', padding: 0, margin: 0, textAlignVertical: 'top', ...({ outlineStyle: 'none', overflow: 'hidden', resize: 'none' } as object) },
  chip: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: Radius.control, paddingVertical: 8, paddingHorizontal: 12 },
});
