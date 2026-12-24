// Typewriter sounds, synthesised with Web Audio (no audio files).
// Browsers only allow sound after the visitor has clicked or pressed a key, so call unlock() from one.
let ctx: AudioContext | null = null;

export function unlock() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* no audio available */ }
}
export const soundOn = () => !!ctx && ctx.state === 'running';

function noise(seconds: number) {
  const c = ctx!;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

/** One key: the sharp click of the type bar plus the thump of it hitting the platen. */
export function key(dull = false) {
  if (!soundOn()) return;
  const c = ctx!, t = c.currentTime;
  const click = noise(0.045);
  const band = c.createBiquadFilter();
  band.type = 'bandpass'; band.frequency.value = dull ? 700 : 2300 + Math.random() * 1100; band.Q.value = 1.1;
  const g = c.createGain(); g.gain.value = dull ? 0.35 : 0.55;
  click.connect(band).connect(g).connect(c.destination);
  click.start(t);

  const thump = c.createOscillator(); thump.type = 'triangle';
  thump.frequency.setValueAtTime(150, t); thump.frequency.exponentialRampToValueAtTime(60, t + 0.06);
  const tg = c.createGain(); tg.gain.setValueAtTime(0.32, t); tg.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  thump.connect(tg).connect(c.destination);
  thump.start(t); thump.stop(t + 0.08);
}

/** The bell at the end of a line. */
export function ding() {
  if (!soundOn()) return;
  const c = ctx!, t = c.currentTime;
  [2093, 3140].forEach((f, i) => {
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = c.createGain(); g.gain.setValueAtTime(i ? 0.05 : 0.14, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.95);
  });
}

/** The carriage sliding back. */
export function carriage() {
  if (!soundOn()) return;
  const c = ctx!, t = c.currentTime;
  const n = noise(0.28);
  const lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.Q.value = 0.8;
  lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.26);
  const g = c.createGain(); g.gain.value = 0.22;
  n.connect(lp).connect(g).connect(c.destination); n.start(t);
}
