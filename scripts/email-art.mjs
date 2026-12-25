#!/usr/bin/env node
// Draws the pictures used in emails and writes them as PNG files into apps/web/public/email/.
// Mail apps do not show SVG, so emails link to these PNGs on the site. Run after changing the art:
//   node scripts/email-art.mjs
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INK, OR, TEAL, SUN, PAPER, HERO, stand, robot, sheet } from '../apps/web/src/lib/people.ts';
import { flexaSvg, FLEXA_VIEWBOX } from '../apps/web/src/flexa/flexa.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'apps/web/public/email');
const web = createRequire(join(ROOT, 'apps/web/package.json'));
const sharp = createRequire(web.resolve('astro'))('sharp');   // the copy Astro already installs
mkdirSync(OUT, { recursive: true });

const MONO = 'Menlo, Consolas, monospace', SANS = 'Helvetica Neue, Helvetica, Arial, sans-serif';
const confetti = [[40, 40, OR, 12], [118, 22, TEAL, -20], [230, 34, SUN, 30], [300, 70, OR, 60], [512, 30, TEAL, 15], [540, 96, SUN, -30], [20, 120, SUN, 40], [330, 24, TEAL, -50], [470, 62, OR, 80], [262, 104, TEAL, 20]]
  .map(([x, y, c, r], i) => i % 3 === 0 ? `<circle cx="${x}" cy="${y}" r="5" fill="${c}"/>` : `<rect x="${x}" y="${y}" width="${i % 2 ? 14 : 8}" height="8" rx="${i % 2 ? 4 : 2}" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`).join('');

// the top of the welcome email: the greeter, a newcomer, and your ticket
const hero = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 250" width="1280" height="571">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf3e3"/><stop offset="1" stop-color="#f8dcc2"/></linearGradient></defs>
  <rect width="560" height="250" fill="url(#g)"/>
  <circle cx="452" cy="74" r="46" fill="${SUN}" opacity=".3"/>
  <g fill="#ecdcc4"><rect x="0" y="130" width="70" height="120"/><rect x="84" y="96" width="56" height="154"/><rect x="250" y="120" width="64" height="130"/><rect x="330" y="150" width="90" height="100"/><rect x="470" y="110" width="90" height="140"/></g>
  <g fill="#e0cdb0"><rect x="40" y="166" width="80" height="84"/><rect x="196" y="150" width="70" height="100"/><rect x="420" y="170" width="80" height="80"/></g>
  ${confetti}
  <g transform="translate(424 44) rotate(14)"><path d="M0 14l44 -14l-16 40l-8 -14z" fill="${TEAL}"/><path d="M0 14l44 -14l-24 26z" fill="#168a82"/></g>
  <path d="M352 96q24 -6 40 -26" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" opacity=".5"/>
  <rect x="0" y="232" width="560" height="18" fill="${INK}"/>
  <g transform="translate(0 232)">
    ${stand(86, { ...HERO, right: 'paper', left: 'bag' })}
    ${robot(186)}
  </g>
  <g transform="translate(262 150) rotate(-5)">
    <rect x="5" y="6" width="250" height="88" rx="12" fill="${INK}"/>
    <rect width="250" height="88" rx="12" fill="${PAPER}" stroke="${INK}" stroke-width="2.5"/>
    <path d="M176 8v72" stroke="${INK}" stroke-width="2" stroke-dasharray="3 6" stroke-linecap="round" opacity=".45"/>
    <text x="18" y="28" font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="2" fill="${OR}">GUESTLIST</text>
    <text x="18" y="57" font-family="${SANS}" font-size="27" font-weight="800" letter-spacing="-0.6" fill="${INK}">You're in.</text>
    <text x="18" y="75" font-family="${MONO}" font-size="9.5" fill="${INK}" opacity=".55">flexmywork.com</text>
    <text x="213" y="30" text-anchor="middle" font-family="${MONO}" font-size="9" letter-spacing="1.5" fill="${INK}" opacity=".55">ADMIT</text>
    <text x="213" y="58" text-anchor="middle" font-family="${SANS}" font-size="26" font-weight="800" fill="${INK}">1</text>
    <rect x="196" y="68" width="34" height="6" rx="3" fill="${TEAL}"/>
  </g>
</svg>`;

const tile = (bg, art) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="192" height="192"><rect x="2" y="2" width="60" height="60" rx="16" fill="${bg}" stroke="${INK}" stroke-width="2.5"/>${art}</svg>`;
const icons = {
  'step-log': tile('#ffe3d6', `<rect x="19" y="14" width="30" height="38" rx="5" fill="#0f6b66"/><rect x="23" y="14" width="26" height="38" rx="4" fill="${TEAL}"/><rect x="28" y="21" width="16" height="9" rx="2.5" fill="${PAPER}"/><path d="M28 37h16M28 43h10" stroke="${PAPER}" stroke-width="3" stroke-linecap="round" opacity=".8"/><g fill="${PAPER}"><rect x="16" y="20" width="7" height="3.6" rx="1.8"/><rect x="16" y="31" width="7" height="3.6" rx="1.8"/><rect x="16" y="42" width="7" height="3.6" rx="1.8"/></g>`),
  'step-ai': tile('#d9f1ee', `<path d="M18 16h28a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H31l-9 8 2-8h-6a6 6 0 0 1-6-6V22a6 6 0 0 1 6-6z" fill="${PAPER}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M26 22l2.4 5.6L34 30l-5.6 2.4L26 38l-2.4-5.6L18 30l5.6-2.4z" fill="${OR}"/><path d="M38 26h9M38 33h6" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" opacity=".45"/>`),
  'step-resume': tile('#fdf0c4', `<g transform="translate(19 13) scale(1.12)">${sheet}</g><circle cx="45" cy="45" r="10" fill="${TEAL}" stroke="${INK}" stroke-width="2.2"/><path d="M40.5 45l3.2 3.2l6 -6.4" fill="none" stroke="${PAPER}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`),
};

// Flexa, waving: beside the founder's note
const flexa = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -6 140 140" width="420" height="420">${flexaSvg('happy')}</svg>`;
await sharp(Buffer.from(flexa)).png({ compressionLevel: 9 }).toFile(join(OUT, 'flexa.png'));
// the same drawing for the sign-in pages (infra/style-signin.py puts it on the screen that asks for the code)
writeFileSync(join(ROOT, 'infra/signin-flexa.svg'), flexa.replace(/ vector-effect="[^"]*"/g, ''));   // the sign-in service refuses that attribute
await sharp(Buffer.from(hero)).png({ compressionLevel: 9, palette: true, colours: 128 }).toFile(join(OUT, 'welcome.png'));
for (const [name, svg] of Object.entries(icons)) await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true }).toFile(join(OUT, `${name}.png`));
console.log('Wrote welcome.png, flexa.png and', Object.keys(icons).length, 'icons to apps/web/public/email/');
