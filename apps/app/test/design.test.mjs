// How a public page looks: the page (public/p/design.js), the server (services/app/src/sitefile.mjs) and the gallery
// (components/website/themes.ts) know the same themes, every variation can be read in the light and in the dark, a
// person's own colours are moved until they read, and no theme brings anything from anywhere else.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import * as server from '../../../services/app/src/sitefile.mjs';
import { THEME_INFO } from '../src/components/website/themes.ts';

const P = new URL('../public/p/', import.meta.url), read = (f) => readFileSync(new URL(f, P), 'utf8');
const box = {}; vm.runInNewContext(read('design.js'), box);
const D = box.FmwDesign, plain = (x) => JSON.parse(JSON.stringify(x)), { contrast } = server;
const sheets = ['themes.css', 'layout.css', ...readdirSync(new URL('themes/', P)).map((f) => `themes/${f}`)];

test('the page, the server and the gallery know the same themes and variations', () => {
  assert.deepEqual(plain(D.STYLES), server.STYLES);
  assert.deepEqual(Object.keys(THEME_INFO).sort(), [...server.THEMES].sort());
  for (const [t, all] of Object.entries(server.STYLES)) {
    assert.deepEqual(Object.keys(THEME_INFO[t].colors), all, t);
    if (!D.FIRST.includes(t)) assert.ok(existsSync(new URL(`themes/${t}.css`, P)), t);
  }
  assert.equal(server.THEMES.length, 22);
});

test('a theme brings nothing from outside, and its fonts are ours', () => {
  for (const f of sheets) {
    const css = read(f);
    assert.equal(/@import|https?:|expression|javascript|\/\/[a-z]/i.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), false, f);
    for (const [, u] of css.matchAll(/url\(['"]?([^'")]+)/g)) { assert.match(u, /^(\.\.\/)+fonts\/[\w-]+\.woff2$/, f); assert.ok(existsSync(new URL(u, new URL(f, P))), `${f}: ${u}`); }
    for (const [, n] of css.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(+n >= 12.5, `${f}: ${n}px`);
  }
});

const vars = (css, sel) => Object.fromEntries([...css.matchAll(/^([^\n{}]+)\{([^}]*)\}/gm)].filter((m) => m[1].trim() === sel).flatMap((m) => [...m[2].matchAll(/(--ws-[\w-]+):\s*([^;]+);/g)].map((v) => [v[1], v[2]])));
/** The colours of a variation, for the light or the dark. */
function coloursOf(theme, one, dark) {
  const first = D.FIRST.includes(theme), base = read('themes.css') + '\n' + read('p.css'), own = first ? base + read('themes/more.css') : read(`themes/${theme}.css`);
  const all = { ...vars(base, '.ws'), ...vars(own, `.ws-t-${theme}`), ...vars(own, `.ws-t-${theme}.ws-v-${one}`) };
  return (k) => { const v = all[`--ws-${k}`], m = /^light-dark\((#\w{6}), (#\w{6})\)$/.exec(v); return m ? m[dark ? 2 : 1] : v; };
}
test('every variation can be read, in the light and in the dark', () => {
  let n = 0;
  for (const [t, all] of Object.entries(server.STYLES)) for (const one of all) for (const dark of [false, true]) {
    const c = coloursOf(t, one, dark);
    const desk = t === 'retro' && one !== 'homepage';   // there the ground is a desk: words stand on the windows, only the foot is on the desk, in white
    for (const [on, under] of [['ink', 'card'], ['soft', 'card'], ['accent', 'card'], ['on', 'solid'], ...(desk ? [] : [['ink', 'bg'], ['soft', 'bg'], ['accent', 'bg']])]) {
      assert.match(String(c(on)), /^#\w{6}$/, `${t} ${one} ${on}`);
      assert.ok(contrast(c(on), c(under)) >= 4.5, `${t} ${one}, ${dark ? 'dark' : 'light'}: ${on} on ${under} is ${contrast(c(on), c(under)).toFixed(2)}`); n++;
    }
    if (desk) assert.ok(contrast('#ffffff', c('bg')) >= 4.5, `${t} ${one} foot`);
  }
  assert.ok(n > 800);
});
test('words on a wash of colour read on each of its colours', () => {
  const css = read('themes/gradient.css'), stops = [...css.matchAll(/--g[123]:\s*(#\w{6})/g)].map((m) => m[1]);
  assert.ok(stops.length >= 9);
  for (const s of stops) assert.ok(contrast('#ffffff', s) >= 4.5, `white on ${s} is ${contrast('#ffffff', s).toFixed(2)}`);
  for (const [, s] of read('themes/retro.css').matchAll(/--bar2?:\s*(#\w{6})/g)) assert.ok(contrast('#ffffff', s) >= 4.5, `retro title on ${s} is ${contrast('#ffffff', s).toFixed(2)}`);
});

test('any colours a person mixes end up readable', () => {
  let seed = 11;
  const any = () => '#' + ((seed = (seed * 48271) % 2147483647) % 0xffffff).toString(16).padStart(6, '0');
  for (let i = 0; i < 3000; i++) {
    const own = {}; if (i % 2) own.background = any(); if (i % 3) own.text = any(); if (i % 5) own.accent = any();
    const base = { bg: '#f6f4ee', ink: '#14161a', soft: '#4d5057', card: '#ffffff', accent: '#a83c10', solid: '#ff5a1f' }, out = { ...base, ...D.side(base, own) };
    for (const [a, b] of [['ink', 'bg'], ['ink', 'card'], ['soft', 'bg'], ['soft', 'card'], ['accent', 'bg'], ['ink', 'tint'], ['on', 'solid']]) if (out[a] && out[b] && (a !== 'on' || own.accent)) assert.ok(contrast(out[a], out[b]) >= 4.5, `${JSON.stringify(own)}: ${a} ${out[a]} on ${b} ${out[b]} is ${contrast(out[a], out[b]).toFixed(2)}`);
  }
});

test('an older page asks for nothing new, and a broken design is the theme as it comes', () => {
  for (const t of D.FIRST) for (const bad of [undefined, null, 'x', [], {}, { css: 'x' }, { sections: { log: { columns: 9 } } }, { colours: { accent: 'url(x)' } }]) {
    const d = D.clean(bad, t, 'theme', 'theme');
    assert.deepEqual([plain(D.files(d, t)), D.classes(d), d.rows, plain(D.paint(d, () => '', ''))], [[], '', false, {}], t);
  }
  const odd = D.clean(JSON.parse('{"__proto__":{"x":1},"mode":"dark\\" onload=","sections":{"__proto__":{"show":false},"about":{"columns":"2"}}}'), 'swiss', 'theme', 'theme');
  assert.equal(D.classes(odd), '');
  assert.equal({}.x, undefined);
  assert.deepEqual(plain(D.files(D.clean({}, 'swiss'), 'swiss')), ['themes/swiss.css', 'layout.css']);
  assert.deepEqual(plain(D.files(D.clean({ variation: 'sage' }, 'paper'), 'paper')), ['themes/more.css', 'layout.css']);
});
test('the order and the pairs make rows, and two at most stand side by side', () => {
  const d = D.clean({ sections: { experience: { beside: true }, projects: { beside: true }, skills: { beside: true } } }, 'paper');
  assert.deepEqual(plain(D.rows(['about', 'experience', 'projects', 'log', 'skills', 'education', 'certificates'], d)), [[['about'], ['experience']], [['projects']], [['log'], ['skills']], [['education', 'certificates']]]);
  assert.deepEqual(plain(D.rows(['skills'], d)), [[['skills']]]);
});
test('a file the server takes is one the page draws the same way', () => {
  const file = server.readSiteFile('theme: bento\nvariation: slate\nwidth: full\ncorners: square\ntop:\n  layout: cover\nsections:\n  projects:\n    columns: 3\n    background: accent\n    title: none').look;
  const d = D.clean(file.design, file.theme, file.font, file.accent);
  assert.match(D.classes(d), /ws-v-slate/);
  assert.deepEqual([d.top.layout, d.sections.projects.columns, d.sections.projects.background, d.sections.projects.title], ['cover', 3, 'accent', 'none']);
});
