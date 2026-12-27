// Flexa's drawing: the same shapes as apps/web/src/flexa/flexa.ts (the one source of how he looks;
// read apps/web/src/flexa/README.md before changing him, and change both). The inside of an
// <svg viewBox="0 0 120 132">; every face part is present and src/flexa.css shows the ones for his mood.
const C = { paper: '#fffdf8', fold: '#ff5a1f', rule: '#d9d3c4', ink: '#14161a' };
export const FLEXA_VIEWBOX = '0 0 120 132';
export const FLEXA_SVG = `
  <ellipse class="fx-shadow" cx="60" cy="118" rx="26" ry="3.5" fill="${C.ink}" opacity=".14"/>
  <path class="fx-line" d="M18 127q7 -7 14 0t14 0t14 0t14 0t14 0t14 0" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" pathLength="100"/>
  <g class="fx-body">
    <path class="fx-arm fx-arm-l" d="M22 64q-9 2 -11 10" fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <path class="fx-arm fx-arm-r" d="M98 64q9 2 11 10" fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="47" cy="111" rx="9" ry="5" fill="${C.ink}"/><ellipse cx="73" cy="111" rx="9" ry="5" fill="${C.ink}"/>
    <path d="M32 20h46l20 20v58a10 10 0 0 1 -10 10h-56a10 10 0 0 1 -10 -10v-68a10 10 0 0 1 10 -10z" fill="${C.paper}" stroke="${C.ink}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M36 86h30M36 95h44" stroke="${C.rule}" stroke-width="3.4" stroke-linecap="round"/>
    <path class="fx-eraser" d="M78 20v12a8 8 0 0 0 8 8h12z" fill="${C.fold}" stroke="${C.ink}" stroke-width="3.2" stroke-linejoin="round"/>
    <g class="f-open"><g class="f-pupils"><circle cx="44" cy="57" r="5.6" fill="${C.ink}"/><circle cx="76" cy="57" r="5.6" fill="${C.ink}"/><circle cx="45.8" cy="55" r="1.9" fill="#fff"/><circle cx="77.8" cy="55" r="1.9" fill="#fff"/></g></g>
    <path class="f-shut" d="M38 58q6 5 12 0M70 58q6 5 12 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round"/>
    <g class="f-mouth">
    <path class="f-m f-smile" d="M53 67q7 6.5 14 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <g class="f-dizzy"><path d="M44 57m-6 0a6 6 0 1 1 6 6 4 4 0 1 1 4-4 2 2 0 1 1-2-2"/><path d="M76 57m-6 0a6 6 0 1 1 6 6 4 4 0 1 1 4-4 2 2 0 1 1-2-2"/></g>
    <path class="f-m f-wavy" d="M50 69q2.5-4 5 0t5 0 5 0 5 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round"/>
    <g class="f-m f-grin"><path d="M51 65h18a9 9 0 0 1-18 0z" fill="${C.ink}"/><path d="M55 71q5-3.5 10 0-5 4-10 0z" fill="#ff8a8a"/></g>
    </g>
  </g>`;
export type FlexaMood = 'idle' | 'happy' | 'joy' | 'shy' | 'dance' | 'talk' | 'listen';
