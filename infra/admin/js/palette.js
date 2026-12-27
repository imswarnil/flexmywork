// Search everything. Press / or Ctrl K (Cmd K on a Mac), or the box at the top of the sidebar.
// It is also where actions start: "write a post", "invite a person", "dark mode", a page by name.
// With nothing typed it shows what was opened lately, then the actions, then the pages. What is kept as "lately" is the
// name of a page, post, newsletter, template, journey, card or entry. Never a person, a case or a chat.
// Pages and actions are matched here at once. After a short wait the same words go to the admin API (POST find), which
// looks across everything and understands filters such as is:paid or country:IN. Tab puts a filter in; the box on the
// right shows the picked result in full.
import { h, icon, kbd, modal, fill, button } from './ui.js';
import { api } from './api.js';

const KINDS = { user: ['Users', 'user'], account: ['Accounts', 'user'], case: ['Cases', 'cases'], message: ['Cases', 'cases'], chat: ['Chat', 'chat'], note: ['Guestbook', 'guestbook'], newsletter: ['Newsletters', 'newsletter'], template: ['Templates', 'templates'], journey: ['Journeys', 'journeys'], post: ['Blog posts', 'blog'], roadmap: ['Roadmap', 'roadmap'], changelog: ['Changelog', 'changelog'], lead: ['Outreach', 'outreach'], media: ['Library', 'library'], help: ['Help', 'help'] };
const WAIT = 140, MIN = 2, RECENT = 'fmw-admin-recent', MAX_RECENT = 6;
const KEEPS = ['post', 'newsletter', 'template', 'journey', 'roadmap', 'changelog'];   // the kinds of result whose title may be kept on this computer
const FILTERS = [['is:paid', 'People on Plus or Pro'], ['is:pro', 'People on Pro'], ['is:active', 'Active in the last week'], ['is:away', 'Away for a month'], ['is:never', 'Have an account, never opened the app'], ['case:open', 'Cases waiting for you'], ['case:high', 'High priority cases'], ['is:draft', 'Drafts'], ['is:published', 'Published posts'], ['country:IN', 'People in India'], ['in:post', 'Only blog posts'], ['in:media', 'Only the library'], ['lead:replied', 'Leads who replied']];
let up = false;

const recent = () => { try { const l = JSON.parse(localStorage.getItem(RECENT) || '[]'); return Array.isArray(l) ? l.filter((x) => x && typeof x.section === 'string').slice(0, MAX_RECENT) : []; } catch { return []; } };
const keep = (x) => { try { localStorage.setItem(RECENT, JSON.stringify([x, ...recent().filter((y) => y.section !== x.section || (y.id || '') !== (x.id || ''))].slice(0, MAX_RECENT))); } catch { /* not kept */ } };
/** What the search box shows as "lately". section(id): a page was opened from the box. item(result): a search result was. */
export const remember = { section: (id) => keep({ section: id }), item: (r) => { if (KEEPS.includes(r.kind)) keep({ section: r.section, id: r.id, title: String(r.title || '').slice(0, 80), kind: r.kind }); }, clear: () => { try { localStorage.removeItem(RECENT); } catch { /* nothing kept */ } } };

// the words that were looked for, marked in a piece of text
const marked = (text, words) => {
  const t = String(text ?? ''), low = t.toLowerCase(), hits = [];
  for (const w of words) { let i = low.indexOf(w); while (w && i >= 0) { hits.push([i, i + w.length]); i = low.indexOf(w, i + w.length); } }
  hits.sort((a, b) => a[0] - b[0]);
  const out = []; let at = 0;
  for (const [a, b] of hits) { if (a < at) continue; out.push(t.slice(at, a), h('mark', null, t.slice(a, b))); at = b; }
  return [...out, t.slice(at)].filter(Boolean);
};

/** sections: every section of the console. go(id, item, press) opens one. extra: [{ title, detail, icon, run }]. old: older names of sections. */
export function palette(sections, go, extra = [], old = {}) {
  if (up) return; up = true;
  const m = modal('Search everything', 'pal');
  const box = h('input', { type: 'search', placeholder: 'Search, or type what you want to do', 'aria-label': 'Search everything', autocomplete: 'off', spellcheck: 'false', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'pal-list', 'aria-autocomplete': 'list' });
  const list = h('div', { class: 'pal-list', id: 'pal-list', role: 'listbox', 'aria-label': 'Results' }), see = h('aside', { class: 'pal-see', hidden: '', 'aria-live': 'off' }), busy = h('span', { class: 'pal-spin', hidden: '', role: 'status', 'aria-label': 'Searching' });
  let rows = [], at = 0, found = [], state = '', timer, turn = 0;
  const byId = Object.fromEntries(sections.map((s) => [s.id, s])), sec = (id) => byId[old[id] || id];
  const here = () => [
    ...sections.flatMap((s) => (s.commands || []).map(([title, press, ic]) => ({ group: 'Actions', title, detail: 'In ' + s.title, icon: ic || 'plus', run: () => go(s.id, '', press) }))),
    ...extra.map((x) => ({ group: 'Actions', ...x })),
    ...sections.map((s) => ({ group: 'Go to', title: s.title, detail: s.lede || '', icon: s.icon, keys: s.key ? ['g', s.key] : null, run: () => go(s.id) })),
  ];
  const lately = () => recent().filter((x) => sec(x.section)).map((x) => ({ group: 'Opened lately', title: x.title || sec(x.section).title, detail: x.title ? (KINDS[x.kind] || [sec(x.section).title])[0] : 'Page', icon: x.title ? (KINDS[x.kind] || [])[1] || 'clock' : sec(x.section).icon, run: () => go(old[x.section] || x.section, x.id || '') }));
  const words = () => box.value.trim().toLowerCase().split(/\s+/).filter((w) => w && !/^[a-z]+:/.test(w));
  const pickAt = (i, move = true) => {
    at = Math.max(0, Math.min(rows.length - 1, i)); rows.forEach((r, n) => r.el.setAttribute('aria-selected', String(n === at)));
    const r = rows[at]; if (!r) { box.removeAttribute('aria-activedescendant'); return; }
    box.setAttribute('aria-activedescendant', r.el.id); if (move) r.el.scrollIntoView({ block: 'nearest' });
    const w = words();
    if (!see.hidden) fill(see, h('span', { class: 'pal-ic' }, icon(r.icon, 22)), h('h4', null, marked(r.title, w)), r.kind && h('div', { class: 'chips' }, h('span', { class: 'pill plain' }, r.group)), r.detail && h('p', null, marked(r.detail, w)), button(r.kind ? 'Open' : r.group === 'Actions' ? 'Run' : 'Go', 'sm', () => run(r), 'enter'));
  };
  const run = (r) => { if (!r) return; if (r.fill) { box.value = r.fill + ' '; box.focus(); return ask(); } m.close(); r.run(); };
  const draw = () => {
    const q = box.value.trim().toLowerCase(), w = words(), filtered = /(^|\s)[a-z]+:\S/.test(q), last = q.split(/\s+/).at(-1) || '';
    const local = filtered ? [] : here().filter((x) => w.every((y) => (x.title + ' ' + (x.group === 'Go to' ? x.detail : '')).toLowerCase().includes(y)))
      .sort((a, b) => (b.title.toLowerCase().startsWith(q) - a.title.toLowerCase().startsWith(q)));
    const tips = last.length > 1 && !box.value.endsWith(' ') ? FILTERS.filter(([f]) => f.startsWith(last) && f !== last).slice(0, 4).map(([f, t]) => ({ group: 'Filters', title: f, detail: t, icon: 'filter', fill: (q.slice(0, -last.length) + f).trim() })) : [];
    const all = [...tips, ...(q ? local.slice(0, found.length ? 4 : 8) : [...lately(), ...local]), ...found];
    see.hidden = !(found.length && matchMedia('(min-width: 900px)').matches); m.dlg.classList.toggle('seen', !see.hidden);
    rows = []; list.textContent = '';
    if (!q) list.append(h('div', { class: 'pal-hints' }, FILTERS.slice(0, 6).map(([f, t]) => h('button', { type: 'button', class: 'chip', 'data-tip': t, onclick: () => { box.value = f + ' '; box.focus(); ask(); } }, f))));
    let group = '';
    for (const x of all) {
      if (x.group !== group) { group = x.group; list.append(h('h3', { role: 'presentation' }, group)); }
      const n = rows.length, el = h('div', { class: 'pal-row', role: 'option', id: 'pal-' + n, 'aria-selected': 'false', onclick: () => run(x), onmousemove: () => { if (at !== n) pickAt(n, false); } },
        h('span', { class: 'pal-ic' }, icon(x.icon, 16)), h('div', null, h('b', null, marked(x.title, w)), x.detail && h('span', null, marked(x.detail, w))), x.keys && h('span', { class: 'pal-keys', 'aria-hidden': 'true' }, x.keys.map((k) => kbd(k))), h('em', { 'aria-hidden': 'true' }, icon('enter', 14)));
      rows.push({ ...x, el }); list.append(el);
    }
    busy.hidden = state !== 'wait';
    const words2 = state === 'bad' ? 'The search did not answer. Pages and actions still work.' : !rows.length && state !== 'wait' ? (q.length < MIN ? 'Type one more letter to search everything.' : 'Nothing matches. Try another word, part of an address, or a filter such as is:paid.') : '';
    if (words2) list.append(h('div', { class: 'pal-note', role: 'status' }, icon(state === 'bad' ? 'warn' : 'search', 22), h('span', null, words2)));
    pickAt(Math.min(at, Math.max(0, rows.length - 1)));
  };
  const ask = () => {
    const q = box.value.trim(), mine = ++turn;
    clearTimeout(timer); at = 0;
    if (q.length < MIN) { state = ''; found = []; return draw(); }
    state = 'wait'; found = found.filter((r) => words().every((w) => `${r.title} ${r.detail}`.toLowerCase().includes(w))); draw();   // what still fits stays while we ask
    timer = setTimeout(async () => {
      try {
        const d = await api('find', { q });
        if (mine !== turn) return;   // an answer to older words
        found = (d.results || []).map((r) => ({ kind: r.kind, group: (KINDS[r.kind] || [r.kind])[0], title: r.title, detail: r.detail, icon: (KINDS[r.kind] || [0, 'info'])[1], run: () => { remember.item(r); go(old[r.section] || r.section, r.id); } }));
        const order = [...new Set(found.map((r) => r.group))]; found.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));   // best first, and each kind together
        state = 'done';
      } catch (e) { if (mine !== turn || e.message === 'signed out') return; state = 'bad'; found = []; }
      draw();
    }, WAIT);
  };
  box.addEventListener('input', ask);
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); pickAt(at + 1 >= rows.length ? 0 : at + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); pickAt(at - 1 < 0 ? rows.length - 1 : at - 1); }
    else if (e.key === 'Tab' && rows[at]?.fill) { e.preventDefault(); run(rows[at]); }
    else if (e.key === 'Home' && !box.value) { e.preventDefault(); pickAt(0); }
    else if (e.key === 'End' && !box.value) { e.preventDefault(); pickAt(rows.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); run(rows[at]); }
  });
  draw();
  m.show(h('div', { class: 'pal-box' }, icon('search', 19), box, busy, h('button', { type: 'button', class: 'btn quiet sm', onclick: () => m.close() }, 'Esc')), h('div', { class: 'pal-mid' }, list, see),
    h('footer', null, h('span', null, kbd('↑'), kbd('↓'), ' move'), h('span', null, kbd('Enter'), ' open'), h('span', null, kbd('Tab'), ' take a filter'), h('span', { class: 'grow' }), h('span', null, 'One wrong letter is fine')))
    .then(() => { up = false; turn++; clearTimeout(timer); });
  box.focus();
}

/** The keys that open it from anywhere: / when not typing, and Ctrl K or Cmd K. */
export function paletteKeys(openIt) {
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const t = e.target, typing = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) { e.preventDefault(); openIt(); }
    else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); openIt(); }
  });
}
