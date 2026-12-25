// Roadmap and Changelog: two pages over one stored thing. Both read GET content and save with the one
// POST content call, which carries both lists; the page that saves sends the other list back as it was read.
import { h, num, when, day, today, pill, button, link, input, area, pick, field, section, say, spot } from '../ui.js';
import { api } from '../api.js';
import { open } from '../shell.js';

const FIRST = { roadmap: [{ title: 'The work log, with sign in', note: 'Write a line a day. Your log is yours alone.', state: 'building', release: 'Launch, 1 January 2027' }, { title: 'A resume from your log', note: 'Built only from what you logged.', state: 'planned', release: 'After launch' }],
  changelog: [{ date: '2026-12-25', title: 'The site and the waitlist', points: ['Join the list for the launch on 1 January 2027.'] }] };
const STATES = [['building', 'Building now'], ['planned', 'Next'], ['later', 'Later']];
const val = (el, name) => el.querySelector(`[name=${name}]`).value;
const small = (label, run, kind = '') => h('button', { class: 'btn sm ' + kind, type: 'button', onclick: run }, label);

// what both pages share: the "not saved yet" mark, and the bar at the bottom that saves
function frame(d, id, read) {
  const mark = pill('draft', 'Not saved yet'); mark.hidden = true;
  const save = button('Save and show on the site', 'pri', async () => { await api('content', read()); say('Saved. The site shows it within a minute.'); open(id); }, 'check');
  return { touch: () => { mark.hidden = false; },
    first: !d.board && h('p', { class: 'alert' }, 'Nothing has been saved from here yet, so the site shows what it was built with. Saving here replaces it.'),
    bar: h('div', { class: 'savebar' }, mark, h('span', { class: 'muted grow' }, d.updatedAt ? 'Last saved ' + when(d.updatedAt) + '.' : 'Not saved from here yet.', ' Nothing changes on the site until you save.'), save) };
}

// Roadmap: one column per state. A card's column is its state; its place in the column is its order on the site.
function roadmap(d, item) {
  const b = d.board || FIRST, votes = d.votes || {};
  const lists = Object.fromEntries(STATES.map(([k]) => [k, h('div', { class: 'stack' })])), counts = Object.fromEntries(STATES.map(([k]) => [k, h('span', { class: 'pill plain' })]));
  const f = frame(d, 'roadmap', () => ({ roadmap: STATES.flatMap(([k]) => [...lists[k].children].map((el) => ({ id: el.dataset.id || undefined, title: val(el, 'title'), state: k, release: val(el, 'release'), note: val(el, 'note').replace(/\s*\n\s*/g, ' ') }))), changelog: b.changelog }));
  const touch = () => { STATES.forEach(([k]) => { counts[k].textContent = lists[k].children.length; }); f.touch(); };
  const one = (c) => {
    const state = pick(STATES, STATES.some((s) => s[0] === c.state) ? c.state : 'planned', { name: 'state', 'aria-label': 'Column' });
    const n = c.id ? votes[c.id] || 0 : 0;
    const el = h('article', { class: 'rc', 'data-id': c.id || '' },
      input({ name: 'title', class: 'ttl', value: c.title || '', placeholder: 'Title of the card', maxlength: 80, 'aria-label': 'Title' }),
      area({ name: 'note', rows: 2, placeholder: 'One sentence about it', maxlength: 240, 'aria-label': 'One sentence about it' }, c.note || ''),
      h('div', { class: 'halves' }, input({ name: 'release', value: c.release || '', placeholder: 'When, in words', maxlength: 40, 'aria-label': 'When, in words' }), state),
      h('footer', null, c.id ? pill(n ? 'on plain' : 'plain', n === 1 ? '1 vote' : `${num(n)} votes`) : pill('new', 'New card'), h('span', { class: 'grow' }),
        small('Up', () => { el.previousElementSibling?.before(el); touch(); }), small('Down', () => { el.nextElementSibling?.after(el); touch(); }), small('Remove', () => { el.remove(); touch(); }, 'stop')));
    state.addEventListener('change', () => { lists[state.value].append(el); touch(); state.focus(); });
    return el;
  };
  b.roadmap.forEach((c) => { const el = one(c); lists[val(el, 'state')].append(el); });
  STATES.forEach(([k]) => { counts[k].textContent = lists[k].children.length; });
  if (item) spot(STATES.flatMap(([k]) => [...lists[k].children]).find((el) => el.dataset.id === item));   // opened from a search result
  return [f.first,
    section('Cards', 'Type in a card to change it. The select moves it to another column, Up and Down change its place.', link('Open the roadmap', 'https://flexmywork.com/roadmap', 'quiet')),
    h('div', { class: 'cols', oninput: f.touch }, STATES.map(([k, name]) => h('section', { class: 'col', 'data-state': k }, h('h3', null, name, counts[k]), lists[k],
      h('button', { class: 'btn dash', type: 'button', onclick: () => { const el = one({ state: k }); lists[k].append(el); touch(); el.querySelector('[name=title]').focus(); } }, 'Add a card')))),
    f.bar];
}

// Changelog: newest first. Each entry folds shut to its date and title.
function changelog(d, item) {
  const b = d.board || FIRST;
  const log = h('div', { class: 'tl' }), count = h('span', { class: 'pill plain' });
  const f = frame(d, 'changelog', () => ({ roadmap: b.roadmap, changelog: [...log.children].map((el) => ({ id: el.dataset.id || undefined, date: val(el, 'date'), title: val(el, 'title'), points: val(el, 'points').split('\n') })) }));
  const touch = () => { count.textContent = log.children.length; f.touch(); };
  const sort = () => [...log.children].sort((x, y) => val(y, 'date').localeCompare(val(x, 'date'))).forEach((el) => log.append(el));
  const one = (x) => {
    const date = h('input', { type: 'date', name: 'date', value: x.date || today() }), title = input({ name: 'title', value: x.title || '', placeholder: 'What this release is', maxlength: 100 });
    const t = area({ name: 'points', rows: 4, placeholder: 'What changed, one line each' }, (x.points || []).join('\n'));
    const sDate = h('time'), sTitle = h('b'), sCount = h('span');
    const el = h('details', { class: 'le', 'data-id': x.id || '' }, h('summary', null, sDate, sTitle, sCount),
      h('div', { class: 'le-body' }, h('div', { class: 'line' }, h('label', { class: 'f date' }, 'Date', date), field('Title', title)), field('What changed', t, 'One line for each thing that changed.'),
        h('div', { class: 'bar' }, small('Remove this entry', () => { el.remove(); touch(); }, 'stop'))));
    const label = () => { const lines = t.value.split('\n').filter((s) => s.trim()).length; sDate.textContent = day(date.value); sTitle.textContent = title.value.trim() || 'No title yet'; sCount.textContent = lines === 1 ? '1 change' : `${lines} changes`; };
    [date, title, t].forEach((i) => i.addEventListener('input', label)); date.addEventListener('blur', sort);
    label(); return el;
  };
  log.append(...b.changelog.map(one)); sort(); if (log.firstChild) log.firstChild.open = true;
  const hit = item && [...log.children].find((el) => el.dataset.id === item);
  if (hit) { hit.open = true; spot(hit); }
  count.textContent = log.children.length;
  log.addEventListener('input', f.touch);
  const fold = (open) => () => [...log.children].forEach((el) => { el.open = open; });
  return [f.first,
    section(['Entries ', count], 'Newest first. One entry for each release.', small('Open all', fold(true), 'quiet'), small('Close all', fold(false), 'quiet'), link('Open the changelog', 'https://flexmywork.com/changelog', 'quiet'),
      button('Add an entry', '', () => { const el = one({}); el.open = true; log.prepend(el); sort(); touch(); el.querySelector('[name=title]').focus(); }, 'plus')),
    log, f.bar];
}

export const roadmapSection = { id: 'roadmap', title: 'Roadmap', icon: 'roadmap', lede: 'The cards on the public roadmap, and the votes on each.', load: async ({ item } = {}) => roadmap(await api('content'), item) };
export const changelogSection = { id: 'changelog', title: 'Changelog', icon: 'changelog', lede: 'What shipped, by date, as the public changelog shows it.', load: async ({ item } = {}) => changelog(await api('content'), item) };
