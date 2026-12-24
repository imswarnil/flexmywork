// Flat 2D characters drawn as SVG strings: used by the street scene on the page and by the email art
// (scripts/email-art.mjs), so both look like the same world.
export const INK = '#14161a', OR = '#ff5a1f', TEAL = '#1fa59c', SUN = '#f2b705', PAPER = '#fffdf8';
export const SKIN = ['#f5cfae', '#e0a878', '#b0774c', '#7d4e2f'];
export type Who = {
  shirt: string; skin: string; hair?: string; pants?: string; shoes?: string; tall?: number; flip?: boolean;
  style?: 'short' | 'long' | 'bob' | 'bun' | 'curly' | 'cap'; glasses?: boolean; beard?: boolean; headphones?: boolean;
  left?: 'down' | 'coffee' | 'bag' | 'desk' | 'book'; right?: 'down' | 'paper' | 'phone' | 'wave' | 'desk' | 'book'; chair?: boolean;
};

export const arm = (d: string, c: string) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`;
export const hand = (x: number, y: number, c: string) => `<circle cx="${x}" cy="${y}" r="5.6" fill="${c}"/>`;
export const sheet = `<rect width="24" height="30" rx="2.5" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/><path d="M5 7h9M5 12.5h14M5 17.5h14M5 22.5h9" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity=".4"/><rect x="5" y="5.5" width="5" height="3" rx="1.5" fill="${OR}"/>`;

// head, neck, torso and arms. Origin: the bottom centre of the torso.
export const upper = (o: Who) => {
  const hair = o.hair ?? INK, st = o.style ?? 'short';
  const fringe = `<path d="M-16 -90a16 17 0 0 1 32 0c-3 -6 -8 -9 -13 -9c-6 4 -13 5 -19 9z" fill="${hair}"/>`;
  const behind =
    (o.chair ? `<rect x="-31" y="-74" width="62" height="70" rx="16" fill="#2c3038"/>` : '') +
    (st === 'long' ? `<rect x="-19" y="-106" width="38" height="52" rx="17" fill="${hair}"/>` : '') +
    (st === 'bob' ? `<rect x="-19" y="-106" width="38" height="36" rx="16" fill="${hair}"/>` : '') +
    (st === 'bun' ? `<circle cx="0" cy="-110" r="8.5" fill="${hair}"/>` : '');
  const top =
    st === 'curly' ? [[-13, -98], [-6, -105], [4, -106], [12, -100], [-16, -91], [16, -91]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5" fill="${hair}"/>`).join('')
    : st === 'cap' ? `<path d="M-16 -92a16 15 0 0 1 32 0z" fill="${TEAL}"/><rect x="-2" y="-96" width="27" height="5.5" rx="2.75" fill="#168a82"/>`
    : fringe;
  const L = o.left ?? 'down', R = o.right ?? 'down';
  const left =
    L === 'coffee' ? arm('M-21 -56l-6 20l12 -3', o.shirt) + `<path d="M-22 -56h13l-1.6 17h-9.8z" fill="${PAPER}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><rect x="-23" y="-59" width="15" height="4" rx="2" fill="${INK}"/><rect x="-21.4" y="-50" width="11.8" height="6" fill="${OR}"/>` + hand(-15, -40, o.skin)
    : L === 'bag' ? `<path d="M-30 -14v-5a6 6 0 0 1 12 0v5" fill="none" stroke="${INK}" stroke-width="2.2"/><rect x="-37" y="-14" width="26" height="27" rx="4" fill="${SUN}"/><rect x="-37" y="-14" width="26" height="6" rx="3" fill="#d39e04"/>` + arm('M-21 -56q-5 20 -3 36', o.shirt) + hand(-24, -16, o.skin)
    : L === 'desk' ? arm('M-21 -56q-9 20 3 32', o.shirt)
    : L === 'book' ? arm('M-21 -56q-11 16 -2 30', o.shirt)
    : arm('M-21 -56q-5 20 -3 36', o.shirt) + hand(-24, -15, o.skin);
  const right =
    R === 'paper' ? arm('M21 -56l6 22l-14 8', o.shirt) + `<g transform="translate(-7 -52) rotate(-5)">${sheet}</g>` + hand(12, -25, o.skin)
    : R === 'phone' ? arm('M21 -56l6 20l-12 -5', o.shirt) + `<rect x="8" y="-60" width="11" height="19" rx="3" fill="${INK}"/><rect x="10" y="-57" width="7" height="11" rx="1.5" fill="${TEAL}"/>` + hand(15, -41, o.skin)
    : R === 'wave' ? arm('M21 -56l13 -12l4 -22', o.shirt) + hand(38, -93, o.skin)
    : R === 'desk' ? arm('M21 -56q9 20 -3 32', o.shirt)
    : R === 'book' ? arm('M21 -56q11 16 2 30', o.shirt)
    : arm('M21 -56q5 20 3 36', o.shirt) + hand(24, -15, o.skin);
  return `${behind}
    <path d="M-21 -52q0 -14 13 -14h16q13 0 13 14v46q0 6 -6 6h-30q-6 0 -6 -6z" fill="${o.shirt}"/>
    <path d="M-8 -66l8 10l8 -10z" fill="${o.skin}"/>
    <rect x="-5" y="-78" width="10" height="14" fill="${o.skin}"/><rect x="-5" y="-73" width="10" height="5" fill="${INK}" opacity=".14"/>
    <ellipse cx="0" cy="-88" rx="15" ry="16" fill="${o.skin}"/>
    <circle cx="-9.5" cy="-82" r="2.8" fill="${OR}" opacity=".28"/><circle cx="9.5" cy="-82" r="2.8" fill="${OR}" opacity=".28"/>
    ${o.beard ? `<path d="M-14 -86q0 15 14 15q14 0 14 -15q-6 7 -14 7q-8 0 -14 -7z" fill="${hair}"/>` : ''}
    <circle cx="-5.5" cy="-87" r="1.8" fill="${INK}"/><circle cx="5.5" cy="-87" r="1.8" fill="${INK}"/>
    <path d="M-4 -80.5q4 3.4 8 0" fill="none" stroke="${o.beard ? PAPER : INK}" stroke-width="1.7" stroke-linecap="round"/>
    ${o.glasses ? `<g fill="none" stroke="${INK}" stroke-width="1.4"><circle cx="-5.5" cy="-87" r="4.6"/><circle cx="5.5" cy="-87" r="4.6"/><path d="M-0.9 -87h1.8"/></g>` : ''}
    ${top}
    ${o.headphones ? `<path d="M-17 -88a17 18 0 0 1 34 0" fill="none" stroke="${INK}" stroke-width="3.2"/><rect x="-21" y="-93" width="7" height="13" rx="3.5" fill="${OR}"/><rect x="14" y="-93" width="7" height="13" rx="3.5" fill="${OR}"/>` : ''}
    ${left}${right}`;
};

// someone standing, feet at (x, 0)
export const stand = (x: number, o: Who) => {
  const k = o.tall ?? 1, f = o.flip ? -1 : 1, pants = o.pants ?? '#2c3038', shoes = o.shoes ?? PAPER;
  return `<g transform="translate(${x} 0) scale(${f * k} ${k})">
    <ellipse cx="0" cy="1" rx="31" ry="4.5" fill="${INK}" opacity=".14"/>
    <path d="M-9 -66V-10M9 -66V-10" stroke="${pants}" stroke-width="15" stroke-linecap="round"/>
    <rect x="-24" y="-9" width="23" height="9" rx="4.5" fill="${shoes}"/><rect x="1" y="-9" width="23" height="9" rx="4.5" fill="${shoes}"/>
    <g transform="translate(0 -60)">${upper(o)}</g>
  </g>`;
};

// the assistant. 'wave' greets; 'read' brings both arms forward to hold something.
export const robot = (x: number, pose: 'wave' | 'read' = 'wave') => `<g transform="translate(${x} 0)">
    <ellipse cx="0" cy="1" rx="28" ry="4.5" fill="${INK}" opacity=".14"/>
    <rect x="-16" y="-11" width="32" height="11" rx="5.5" fill="${INK}"/><rect x="-4" y="-24" width="8" height="15" fill="#9aa1ad"/>
    ${pose === 'read'
      ? `<path d="M-23 -62q-12 2 -7 12M23 -62q12 2 7 12" fill="none" stroke="#9aa1ad" stroke-width="6" stroke-linecap="round"/>`
      : `<path d="M-23 -60q-13 8 -9 26" fill="none" stroke="#9aa1ad" stroke-width="6" stroke-linecap="round"/><circle cx="-32" cy="-33" r="5" fill="${INK}"/>
    <path d="M23 -60l13 -10l3 -20" fill="none" stroke="#9aa1ad" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="39" cy="-92" r="5" fill="${INK}"/>`}
    <rect x="-23" y="-74" width="46" height="52" rx="13" fill="${PAPER}" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="0" cy="-50" r="6.5" fill="${OR}"/><path d="M-10 -34h20" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" opacity=".25"/>
    <rect x="-5" y="-83" width="10" height="10" fill="#9aa1ad"/>
    <rect x="-27" y="-120" width="54" height="40" rx="13" fill="${PAPER}" stroke="${INK}" stroke-width="2.5"/>
    <rect x="-20" y="-113" width="40" height="26" rx="9" fill="${INK}"/>
    <circle cx="-8" cy="-102" r="3.6" fill="${TEAL}"/><circle cx="8" cy="-102" r="3.6" fill="${TEAL}"/><path d="M-5 -94q5 3.4 10 0" fill="none" stroke="${TEAL}" stroke-width="2" stroke-linecap="round"/>
    <path d="M0 -120v-11" stroke="${INK}" stroke-width="2.5"/><circle cx="0" cy="-135" r="5" fill="${OR}"/>
  </g>`;

// the person the story follows
export const HERO: Who = { shirt: OR, skin: SKIN[1], hair: '#2a1d14', style: 'bun', glasses: true, pants: '#34466b' };

// a numbered caption above a part of the story
export const chip = (cx: number, y: number, n: number, label: string) => {
  const w = label.length * 6.9 + 40;
  return `<g transform="translate(${cx - w / 2} ${y})"><rect width="${w}" height="24" rx="12" fill="${PAPER}" stroke="${INK}" stroke-width="1.8"/><circle cx="13" cy="12" r="8" fill="${INK}"/><text x="13" y="15.6" text-anchor="middle" font-family="ui-monospace, monospace" font-size="10" font-weight="700" fill="${PAPER}">${n}</text><text x="27" y="15.8" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700" letter-spacing=".7" fill="${INK}">${label}</text></g>`;
};

// one dated entry of the work log, as a small card
export const entry = (x: number, y: number, day: string, c: string, rot = 0, k = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})"><rect x="3" y="4" width="76" height="52" rx="9" fill="${INK}"/><rect width="76" height="52" rx="9" fill="${PAPER}" stroke="${INK}" stroke-width="2.2"/><rect x="9" y="9" width="${day.length * 6.4 + 10}" height="14" rx="7" fill="${c}"/><text x="${14}" y="19.2" font-family="ui-monospace, monospace" font-size="8.5" font-weight="700" letter-spacing=".5" fill="${c === SUN ? INK : PAPER}">${day}</text><path d="M10 33h56M10 42h36" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" opacity=".4"/></g>`;

export const books = (x: number, cols: string[]) => cols.map((c, i) => `<rect x="${x - 34 + (i % 2) * 5}" y="${-14 * (i + 1)}" width="${66 - (i % 2) * 8}" height="14" rx="3" fill="${c}"/><rect x="${x - 26 + (i % 2) * 5}" y="${-14 * (i + 1) + 5}" width="16" height="4" rx="2" fill="${PAPER}" opacity=".85"/>`).join('');
