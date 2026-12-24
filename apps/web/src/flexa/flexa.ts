// Flexa, drawn as an SVG string so the page, the emails and anything later can use the same drawing.
// Who she is and how she behaves: see README.md in this folder. Her moods are styled in flexa.css.
export const FLEXA = { barrel: '#ff5a1f', wood: '#f5cfae', point: '#14161a', band: '#d8d4c8', eraser: '#ff9d8a', cheek: '#ffb199', ink: '#14161a' };
export const FLEXA_VIEWBOX = '0 0 120 156';
export type FlexaStill = 'happy' | 'joy' | 'shy';

/**
 * The inside of Flexa's <svg viewBox="0 0 120 156">.
 * With no argument every face part is present and flexa.css shows the right ones for her mood.
 * With `still`, only one expression is drawn: for pictures where no stylesheet runs (emails).
 */
export function flexaSvg(still?: FlexaStill): string {
  const C = FLEXA, show = (...m: FlexaStill[]) => !still || m.includes(still);
  const armL = still === 'joy' ? 'M20 70q-14 -4 -16 -20' : 'M20 72q-13 3 -15 16';
  const armR = still ? 'M100 70q14 -4 16 -20' : 'M100 72q13 3 15 16';
  return `
  <ellipse class="fx-shadow" cx="60" cy="152.5" rx="24" ry="3.5" fill="${C.ink}" opacity=".14"/>
  <path class="fx-line" d="M14 151q7 -7 14 0t14 0t14 0t14 0t14 0t14 0" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" pathLength="100"${still ? ' opacity="0"' : ''}/>
  <g class="fx-body">
    <path class="fx-arm fx-arm-l" d="${armL}" fill="none" stroke="${C.ink}" stroke-width="5.5" stroke-linecap="round"/>
    <path class="fx-arm fx-arm-r" d="${armR}" fill="none" stroke="${C.ink}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M20 96h80l-27 42q-13 9 -26 0z" fill="${C.wood}"/>
    <path d="M47 138q13 9 26 0l-13 14z" fill="${C.point}"/>
    <path d="M18 34h84v62q-10.5 9 -21 0q-10.5 9 -21 0q-10.5 9 -21 0q-10.5 9 -21 0z" fill="${C.barrel}"/>
    <path d="M18 34h12v64q-6 4 -12 -2z" fill="#fff" opacity=".18"/>
    <path class="fx-eraser" d="M22 26v-10a14 14 0 0 1 14 -14h48a14 14 0 0 1 14 14v10z" fill="${C.eraser}"/>
    <rect x="16" y="22" width="88" height="16" rx="4" fill="${C.band}"/><path d="M16 27.5h88M16 33h88" stroke="${C.ink}" stroke-width="1.4" opacity=".2"/>
    <g transform="translate(0 4)">
      ${show('happy', 'joy', 'shy') ? `<g class="f-cheeks"><circle cx="30" cy="74" r="7.5" fill="${C.cheek}"/><circle cx="90" cy="74" r="7.5" fill="${C.cheek}"/></g>` : ''}
      ${show('happy', 'joy') ? `<g class="f-open"><ellipse cx="42" cy="54" rx="9" ry="11" fill="#fff"/><ellipse cx="78" cy="54" rx="9" ry="11" fill="#fff"/><g class="f-pupils"><circle cx="42" cy="55" r="4.6" fill="${C.ink}"/><circle cx="78" cy="55" r="4.6" fill="${C.ink}"/><circle cx="43.6" cy="53" r="1.5" fill="#fff"/><circle cx="79.6" cy="53" r="1.5" fill="#fff"/></g></g>` : ''}
      ${show('shy') ? `<path class="f-shut" d="M33 56q9 7 18 0M69 56q9 7 18 0" fill="none" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>` : ''}
      ${show('happy', 'shy') ? `<path class="f-m f-smile" d="M44 74q16 12 32 0" fill="none" stroke="${C.ink}" stroke-width="4.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` : ''}
      ${!still ? `<g class="f-dizzy"><path d="M42 54m-8 0a8 8 0 1 1 8 8 5.5 5.5 0 1 1 5.5-5.5 3 3 0 1 1-3-3"/><path d="M78 54m-8 0a8 8 0 1 1 8 8 5.5 5.5 0 1 1 5.5-5.5 3 3 0 1 1-3-3"/></g>
      <path class="f-m f-wavy" d="M42 78q4.5-6 9 0t9 0 9 0 9 0" fill="none" stroke="${C.ink}" stroke-width="4.5" stroke-linecap="round"/>` : ''}
      ${show('joy') ? `<g class="f-m f-grin"><path d="M40 70h40a20 20 0 0 1-40 0z" fill="${C.ink}"/><path d="M49 84q11-7 22 0-11 8-22 0z" fill="#ff8a8a"/></g>` : ''}
    </g>
  </g>`;
}
