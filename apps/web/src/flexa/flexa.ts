// Flexa, drawn as an SVG string so the page, the emails and anything later can use the same drawing.
// Who he is and how he behaves: see README.md in this folder. His moods are styled in flexa.css.
export const FLEXA = { barrel: '#ff5a1f', wood: '#f5cfae', point: '#14161a', band: '#d8d4c8', eraser: '#ff9d8a', cheek: '#ffb199', ink: '#14161a' };
export const FLEXA_VIEWBOX = '0 0 120 132';
export type FlexaStill = 'happy' | 'joy' | 'shy';

/**
 * The inside of Flexa's <svg viewBox="0 0 120 132">.
 * With no argument every face part is present and flexa.css shows the right ones for his mood.
 * With `still`, only one expression is drawn: for pictures where no stylesheet runs (emails).
 *
 * Kept deliberately simple: five flat shapes for the body, two dots and a line for the face.
 */
export function flexaSvg(still?: FlexaStill): string {
  const C = FLEXA, show = (...m: FlexaStill[]) => !still || m.includes(still);
  const armL = still === 'joy' ? 'M25 60q-10 -2 -12 -12' : 'M25 62q-9 2 -11 10';
  const armR = still ? 'M95 60q10 -2 12 -12' : 'M95 62q9 2 11 10';
  return `
  <ellipse class="fx-shadow" cx="60" cy="128.5" rx="20" ry="3" fill="${C.ink}" opacity=".14"/>
  <path class="fx-line" d="M18 127q7 -7 14 0t14 0t14 0t14 0t14 0t14 0" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" pathLength="100"${still ? ' opacity="0"' : ''}/>
  <g class="fx-body">
    <path class="fx-arm fx-arm-l" d="${armL}" fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <path class="fx-arm fx-arm-r" d="${armR}" fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <path d="M24 82q36 13 72 0l-27 31q-9 7 -18 0z" fill="${C.wood}"/>
    <path d="M51 113q9 7 18 0l-9 13z" fill="${C.point}"/>
    <path class="fx-eraser" d="M24 30v-8a20 20 0 0 1 20 -20h32a20 20 0 0 1 20 20v8z" fill="${C.eraser}"/>
    <path d="M24 30h72v52q-36 13 -72 0z" fill="${C.barrel}"/>
    <rect x="21" y="25" width="78" height="10" rx="5" fill="${C.band}"/>
    <g class="f-cheeks"><circle cx="33" cy="68" r="6" fill="${C.cheek}"/><circle cx="87" cy="68" r="6" fill="${C.cheek}"/></g>
    ${show('happy', 'joy') ? `<g class="f-open"><g class="f-pupils"><circle cx="44" cy="57" r="5.6" fill="${C.ink}"/><circle cx="76" cy="57" r="5.6" fill="${C.ink}"/><circle cx="45.8" cy="55" r="1.9" fill="#fff"/><circle cx="77.8" cy="55" r="1.9" fill="#fff"/></g></g>` : ''}
    ${show('shy') ? `<path class="f-shut" d="M38 58q6 5 12 0M70 58q6 5 12 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round"/>` : ''}
    ${show('happy', 'shy') ? `<path class="f-m f-smile" d="M53 67q7 6.5 14 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` : ''}
    ${!still ? `<g class="f-dizzy"><path d="M44 57m-6 0a6 6 0 1 1 6 6 4 4 0 1 1 4-4 2 2 0 1 1-2-2"/><path d="M76 57m-6 0a6 6 0 1 1 6 6 4 4 0 1 1 4-4 2 2 0 1 1-2-2"/></g>
    <path class="f-m f-wavy" d="M50 69q2.5-4 5 0t5 0 5 0 5 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round"/>` : ''}
    ${show('joy') ? `<g class="f-m f-grin"><path d="M51 65h18a9 9 0 0 1-18 0z" fill="${C.ink}"/><path d="M55 71q5-3.5 10 0-5 4-10 0z" fill="#ff8a8a"/></g>` : ''}
  </g>`;
}
