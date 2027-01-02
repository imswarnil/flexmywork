// How the sidebar stands: with words, or only pictures. Remembered on this device. A page that needs the room
// asks for it with `useRoom`: "small" keeps the pictures (a new resume), "all" puts the sidebar and the top bar
// away (an open resume, which has a bar of its own with a button for the sidebar). The person can still open it
// there, and what they chose for every other page is neither changed nor forgotten.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

const KEY = 'fmw-side';

/** While a page has asked for room: how much, and whether the person opened the sidebar there. `null` when no page is asking. */
type Room = { want: 'small' | 'all'; open: boolean };
let room: Room | null = null;
const listeners = new Set<() => void>();
const setRoom = (next: Room | null) => { room = next; listeners.forEach((fn) => fn()); };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const now = () => room, none = () => null;

/** Makes room for as long as the page that calls this is in front. The tabs keep a page that was left, so this follows the focus. */
export function useRoom(want: Room['want'] = 'small') {
  useFocusEffect(useCallback(() => {
    setRoom({ want, open: false });
    return () => setRoom(null);
  }, [want]));
}
/** The sidebar of a page that asked for all of the room: whether it is open there, and the way to change that. */
export function useRoomSide() {
  const open = !!useSyncExternalStore(subscribe, now, none)?.open;
  return { open, flip: () => { if (room) setRoom({ ...room, open: !room.open }); } };
}

/** True where a sidebar stands beside the page, small or wide: what it holds need not be said twice. */
export function useSideShown() {
  const asked = useSyncExternalStore(subscribe, now, none), wide = useWindowDimensions().width >= 900;
  return Platform.OS === 'web' && wide && !(asked?.want === 'all' && !asked.open);
}

export function useSide() {
  const [small, setSmall] = useState(false), asked = useSyncExternalStore(subscribe, now, none);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice is only known in the browser
    try { if (globalThis.localStorage?.getItem(KEY) === 'icons') setSmall(true); } catch { /* full width */ }
  }, []);
  const flip = () => {
    if (room) { setRoom({ ...room, open: !room.open }); return; }
    setSmall((was) => {
      try { if (was) globalThis.localStorage?.removeItem(KEY); else globalThis.localStorage?.setItem(KEY, 'icons'); } catch { /* kept until the page is closed */ }
      return !was;
    });
  };
  const all = asked?.want === 'all';
  return {
    small: asked ? !all && !asked.open : small,
    /** Put away: only on a page that asked for all of the room. */
    away: all && !asked.open,
    /** The page has a bar of its own. */
    bare: all,
    flip,
  };
}
