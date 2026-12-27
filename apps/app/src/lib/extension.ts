// Talking to our browser extension (apps/extension), when it is there. It listens on this page and answers; nothing is
// sent anywhere else, and only to this very page's address.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

type Said = { from?: string; kind?: string; ok?: boolean };
const browser = Platform.OS === 'web' && typeof window !== 'undefined';
const tell = (data: object) => window.postMessage({ to: 'fmw-extension', ...data }, window.location.origin);
function hear(fn: (m: Said) => void) {
  const on = (e: MessageEvent) => { if (e.source === window && e.origin === window.location.origin && (e.data as Said)?.from === 'fmw-extension') fn(e.data as Said); };
  window.addEventListener('message', on);
  return () => window.removeEventListener('message', on);
}

/** Is it here? Asked when the screen opens. */
export function useExtension(): boolean {
  const [here, setHere] = useState(false);
  useEffect(() => {
    if (!browser) return;
    const stop = hear((m) => { if (m.kind === 'here') setHere(true); });
    tell({ kind: 'hello' });
    return stop;
  }, []);
  return here;
}
/** Hands over one application. False when it was not taken, and then the app shows its own list to copy from. */
export function handOver(packet: object): Promise<boolean> {
  if (!browser) return Promise.resolve(false);
  return new Promise((resolve) => {
    const end = (ok: boolean) => { clearTimeout(timer); stop(); resolve(ok); };
    const timer = setTimeout(() => end(false), 4000), stop = hear((m) => { if (m.kind === 'answer') end(m.ok === true); });
    tell({ kind: 'packet', packet });
  });
}
