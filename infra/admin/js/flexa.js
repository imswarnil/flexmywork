// Flexa, the product's character, for the console. Who he is and how he may be used: apps/web/src/flexa/README.md.
// The drawing is the one in apps/web/src/flexa/flexa.ts, kept here as well because this console is plain
// files with no build step. If he is redrawn there, redraw him here. Never recolour or stretch him.
// He shows where nothing else is happening: the signed-out screen, a page that is loading, an empty list.
const C = { paper: '#fffdf8', fold: '#ff5a1f', rule: '#d9d3c4', ink: '#14161a' };
const FACE = {
  happy: `<g class="fx-eyes"><circle cx="44" cy="57" r="5.6" fill="${C.ink}"/><circle cx="76" cy="57" r="5.6" fill="${C.ink}"/><circle cx="45.8" cy="55" r="1.9" fill="#fff"/><circle cx="77.8" cy="55" r="1.9" fill="#fff"/></g><path d="M53 67q7 6.5 14 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round"/>`,
  shy: `<path d="M38 58q6 5 12 0M70 58q6 5 12 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round"/><path d="M53 67q7 6.5 14 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round"/>`,
  write: `<g class="fx-eyes"><circle cx="44" cy="57" r="5.6" fill="${C.ink}"/><circle cx="76" cy="57" r="5.6" fill="${C.ink}"/><circle cx="45.8" cy="55" r="1.9" fill="#fff"/><circle cx="77.8" cy="55" r="1.9" fill="#fff"/></g><path d="M51 65h18a9 9 0 0 1-18 0z" fill="${C.ink}"/><path d="M55 71q5-3.5 10 0-5 4-10 0z" fill="#ff8a8a"/>`,
};
const LINE = `<path class="fx-line" d="M18 127q7 -7 14 0t14 0t14 0t14 0t14 0t14 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" pathLength="100"/>`;   // the line of ink he leaves while he writes
const draw = (mood) => `<svg viewBox="0 0 120 132" aria-hidden="true" focusable="false">
  <ellipse class="fx-shadow" cx="60" cy="118" rx="26" ry="3.5" fill="${C.ink}" opacity=".14"/>${mood === 'write' ? LINE : ''}
  <g class="fx-body">
    <path class="fx-arm" d="${mood === 'write' ? 'M22 62q-10 -2 -12 -12' : 'M22 64q-9 2 -11 10'}" fill="none" stroke="var(--fx-limb, ${C.ink})" stroke-width="5" stroke-linecap="round"/>
    <path class="fx-arm fx-wave" d="M98 62q10 -2 12 -12" fill="none" stroke="var(--fx-limb, ${C.ink})" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="47" cy="111" rx="9" ry="5" fill="${C.ink}"/><ellipse cx="73" cy="111" rx="9" ry="5" fill="${C.ink}"/>
    <path d="M32 20h46l20 20v58a10 10 0 0 1 -10 10h-56a10 10 0 0 1 -10 -10v-68a10 10 0 0 1 10 -10z" fill="${C.paper}" stroke="${C.ink}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M36 86h30M36 95h44" stroke="${C.rule}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M78 20v12a8 8 0 0 0 8 8h12z" fill="${C.fold}" stroke="${C.ink}" stroke-width="3.2" stroke-linejoin="round"/>
    ${FACE[mood] || FACE.happy}
  </g></svg>`;
/** Flexa as an element. mood: 'happy' (eyes open), 'shy' (eyes closed) or 'write' (he writes a line: something is loading). px is his width; his box is 120 by 132. */
export function flexa(mood = 'happy', px = 72) {
  const el = document.createElement('span');
  el.className = 'flexa'; el.dataset.mood = mood; el.style.setProperty('--fx', px + 'px');
  el.innerHTML = draw(mood);   // our own drawing, no words from anyone
  return el;
}
