// The grey words behind the last letter, for every box an entry is written in. Tab or the right arrow takes them, Escape leaves them. They
// come from the person's own log and a list of ways to begin, on this device (data/finish.ts), or from `ahead`: how the sentence could go on.
import { useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import type { TextInput } from 'react-native';

import { T } from '@/components/ui';
import { aheadOf, blankIn, ghostFor, knownFrom, type Ghost, type Known } from '@/data/finish';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

export type Box = RefObject<ComponentRef<typeof TextInput> | null>;
/** Marks a part of the text, so that the next key writes over it. Once the box shows the new words. */
export const markIn = (box: Box, at: { from: number; to: number }) => { setTimeout(() => { const el = box.current as unknown as HTMLTextAreaElement | null; el?.focus(); el?.setSelectionRange?.(at.from, at.to); }, 30); };
const touch = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
export function useFinger() {
  const [finger, setFinger] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows whether this is a touch screen
  useEffect(() => { setFinger(touch()); }, []);
  return finger;
}

/** What may be finished for them: what they wrote, without what is personal, and the names they use. */
export function useKnown(names: string[]): Known {
  const { entries } = useStore(), key = names.join('\n');
  return useMemo(() => knownFrom(entries.filter((e) => !e.sensitive).map((e) => e.text), key ? key.split('\n') : []), [entries, key]);
}

type Given = { box: Box; text: string; setText: (text: string) => void; known: Known; kind: string; /** An ending for this very text. */ ahead?: string | null; off?: boolean };
type Key = { nativeEvent: object; preventDefault: () => void };
export function useGhost({ box, text, setText, known, kind, ahead, off }: Given) {
  const [at, setAt] = useState<{ start: number; end: number } | null>(null), [left, setLeft] = useState(''), counted = useRef(false);
  useEffect(() => { if (!text) counted.current = false; }, [text]);
  // the place of the cursor is told a moment after the letter, so one behind still counts as the end
  const last = !at || (at.start === at.end && at.end >= text.length - 1);
  const quiet = off || !last || left === text || !text.trim(), own = quiet ? null : ghostFor(known, text, kind), ghost: Ghost | null = own ?? (!quiet && ahead ? aheadOf(text, ahead) : null);
  /** Puts words in the box and marks their first blank. */
  const put = (next: string, from = 0) => { setText(next); setAt(null); const blank = blankIn(next, from); if (blank) markIn(box, blank); };
  const take = () => { if (!ghost) return; put(ghost.text, text.length); if (!counted.current) { counted.current = true; track('ghost_used'); } };
  /** Answers true when the key was ours. */
  const onKey = (e: Key): boolean => {
    const { key, shiftKey } = e.nativeEvent as { key: string; shiftKey?: boolean }, ours = () => { e.preventDefault(); return true; };
    if (ghost && !shiftKey && (key === 'Tab' || key === 'ArrowRight')) { take(); return ours(); }
    if (ghost && key === 'Escape') { setLeft(text); return ours(); }
    // from one blank to the next
    const next = key === 'Tab' && !shiftKey ? blankIn(text, at?.end ?? 0) : null;
    if (next) { markIn(box, next); return ours(); }
    return false;
  };
  return { ghost, /** It is not `ahead`, which has a button of its own under the box. */ own: !!own, take, put, onKey, onSelectionChange: (e: { nativeEvent: { selection: { start: number; end: number } } }) => setAt(e.nativeEvent.selection) };
}

/** Stands in the unseen copy of the text, right behind its last letter. */
export function GhostWords({ ghost, hint }: { ghost: Ghost | null; /** Say which key takes it. */ hint?: boolean }) {
  const theme = useTheme();
  return ghost && <><T style={{ color: theme.faint }}>{ghost.rest}</T>{hint && <T size="xs" style={{ color: theme.faint }}>{'  Tab'}</T>}</>;
}
