// Charts, drawn as plain elements and SVG. One axis each, the numbers written on the drawing, and the same numbers
// as a table one press away. Import these from ui.js, which lists them with how to call each.
import { h, icon, fill, num, shortDay } from './dom.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag, props, ...kids) => { const el = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props || {})) if (v != null) el.setAttribute(k, v); el.append(...kids.flat().filter(Boolean)); return el; };
export const roundUp = (n) => { if (n <= 4) return Math.max(1, Math.ceil(n)); const p = 10 ** Math.floor(Math.log10(n)), f = n / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 4 ? 4 : f <= 6 ? 6 : f <= 8 ? 8 : 10) * p; };
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

// bars([[label, value, { icon, go, note }?]], fmt): a list with a bar behind each; the longest is the biggest value
export const bars = (items, fmt = num) => {
  const max = Math.max(1, ...items.map((x) => x[1]));
  return items.length ? h('div', { class: 'bars' }, items.map(([label, v, o = {}]) => {
    const bar = h('i'); bar.style.width = Math.max(0, v) / max * 100 + '%';
    return h(o.go ? 'button' : 'div', o.go ? { type: 'button', onclick: o.go } : null, bar, h('span', { title: label }, o.icon && icon(o.icon, 14), h('span', { class: 'cut' }, label)), o.note && h('small', null, o.note), h('b', null, fmt(v)));
  })) : h('p', { class: 'muted' }, 'Nothing yet.');
};
// spark([numbers]): a small line with no axis, for a tile
export const spark = (list, { w = 96, hgt = 28 } = {}) => {
  if (!list || list.length < 2) return null;
  const top = Math.max(1, ...list), low = Math.min(0, ...list), x = (i) => 1 + i / (list.length - 1) * (w - 2), y = (v) => hgt - 3 - (v - low) / (top - low || 1) * (hgt - 6);
  const line = list.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  return s('svg', { class: 'spark', viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, 'aria-hidden': 'true' }, s('path', { class: 'spark-fill', d: `${line}L${x(list.length - 1)} ${hgt}L1 ${hgt}Z` }), s('path', { class: 'spark-line', d: line }), s('circle', { class: 'spark-dot', cx: x(list.length - 1), cy: y(list.at(-1)), r: 2.2 }));
};

// the foot under a chart: what is read out, and the switch to a table of the same numbers
const withTable = (box, plot, read, heads, rows) => {
  const table = h('div', { class: 'chart-table', hidden: '' }, h('table', null, h('thead', null, h('tr', null, heads.map((t, i) => h('th', { class: i ? 'num' : '' }, t)))), h('tbody', null, rows.map((r) => h('tr', null, r.map((t, i) => h('td', { class: i ? 'num' : '' }, t)))))));
  const flip = h('button', { type: 'button', class: 'chart-flip', 'aria-pressed': 'false', onclick: () => { const on = table.hidden; table.hidden = !on; plot.forEach((p) => { p.hidden = on; }); fill(flip, icon(on ? 'analytics' : 'table', 13), on ? 'Chart' : 'Table'); flip.setAttribute('aria-pressed', String(on)); } }, icon('table', 13), 'Table');
  box.append(table, h('div', { class: 'chart-foot' }, read, flip)); return box;
};
const xAxis = (list) => { const mid = list[Math.floor((list.length - 1) / 2)]; return h('div', { class: 'chart-x', 'aria-hidden': 'true' }, h('span', null, shortDay(list[0].day)), list.length > 4 && h('span', null, shortDay(mid.day)), h('span', null, shortDay(list.at(-1).day))); };
const yAxis = (top, fmt) => h('div', { class: 'chart-y', 'aria-hidden': 'true' }, h('span', null, fmt(top)), h('span', null, top / 2 % 1 && top < 4 ? '' : fmt(top / 2)), h('span', null, '0'));

// days(list, key, word, second, fmt, adds): one number per day as bars. list: [{ day, [key]: n }]. `second` uses the second colour.
// adds: false when the days cannot be added up (people active): the foot then names the busiest day, not a sum.
export const days = (list, key = 'n', word = '', second, fmt = num, adds = true) => {
  if (!list || !list.length) return h('p', { class: 'muted' }, 'No numbers yet.');
  const val = (d) => d[key] || 0, peak = Math.max(0, ...list.map(val)), top = roundUp(peak), total = list.reduce((a, d) => a + val(d), 0);
  const at = list.findIndex((d) => val(d) === peak), read = h('span', { class: 'chart-read' });
  const rest = () => (adds ? fill(read, h('b', null, fmt(total)), ` ${word} in ${list.length} days`) : fill(read, h('b', null, fmt(peak)), ` ${word} on the busiest day`));
  const cols = list.map((d, i) => { const bar = h('i'); bar.style.height = (val(d) / top * 100) + '%'; return h('span', { class: 'chart-col' + (val(d) ? '' : ' zero'), onpointerenter: () => fill(read, h('b', null, fmt(val(d))), ` ${word}, ${shortDay(d.day)}`) }, peak > 0 && i === at && h('em', { class: i > list.length * 0.8 ? 'end' : i < list.length * 0.2 ? 'start' : '' }, fmt(peak)), bar); });
  const plot = h('div', { class: 'chart-plot', onpointerleave: rest }, yAxis(top, fmt), h('div', { class: 'chart-bars' }, cols)), axis = xAxis(list);
  rest();
  return withTable(h('div', { class: 'chart' + (second ? ' b' : ''), role: 'group', 'aria-label': `${word} per day over ${list.length} days. ${adds ? `${fmt(total)} in all, t` : 'T'}he busiest day had ${fmt(peak)}.` }, plot, axis), [plot, axis], read, ['Day', cap(word)], [...list].reverse().map((d) => [shortDay(d.day), fmt(val(d))]));
};
// lines(list, [[key, name]], { fmt, height }): up to three lines on one axis, each with its name at its end. list: [{ day, ... }]
export const lines = (list, series, { fmt = num, tall = false } = {}) => {
  if (!list || !list.length) return h('p', { class: 'muted' }, 'No numbers yet.');
  if (list.length < 2) return days(list, series[0][0], series[0][1].toLowerCase(), false, fmt);
  const val = (d, k) => d[k] || 0, top = roundUp(Math.max(0, ...list.flatMap((d) => series.map(([k]) => val(d, k))))), W = 1000, H = 200, x = (i) => i / (list.length - 1) * W, y = (v) => H - v / top * H;
  const read = h('span', { class: 'chart-read' }), svg = s('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  series.forEach(([k], n) => { const d = list.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(val(r, k)).toFixed(1)}`).join(''); if (!n) svg.append(s('path', { class: 'ln-fill', d: `${d}L${W} ${H}L0 ${H}Z` })); svg.append(s('path', { class: 'ln ln' + n, d, 'vector-effect': 'non-scaling-stroke' })); });
  const total = (k) => list.reduce((a, d) => a + val(d, k), 0), rest = () => fill(read, series.map(([k, name], n) => h('span', { class: 'ln-key k' + n }, h('i'), h('b', null, fmt(total(k))), ` ${name.toLowerCase()}`)), h('span', null, `in ${list.length} days`));
  const guide = h('i', { class: 'ln-guide', hidden: '' }), dots = series.map((_, n) => h('i', { class: 'ln-dot k' + n, hidden: '' }));
  const box = h('div', { class: 'ln-box' }, svg, guide, dots);
  box.addEventListener('pointermove', (e) => { const r = box.getBoundingClientRect(), i = Math.max(0, Math.min(list.length - 1, Math.round((e.clientX - r.left) / r.width * (list.length - 1)))), d = list[i]; guide.hidden = false; guide.style.left = i / (list.length - 1) * 100 + '%'; dots.forEach((el, n) => { el.hidden = false; el.style.left = guide.style.left; el.style.top = y(val(d, series[n][0])) / H * 100 + '%'; }); fill(read, h('span', null, shortDay(d.day)), series.map(([k, name], n) => h('span', { class: 'ln-key k' + n }, h('i'), h('b', null, fmt(val(d, k))), ` ${name.toLowerCase()}`))); });
  box.addEventListener('pointerleave', () => { guide.hidden = true; dots.forEach((el) => { el.hidden = true; }); rest(); });
  const plot = h('div', { class: 'chart-plot' + (tall ? ' tall' : '') }, yAxis(top, fmt), box), axis = xAxis(list);
  rest();
  return withTable(h('div', { class: 'chart', role: 'group', 'aria-label': series.map(([k, name]) => `${name}: ${fmt(total(k))} over ${list.length} days`).join('. ') }, plot, axis), [plot, axis], read, ['Day', ...series.map((x) => x[1])], [...list].reverse().map((d) => [shortDay(d.day), ...series.map(([k]) => fmt(val(d, k)))]));
};
export const meter = (share, high) => { const bar = h('i', { class: high ? 'high' : '' }); bar.style.width = Math.min(100, Math.max(0, share)) + '%'; return h('div', { class: 'meter' }, bar); };

// ---- countries ----
let names; try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* the code is shown */ }
export const countryName = (code) => { if (!/^[A-Z]{2}$/.test(code || '')) return code === 'other' ? 'Other' : 'Not known'; try { return names?.of(code) || code; } catch { return code; } };
export const flag = (code) => h('span', { class: 'flag', 'aria-hidden': 'true' }, /^[A-Z]{2}$/.test(code || '') && code !== 'XX' ? String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0))) : '\u{1F310}');
// world([[code, n, [[region, n]]?]], { onPick }): visitors by country with the share of each; a country with regions opens to show them
export const world = (list, { onPick, fmt = num, limit = 12 } = {}) => {
  const total = list.reduce((a, x) => a + x[1], 0) || 1, max = Math.max(1, ...list.map((x) => x[1])), box = h('div', { class: 'world' });
  const row = ([code, n, regions = []]) => {
    const bar = h('i'); bar.style.width = n / max * 100 + '%';
    const sub = regions.length ? h('ul', { class: 'world-sub', hidden: '' }, regions.map(([r, m]) => h('li', null, h('span', null, r), h('b', null, fmt(m))))) : null;
    const act = onPick ? () => onPick(code) : sub ? () => { sub.hidden = !sub.hidden; el.setAttribute('aria-expanded', String(!sub.hidden)); } : null;
    const el = h(act ? 'button' : 'div', { class: 'world-row', ...(act ? { type: 'button', onclick: act } : {}), ...(sub && !onPick ? { 'aria-expanded': 'false' } : {}) }, bar, flag(code), h('span', { class: 'cut' }, countryName(code)), h('small', null, Math.round(n / total * 100) + '%'), h('b', null, fmt(n)), sub && !onPick && icon('fold', 14));
    return [el, sub];
  };
  const draw = (n) => fill(box, list.slice(0, n).flatMap(row), list.length > n && h('button', { type: 'button', class: 'btn quiet sm', onclick: () => draw(list.length) }, `Show all ${list.length} countries`));
  if (!list.length) return h('p', { class: 'muted' }, 'Nothing yet.');
  draw(limit); return box;
};
