// Search everything: the box at the top of the sidebar. Press / or Ctrl K (Cmd K on a Mac).
// Sections and actions are matched here at once, by name. After a short wait the same words are sent to
// the admin API (POST search), which looks across users, accounts, messages, the guestbook, newsletters,
// blog posts, the roadmap and the changelog, and gives back a few of each. Choosing one opens its page on that item.
import { h, icon, kbd, modal } from './ui.js';
import { api } from './api.js';

const KINDS = { user: ['Users', 'users'], account: ['Accounts', 'accounts'], message: ['Messages', 'messages'], note: ['Guestbook', 'guestbook'], newsletter: ['Newsletters', 'newsletter'], post: ['Blog posts', 'blog'], roadmap: ['Roadmap', 'roadmap'], changelog: ['Changelog', 'changelog'] };
const WAIT = 250, MIN = 2;
let up = false;

/** sections: every section of the console. go(id, item, press) opens one. extra: [{ title, detail, icon, run }]. */
export function palette(sections, go, extra = []) {
  if (up) return; up = true;
  const m = modal('Search everything', 'pal');
  const box = h('input', { type: 'search', placeholder: 'Search pages, people, messages, posts', 'aria-label': 'Search everything', autocomplete: 'off', spellcheck: 'false', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'pal-list', 'aria-autocomplete': 'list' });
  const list = h('div', { class: 'pal-list', id: 'pal-list', role: 'listbox', 'aria-label': 'Results' }), note = h('p', { class: 'pal-note', role: 'status' });
  let rows = [], at = 0, found = [], state = '', timer, turn = 0;
  const here = [
    ...sections.map((s) => ({ group: 'Go to', title: s.title, detail: s.lede, icon: s.icon, run: () => go(s.id) })),
    ...sections.flatMap((s) => (s.commands || []).map(([title, press]) => ({ group: 'Actions', title, detail: 'In ' + s.title, icon: 'plus', run: () => go(s.id, '', press) }))),
    ...extra.map((x) => ({ group: 'Actions', ...x })),
  ];
  const pickAt = (i) => { at = Math.max(0, Math.min(rows.length - 1, i)); rows.forEach((r, n) => r.el.setAttribute('aria-selected', String(n === at))); const r = rows[at]; if (r) { box.setAttribute('aria-activedescendant', r.el.id); r.el.scrollIntoView({ block: 'nearest' }); } else box.removeAttribute('aria-activedescendant'); };
  const run = (r) => { if (!r) return; m.close(); r.run(); };
  const draw = () => {
    const q = box.value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    const local = here.filter((x) => words.every((w) => (x.title + ' ' + (x.group === 'Go to' ? x.detail : '')).toLowerCase().includes(w)))
      .sort((a, b) => (b.title.toLowerCase().startsWith(q) - a.title.toLowerCase().startsWith(q)));
    const all = [...(q ? local.slice(0, 8) : local), ...found];
    rows = []; list.textContent = '';
    let group = '';
    for (const x of all) {
      if (x.group !== group) { group = x.group; list.append(h('h3', { role: 'presentation' }, group)); }
      const n = rows.length, el = h('div', { class: 'pal-row', role: 'option', id: 'pal-' + n, 'aria-selected': 'false', onclick: () => run(x), onmousemove: () => { if (at !== n) pickAt(n); } },
        icon(x.icon, 18), h('div', null, h('b', null, x.title), x.detail && h('span', null, x.detail)), h('em', { 'aria-hidden': 'true' }, icon('enter', 14)));
      rows.push({ el, run: x.run }); list.append(el);
    }
    note.className = 'pal-note' + (state === 'wait' ? ' wait' : '');
    note.textContent = state === 'wait' ? 'Searching everything' : state === 'bad' ? 'The search did not answer. Pages and actions still work.'
      : !rows.length ? (q.length < MIN ? 'Nothing by that name. Type one more letter to search everything.' : 'Nothing matches. Try another word, or part of an address.')
      : q.length >= MIN && !found.length && state === 'done' ? 'Nothing else matches in users, accounts, messages, notes, newsletters, posts, the roadmap or the changelog.' : '';
    note.hidden = !note.textContent;
    pickAt(Math.min(at, Math.max(0, rows.length - 1)));
  };
  const ask = () => {
    const q = box.value.trim(), mine = ++turn;
    clearTimeout(timer); found = []; at = 0;
    if (q.length < MIN) { state = ''; return draw(); }
    state = 'wait'; draw();
    timer = setTimeout(async () => {
      try {
        const d = await api('search', { q });
        if (mine !== turn) return;   // an answer to older words
        found = (d.results || []).filter((r) => KINDS[r.kind]).map((r) => ({ group: KINDS[r.kind][0], title: r.title, detail: r.detail, icon: KINDS[r.kind][1], run: () => go(r.section, r.id) }));
        state = 'done';
      } catch (e) { if (mine !== turn || e.message === 'signed out') return; state = 'bad'; }
      draw();
    }, WAIT);
  };
  box.addEventListener('input', ask);
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); pickAt(at + 1 >= rows.length ? 0 : at + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); pickAt(at - 1 < 0 ? rows.length - 1 : at - 1); }
    else if (e.key === 'Home' && !box.value) { e.preventDefault(); pickAt(0); }
    else if (e.key === 'End' && !box.value) { e.preventDefault(); pickAt(rows.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); run(rows[at]); }
  });
  draw();
  m.show(h('div', { class: 'pal-box' }, icon('search', 18), box, kbd('Esc')), list, note,
    h('footer', null, h('span', null, kbd('↑'), kbd('↓'), ' to move'), h('span', null, kbd('Enter'), ' to open'), h('span', { class: 'grow' }), h('span', null, 'Pages by name. People, messages and posts by their words.')))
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
