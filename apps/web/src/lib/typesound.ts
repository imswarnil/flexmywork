// Typing sounds, synthesised with Web Audio (no audio files): very quiet soft taps, closer to a
// phone's haptic tick than a typewriter. Every key has its own voice:
// its pitch and its place between the left and right speaker follow where the key sits on the
// keyboard, so "a" never sounds like "p". The visitor can switch sound off; the choice is remembered.
// Browsers only allow sound after a click or a key press, so call unlock() from one.
const STORE = 'fmw-sound';
let ctx: AudioContext | null = null;
let wanted = true;
try { wanted = localStorage.getItem(STORE) !== 'off'; } catch { /* private mode: stay on for this visit */ }

export const isOn = () => wanted;
export function setSound(on: boolean) {
  wanted = on;
  try { localStorage.setItem(STORE, on ? 'on' : 'off'); } catch { /* not saved */ }
  if (on) unlock();
}
export function unlock() {
  if (!wanted) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* no audio available */ }
}
export const soundOn = () => wanted && !!ctx && ctx.state === 'running';

function noise(seconds: number) {
  const c = ctx!;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

const ROWS = ['1234567890-=', 'qwertyuiop[]', "asdfghjkl;'", 'zxcvbnm,./'];
/** The voice of one key: click pitch, thump pitch and left-to-right position. Always the same for the same key. */
function voice(ch: string) {
  const k = ch.toLowerCase();
  let row = ROWS.findIndex((r) => r.includes(k));
  let col = row < 0 ? 0 : ROWS[row].indexOf(k);
  if (row < 0) { const n = k.codePointAt(0) ?? 0; row = n % 4; col = n % 11; } // any other character still gets a fixed voice
  return { click: 1750 + col * 145 + (3 - row) * 230, thump: 172 - row * 16 + (col % 4) * 5, pan: Math.max(-0.7, Math.min(0.7, (col - 5) / 7)) };
}

// How loud everything is. Kept very low: the sound should be felt more than heard.
const LEVEL = 0.22;

/** A soft tap, like a phone's haptic tick: a short low thud with only a trace of click on top. */
function strike(click: number, thump: number, pan: number, gain: number, length = 0.018) {
  const c = ctx!, t = c.currentTime, v = gain * LEVEL;
  const out = c.createStereoPanner(); out.pan.value = pan * 0.5; out.connect(c.destination);
  const o = c.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(thump, t); o.frequency.exponentialRampToValueAtTime(thump * 0.55, t + 0.03);
  const og = c.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(v, t + 0.003); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  o.connect(og).connect(out); o.start(t); o.stop(t + 0.05);
  const n = noise(length);
  const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = click * 0.5; soft.Q.value = 0.5;
  const g = c.createGain(); g.gain.value = v * 0.3;
  n.connect(soft).connect(g).connect(out); n.start(t);
  // on phones that support it, a real tap as well
  try { navigator.vibrate?.(6); } catch { /* not available */ }
}

/**
 * One key. Pass the character (or a key name such as "Enter", "Backspace", " ") to hear that key's
 * own voice. `true` is the dull knock of a wrong key; nothing at all is a key at random.
 */
export function key(what: string | boolean = false) {
  if (!soundOn()) return;
  if (what === true) return strike(700, 110, 0, 0.35);
  if (what === false) return strike(2300 + Math.random() * 1100, 150, 0, 0.5);
  if (what === 'Enter') return ding();
  if (what === ' ' || what === 'Spacebar') return strike(520, 92, 0, 0.6, 0.03); // the long bar: lower and longer
  if (what === 'Backspace' || what === 'Delete') return strike(980, 128, 0.5, 0.38);
  if (what === 'Tab') return strike(1200, 118, -0.6, 0.4);
  if (what.length !== 1) return; // arrows, shift and the rest are silent
  const v = voice(what);
  strike(v.click, v.thump, v.pan, what !== what.toLowerCase() ? 0.62 : 0.5); // capitals land harder
}

/** The bell at the end of a line. */
export function ding() {
  if (!soundOn()) return;
  const c = ctx!, t = c.currentTime;
  [2093, 3140].forEach((f, i) => {
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = c.createGain(); g.gain.setValueAtTime(i ? 0.008 : 0.025, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.5);
  });
}

/**
 * Sound for every text box on the page: each key pressed plays its own voice. An element marked
 * data-own-sound plays its own sounds and is left alone.
 */
export function listen() {
  document.addEventListener('keydown', (e) => {
    if (!wanted || e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target as HTMLElement | null;
    if (!el || !el.matches('input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable="true"]') || el.closest('[data-own-sound]')) return;
    unlock();
    key(e.key);
  });
}
