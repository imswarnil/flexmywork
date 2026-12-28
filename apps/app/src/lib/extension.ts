// Talking to our browser extension (apps/extension), when it is there. It listens on this page and answers; nothing is
// sent anywhere else, and only to this very page's address.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

type Said = { from?: string; kind?: string; ok?: boolean; version?: string; state?: string; filled?: number; left?: number };
/** How it went on the company's page, in numbers: `press` means that the person has to press the extension's button there. */
export type Report = { state: 'press' | 'filled'; filled: number; left: number };
const OLDEST = [1, 1];   // before this one it opened many forms and filled in nothing
let minor = 0;           // of the one that answered: 1.3 also takes where the person works now
export const takesWork = () => minor >= 1003;
const browser = Platform.OS === 'web' && typeof window !== 'undefined';
const tell = (data: object) => window.postMessage({ to: 'fmw-extension', ...data }, window.location.origin);
function hear(fn: (m: Said) => void) {
  const on = (e: MessageEvent) => { if (e.source === window && e.origin === window.location.origin && (e.data as Said)?.from === 'fmw-extension') fn(e.data as Said); };
  window.addEventListener('message', on);
  return () => window.removeEventListener('message', on);
}

/** Is it here? Asked when the screen opens, and again when the person comes back to it: they may just have added it. */
export function useExtension(): 'no' | 'old' | 'yes' {
  const [here, setHere] = useState<'no' | 'old' | 'yes'>('no');
  useEffect(() => {
    if (!browser) return;
    const stop = hear((m) => { if (m.kind !== 'here') return; const [a = 0, b = 0] = String(m.version).split('.').map(Number); minor = a * 1000 + b; setHere(a > OLDEST[0] || (a === OLDEST[0] && b >= OLDEST[1]) ? 'yes' : 'old'); });
    const ask = () => tell({ kind: 'hello' });
    ask(); window.addEventListener('focus', ask);
    return () => { stop(); window.removeEventListener('focus', ask); };
  }, []);
  return here;
}
/** What the extension last said about the form it was given. */
export function useReport(): Report | null {
  const [report, setReport] = useState<Report | null>(null);
  useEffect(() => (browser ? hear((m) => { if (m.kind === 'report' && (m.state === 'press' || m.state === 'filled')) setReport({ state: m.state, filled: Number(m.filled) || 0, left: Number(m.left) || 0 }); }) : undefined), []);
  return report;
}
/** Hands over one application. False when it was not taken, and then the app shows its own list to copy from. */
export function handOver(packet: object): Promise<boolean> {
  if (!browser) return Promise.resolve(false);
  return new Promise((resolve) => {
    const end = (ok: boolean) => { clearTimeout(timer); stop(); resolve(ok); };
    const timer = setTimeout(() => end(false), 8000), stop = hear((m) => { if (m.kind === 'answer') end(m.ok === true); });
    tell({ kind: 'packet', packet });
  });
}
