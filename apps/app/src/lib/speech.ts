// Speak to write. On the web this uses the browser's own speech recognition, where the browser has
// one. The words go into the text box as they are heard; the person always reads and changes the
// text before saving. In some browsers the sound is sent to the browser maker's servers to be turned
// into text: the composer says so the first time the microphone is used.
//
// iOS and Android: not built. It needs a native speech module (for example expo-speech-recognition),
// the microphone and speech permissions in app.json, and a new store build. Until then `supported`
// is false there and the button is not shown.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

type Result = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};
type Maker = new () => Recognition;

function maker(): Maker | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const WHY: Record<string, string> = {
  'not-allowed': 'The browser did not let us use the microphone. Allow it for this page and try again.',
  'service-not-allowed': 'Speech to text is switched off in this browser.',
  'audio-capture': 'No microphone was found.',
  network: 'Speech to text needs a connection in this browser. Check it and try again.',
  'language-not-supported': 'This browser cannot turn that language into text.',
};

const never = () => () => {};

/** `onText` gets everything heard since `start`, again and again as more words arrive. */
export function useDictation(onText: (heard: string) => void) {
  // Found after the first paint, so the page built ahead of time and the browser agree.
  const supported = useSyncExternalStore(never, () => !!maker(), () => false);
  const [recording, setRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const tell = useRef(onText);
  useEffect(() => { tell.current = onText; });

  useEffect(() => () => rec.current?.abort(), []);

  const stop = () => rec.current?.stop();
  const start = () => {
    const Make = maker();
    if (!Make || rec.current) return;
    const r = new Make();
    r.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let heard = '';
      for (let i = 0; i < e.results.length; i++) heard += e.results[i][0].transcript;
      tell.current(heard.replace(/\s+/g, ' ').trim());
    };
    r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') setProblem(WHY[e.error] ?? 'Speech to text stopped. Try again, or type instead.'); };
    r.onend = () => { rec.current = null; setRecording(false); };
    try { r.start(); rec.current = r; setRecording(true); setProblem(null); }
    catch { setProblem('Speech to text could not start. Try again, or type instead.'); }
  };
  return { supported, recording, problem, start, stop };
}
