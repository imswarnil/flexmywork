// Analytics: how people come to the site and what they do there. Two kinds of numbers, and the page says which is which:
// counts of every visit, about nobody; and journeys, only from people who pressed Allow.
import { h, icon, num, fill, card, panel, stat, stats, delta, days, lines, bars, world, section, later, rangePick, range, seg, tabs, empty, countryName, button, select } from '../ui.js';
import { api } from '../api.js';
import { open, actions } from '../shell.js';
import { DEVICE, sourceName, pageName, visitCard, learnActions, row } from './people/bits.js';

const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
const ranked = (list, name, ic, limit = 8) => {
  const box = h('div', { class: 'stack-y tight' }), draw = (n) => fill(box, bars(list.slice(0, n).map((x) => [name(x), x.n, { icon: typeof ic === 'function' ? ic(x.id) : ic, note: change(x) }])), list.length > n && button(`Show all ${list.length}`, 'quiet sm', () => draw(list.length)));
  draw(limit); return box;
};
const change = (x) => { if (x.before == null || (!x.before && !x.n)) return ''; if (!x.before) return 'new'; const p = Math.round((x.n - x.before) / x.before * 100); return p ? `${p > 0 ? '+' : '−'}${Math.abs(p)}%` : 'same'; };

// ---- the busiest hours, turned to the clock of this computer ----
function hoursChart(utc) {
  const shift = -new Date().getTimezoneOffset() / 60, local = Array.from({ length: 24 }, (_, i) => utc[(((i - Math.round(shift)) % 24) + 24) % 24] || 0), max = Math.max(1, ...local), at = local.indexOf(Math.max(...local)), total = local.reduce((a, b) => a + b, 0);
  const clock = (i) => `${String(i).padStart(2, '0')}:00`, read = h('span', { class: 'chart-read' }), rest = () => fill(read, 'Busiest from ', h('b', null, clock(at)), ` to ${clock((at + 1) % 24)}, with ${pct(local[at], total)}% of visits`);
  if (!total) return h('p', { class: 'muted' }, 'Nothing yet.');
  const cells = local.map((n, i) => { const el = h('span', { class: 'hr' + (i === at ? ' peak' : ''), onpointerenter: () => fill(read, h('b', null, num(n)), ` ${n === 1 ? 'visit' : 'visits'} from ${clock(i)}`) }, h('i')); el.firstChild.style.height = Math.max(3, n / max * 100) + '%'; return el; });
  const plot = h('div', { class: 'hr-plot', onpointerleave: rest }, cells), axis = h('div', { class: 'hr-x', 'aria-hidden': 'true' }, [0, 6, 12, 18].map((i) => h('span', null, clock(i))));
  const table = h('div', { class: 'chart-table', hidden: '' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Hour'), h('th', { class: 'num' }, 'Visits'))), h('tbody', null, local.map((n, i) => h('tr', null, h('td', null, clock(i)), h('td', { class: 'num' }, num(n)))))));
  const flip = h('button', { type: 'button', class: 'chart-flip', 'aria-pressed': 'false', onclick: () => { const on = table.hidden; table.hidden = !on; plot.hidden = axis.hidden = on; fill(flip, icon(on ? 'analytics' : 'table', 13), on ? 'Chart' : 'Table'); flip.setAttribute('aria-pressed', String(on)); } }, icon('table', 13), 'Table');
  rest(); return h('div', { class: 'chart', role: 'group', 'aria-label': `Visits by hour. The busiest hour starts at ${clock(at)}.` }, plot, axis, table, h('div', { class: 'chart-foot' }, read, flip));
}

// ---- page to page: one page in the middle, where people came from on the left, where they went on the right ----
function flow(d) {
  const all = d.steps || [], ids = [...new Set(all.flatMap((s) => [s.from, s.to]))], names = Object.fromEntries((d.pages || []).map((p) => [p.id, p.name]));
  if (!all.length) return h('p', { class: 'muted' }, 'Nobody has gone from one page to another yet.');
  const nm = (id) => (id === '#enter' ? 'Came in here' : id === '#exit' ? 'Left the site' : names[id] && names[id] !== id ? names[id] : pageName(id)), count = (list, id) => (list || []).find((x) => x.id === id)?.n || 0;
  const weight = (id) => all.reduce((a, s) => a + (s.from === id || s.to === id ? s.n : 0), 0), sorted = ids.sort((a, b) => weight(b) - weight(a));
  const box = h('div', { class: 'fl' });
  const side = (list, word, total, dir) => h('div', { class: 'fl-side ' + dir }, h('h3', null, word), list.length ? list.map(([id, n]) => { const own = id[0] === '#', bar = h('i'); bar.style.width = n / Math.max(1, ...list.map((x) => x[1])) * 100 + '%';
    return h(own ? 'div' : 'button', { class: 'fl-node' + (own ? ' own' : ''), ...(own ? {} : { type: 'button', title: id, onclick: () => show(id) }) }, bar, h('span', { class: 'cut' }, nm(id)), h('small', null, `${pct(n, total)}%`), h('b', null, num(n))); }) : h('p', { class: 'muted' }, 'Nothing here.'));
  let at = sorted[0];
  const which = select(sorted.map((id) => [id, nm(id), 'page', nm(id) === id ? '' : id]), at, { label: 'The page in the middle', icon: 'page', onPick: (v) => show(v) });
  function show(id) {
    at = id; which.value = id;
    const top = (list) => list.sort((a, b) => b[1] - a[1]).slice(0, 7), before = top([...all.filter((s) => s.to === id).map((s) => [s.from, s.n]), ['#enter', count(d.enters, id)]].filter((x) => x[1])), after = top([...all.filter((s) => s.from === id).map((s) => [s.to, s.n]), ['#exit', count(d.exits, id)]].filter((x) => x[1]));
    const sum = (l) => l.reduce((a, x) => a + x[1], 0), inn = sum(before), out = sum(after), next = after.find((x) => x[0] !== '#exit');
    fill(box, side(before, 'Before', inn, 'in'), h('div', { class: 'fl-mid' }, icon('page', 20), h('b', null, nm(id)), nm(id) !== id && h('small', null, id), h('span', null, h('b', null, num(count(d.pages, id) || Math.max(inn, out))), ' views'), next && h('p', null, `Most go on to ${nm(next[0])}.`)), side(after, 'After', out, 'out'));
  }
  show(at);
  const rows = [...all].sort((a, b) => b.n - a.n).slice(0, 12), max = Math.max(1, ...rows.map((s) => s.n));
  const list = h('ol', { class: 'fl-list', hidden: '' }, rows.map((s) => { const bar = h('i'); bar.style.width = s.n / max * 100 + '%'; return h('li', null, bar, h('span', { class: 'cut' }, nm(s.from)), icon('flat', 14), h('span', { class: 'cut' }, nm(s.to)), h('b', null, num(s.n))); }));
  const tools = h('div', { class: 'bar' }, h('span', { class: 'muted' }, 'Page'), which, h('span', { class: 'grow' }), seg([['flow', 'One page', 'route'], ['list', 'Top steps', 'list']], 'flow', (v) => { box.hidden = v === 'list'; list.hidden = v !== 'list'; }, 'How to show it'));
  return h('div', { class: 'stack-y' }, tools, box, list);
}

export function funnel(d) {
  const steps = (d.steps || []).filter((s) => s.n != null), top = Math.max(1, ...steps.map((s) => s.n));   // the biggest step, not the first: a later step can be bigger
  if (!steps.length || !steps[0].n) return h('p', { class: 'muted' }, 'Nothing to follow yet.');
  return h('ol', { class: 'fn' }, steps.map((s, i) => { const bar = h('i'); bar.style.width = Math.max(0.6, s.n / top * 100) + '%'; return h('li', null, h('div', { class: 'fn-row' }, h('span', null, s.name), h('b', null, num(s.n)), h('small', null, s.note ?? (i ? (s.share == null ? '' : `${s.share < 0.1 ? (s.share * 100).toFixed(1) : Math.round(s.share * 100)}% of the step before`) : 'every visit counted'))), h('div', { class: 'fn-bar' }, bar)); }));
}

async function draw() {
  const n = range.get(), d = await api('signals?days=' + n);
  if (!d.ready) return [empty('Nothing is recorded yet.', 'Visits show here as soon as the site and the app start counting them. Nothing needs to be switched on in this console.', null, 'analytics')];
  learnActions(d.actions);
  const t = d.totals, b = d.before, per = t.visits ? (t.views / t.visits).toFixed(1) : '0', world2 = d.countries.map((c) => [c.id, c.n, d.regions.filter((r) => r.id.startsWith(c.id + '/')).map((r) => [r.id.split('/').slice(1).join('/'), r.n])]);
  return [
    h('p', { class: 'note-box' }, icon('shield', 17), h('span', null, 'Counts are for every visit and are about nobody. ', h('b', null, 'Journeys exist only for people who pressed Allow.'), ' We never keep network addresses or what anyone types.')),
    stats([stat({ value: num(t.visits), label: 'Visits', icon: 'visit', move: delta(t.visits, b.visits), line: d.perDay.map((x) => x.visits) }), stat({ value: num(t.views), label: 'Pages seen', icon: 'page', move: delta(t.views, b.views), line: d.perDay.map((x) => x.views) }), stat({ value: per, label: 'Pages in a visit', icon: 'layers', hint: 'on average' }), stat({ value: num(t.actions), label: 'Actions', icon: 'trigger', move: delta(t.actions, b.actions), hint: 'things pressed' })]),
    panel({ title: 'Visits, day by day', text: `Beside the ${n} days before`, icon: 'analytics' }, lines(d.perDay, [['visits', 'These days'], ['before', 'The days before']], { tall: true })),
    row(panel({ title: 'From visit to account', text: 'How many go on to the next step', icon: 'filter' }, later(() => api('signals-funnel?days=' + n), funnel, 'Counting the steps')), panel({ title: 'Pages seen, day by day', icon: 'page' }, days(d.perDay, 'views', 'pages'))),
    section('Who comes, and from where', 'The small number beside a bar is the change against the days before.'),
    h('div', { class: 'pp-three' }, card('Sources', ranked(d.sources, (x) => sourceName(x.id), 'source')), card('Countries and regions', world(world2, { limit: 8 }), h('p', { class: 'muted pp-note' }, 'Press a country to see its regions.')), h('div', { class: 'stack-y' }, card('Devices', ranked(d.devices, (x) => DEVICE[x.id]?.[0] || x.name, (id) => DEVICE[id]?.[1] || 'computer')), card('Busiest hours, on your clock', hoursChart(d.hours || [])))),
    section('What they do', 'Pages, the way through the site, and what gets pressed.'),
    panel({ title: 'From page to page', text: 'Press a page to put it in the middle', icon: 'route' }, flow(d)),
    h('div', { class: 'pp-three' }, card('Pages', tabs([['Most seen', () => ranked(d.pages, (x) => (x.name && x.name !== x.id ? x.name : pageName(x.id)), 'page')], ['First page', () => ranked(d.enters, (x) => (x.name && x.name !== x.id ? x.name : pageName(x.id)), 'door')], ['Last page', () => ranked(d.exits, (x) => (x.name && x.name !== x.id ? x.name : pageName(x.id)), 'signout')]], 'Which pages')), card('Actions', d.actions.length ? ranked(d.actions, (x) => x.name || x.id, 'trigger') : h('p', { class: 'muted' }, 'Nothing was pressed yet.')),
      card('Most seen pages, change', movers(d.pages))),
    section('Recent journeys', 'Only visitors who pressed Allow. Kept for 90 days.'),
    later(() => api('signals-journeys?days=' + n), journeys, 'Reading the journeys', 'rows'),
  ];
}
// the pages that moved most against the days before
function movers(pages) {
  const list = pages.filter((p) => p.before != null && p.n + p.before >= 5).map((p) => ({ ...p, d: p.n - p.before })).filter((p) => p.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 8);
  return list.length ? h('ul', { class: 'mv' }, list.map((p) => h('li', null, h('span', { class: 'cut', title: p.id }, p.name && p.name !== p.id ? p.name : pageName(p.id)), h('small', { class: 'delta ' + (p.d > 0 ? 'good' : 'poor') }, icon(p.d > 0 ? 'up' : 'down', 11), num(Math.abs(p.d))), h('b', null, num(p.n))))) : h('p', { class: 'muted' }, 'Nothing moved.');
}
function journeys(j) {
  if (!j.visits.length) return empty('No journeys yet.', 'When a visitor presses Allow, the pages of that visit show here in order.', null, 'route');
  const box = h('div', { class: 'card jr-list' }); let only = 'all', shown = 8;
  const show = () => { const list = j.visits.filter((v) => only === 'all' || !!v.person); fill(box, list.length ? list.slice(0, shown).map((v) => visitCard(v, { withWho: true, shut: (v.steps || []).length > 8 })) : h('p', { class: 'muted' }, 'None of these visitors is linked to a person.'), list.length > shown && button(`Show ${num(Math.min(20, list.length - shown))} more`, 'quiet', () => { shown += 20; show(); })); };
  show();
  return [h('div', { class: 'bar' }, !j.linkedOnly && seg([['all', 'Everyone who allowed it'], ['people', 'People we know']], 'all', (v) => { only = v; shown = 8; show(); }, 'Which journeys'), j.linkedOnly && h('span', { class: 'muted' }, 'This list holds only visitors we could link to a person.')), box];
}

export default { id: 'analytics', title: 'Analytics', lede: 'How people find us, what they look at, and where they go.', load: async () => {
  actions(rangePick(() => open('analytics')));
  return draw();
} };
