// Reads a line aloud, with the browser's own speech. Only a voice that lives on the person's device is used: some browsers
// also offer voices that send the words to a server, and those are never picked. Without a voice of its own `supported` is
// false, nothing is said, and the words on the page are enough. Phones: not built yet, the same as lib/speech.ts.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

const speech = () => (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);
/** An English voice on this device, the person's own kind of English first. */
function voice() {
  const mine = (speech()?.getVoices() ?? []).filter((v) => v.localService && /^en\b/i.test(v.lang)), want = (navigator.language || 'en-US').replace('_', '-').toLowerCase();
  const same = mine.filter((v) => v.lang.replace('_', '-').toLowerCase() === want);
  return same.find((v) => v.default) ?? same[0] ?? mine.find((v) => v.default) ?? mine[0] ?? null;
}
// The list of voices often arrives a moment after the page.
const onVoices = (told: () => void) => { const s = speech(); s?.addEventListener?.('voiceschanged', told); return () => s?.removeEventListener?.('voiceschanged', told); };

export function useVoice() {
  const supported = useSyncExternalStore(onVoices, () => !!voice(), () => false);
  const [speaking, setSpeaking] = useState(false);
  const hush = useCallback(() => { speech()?.cancel(); setSpeaking(false); }, []);
  const say = useCallback((text: string) => {
    const s = speech(), v = s && voice();
    if (!s || !v) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.lang = v.lang; u.rate = 0.98;
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    s.speak(u);
  }, []);
  useEffect(() => () => { speech()?.cancel(); }, []);
  return { supported, speaking, say, hush };
}
