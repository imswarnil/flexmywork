// How the sidebar stands: with words, or only pictures. Remembered on this device. A page that needs the
// room (an open resume) asks for the small one with `useRoom`: the person can still open it there, and what
// they chose for every other page is neither changed nor forgotten.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

const KEY = 'fmw-side';

// While a page has asked for room: whether the sidebar is small there. `null` when no page is asking.
let room: boolean | null = null;
const listeners = new Set<() => void>();
const setRoom = (next: boolean | null) => { room = next; listeners.forEach((fn) => fn()); };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** Makes the sidebar small for as long as the page that calls this is in front. The tabs keep a page that was left, so this follows the focus. */
export function useRoom() {
  useFocusEffect(useCallback(() => {
    setRoom(true);
    return () => setRoom(null);
  }, []));
}

export function useSide() {
  const [small, setSmall] = useState(false), asked = useSyncExternalStore(subscribe, () => room, () => null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice is only known in the browser
    try { if (globalThis.localStorage?.getItem(KEY) === 'icons') setSmall(true); } catch { /* full width */ }
  }, []);
  const flip = () => {
    if (room !== null) { setRoom(!room); return; }
    setSmall((was) => {
      try { if (was) globalThis.localStorage?.removeItem(KEY); else globalThis.localStorage?.setItem(KEY, 'icons'); } catch { /* kept until the page is closed */ }
      return !was;
    });
  };
  return { small: asked ?? small, flip };
}
