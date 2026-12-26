// Roadmap and Changelog: two pages over one stored thing. Both read GET content and save with the one
// POST content call, which carries both lists; the page that saves sends the other list back as it was read.
// The roadmap is a board: drag a card by its handle to another column or another place, or use Alt and the
// arrow keys on the handle. The changelog is a list of entries; each is written in the writer, with pictures.
import { h, num, when, day, today, pill, chip, button, link, input, area, field, section, seg, say, spot, icon, choice, datePick, empty, card, modal, sure } from '../ui.js';
import { api } from '../api.js';
import { open, paint } from '../shell.js';
import { writer } from '../editor.js';

const FIRST = { roadmap: [{ title: 'The work log, with sign in', note: 'Write a line a day. Your log is yours alone.', state: 'building', release: 'Launch, 1 January 2027' }, { title: 'A resume from your log', note: 'Built only from what you logged.', state: 'planned', release: 'After launch' }],
  changelog: [{ date: '2026-12-25', title: 'The site and the waitlist', points: ['Join the list for the launch on 1 January 2027.'], status: 'published' }] };
const STATES = [['building', 'Building now'], ['planned', 'Next'], ['later', 'Later']];
const TYPES = [['feature', 'Feature', 'feature'], ['improvement', 'Improvement', 'improvement'], ['bug', 'Bug', 'bug'], ['idea', 'Idea', 'idea']];
const TYPE_OF = { plan: 'feature', fix: 'bug', idea: 'idea' };
const TAGS = [['new', 'New'], ['improved', 'Improved'], ['fixed', 'Fixed']];
const tool = (name, label, run, cls = '') => h('button', { class: 'btn quiet sm icon ' + cls, type: 'button', title: label, 'aria-label': label, onclick: run }, icon(name, 15));

// ---- How the public page will read: the same words, in the same order, before anything is saved ----
const TYPE_NAME = { feature: 'Feature', improvement: 'Improvement', bug: 'Bug', idea: 'Idea' };
function previewRoadmap(cards, votes) {
  const m = modal('The roadmap, as the site will show it', 'wide');
  m.show(m.head, h('p', { class: 'muted' }, 'The cards as they are on this page now, saved or not. The site draws them in its own style; the words, the order and the columns are these.'),
    h('div', { class: 'pv-board' }, STATES.map(([k, name]) => { const mine = cards.filter((c) => c.state === k && c.title.trim());
      return h('section', null, h('h3', null, name, h('span', { class: 'pill plain' }, mine.length)), mine.length ? mine.map((c) => h('article', null, h('small', null, icon(c.type, 13), TYPE_NAME[c.type] || 'Feature'), h('b', null, c.title), c.note && h('p', null, c.note), h('footer', null, h('span', null, c.release), h('span', null, c.id && votes[c.id] ? `${num(votes[c.id])} ${votes[c.id] === 1 ? 'vote' : 'votes'}` : 'no votes yet')))) : h('p', { class: 'muted' }, 'Nothing here.')); })),
    h('footer', null, h('span', { class: 'muted grow' }, 'A card with no title is left out when you save.'), link('Open the live roadmap', 'https://flexmywork.com/roadmap', 'quiet'), button('Done', 'pri', () => m.close(true))));
}
function previewLog(entries) {
  const m = modal('The changelog, as the site will show it', 'wide'), out = entries.filter((x) => x.status !== 'draft');
  m.show(m.head, h('p', { class: 'muted' }, `Published entries only, newest first. ${entries.length - out.length ? `${entries.length - out.length} ${entries.length - out.length === 1 ? 'draft is' : 'drafts are'} left out.` : 'There are no drafts.'}`),
    h('div', { class: 'pv-log' }, out.length ? out.map((x) => h('article', null, h('time', null, day(x.date)), h('div', null, h('b', null, x.title, (x.tags || []).map((t) => chip((TAGS.find((y) => y[0] === t) || [t, t])[1]))),
      h('ul', null, (x.points || []).map((p) => h('li', null, p))), (x.pictures || []).length ? h('div', { class: 'pv-pics' }, x.pictures.map((p) => h('img', { src: p.url, alt: p.alt || '', loading: 'lazy' }))) : null))) : h('p', { class: 'muted' }, 'Nothing is published yet.')),
    h('footer', null, h('span', { class: 'grow' }), link('Open the live changelog', 'https://flexmywork.com/changelog', 'quiet'), button('Done', 'pri', () => m.close(true))));
}

// ---- Roadmap ----
function roadmap(d, item) {
  const b = d.board || FIRST, votes = d.votes || {};
  const lists = Object.fromEntries(STATES.map(([k, name]) => [k, h('div', { class: 'board-list', 'data-state': k, role: 'list', 'aria-label': name })])), counts = Object.fromEntries(STATES.map(([k]) => [k, h('span', { class: 'pill plain' })]));
  const mark = pill('draft', 'Not saved yet'); mark.hidden = true;
  const cards = () => STATES.flatMap(([k]) => [...lists[k].querySelectorAll('.bc')]);
  const touch = () => { STATES.forEach(([k]) => { counts[k].textContent = lists[k].querySelectorAll('.bc').length; }); mark.hidden = false; };
  const line = h('div', { class: 'board-drop', 'aria-hidden': 'true' });
  let dragged = null;
  const one = (c, openIt = false) => {
    const n = c.id ? votes[c.id] || 0 : 0;
    const type = choice(TYPES, TYPES.some((t) => t[0] === c.type) ? c.type : TYPE_OF[c.kind] || 'feature', { label: 'Type', small: true, onPick: () => touch() });
    const title = input({ class: 'ttl', value: c.title || '', placeholder: 'Title of the card', maxlength: 80, 'aria-label': 'Title' });
    const note = area({ rows: 3, placeholder: 'One sentence about it', maxlength: 240, 'aria-label': 'One sentence about it' }, c.note || '');
    const release = input({ value: c.release || '', placeholder: 'When, in words', maxlength: 40, 'aria-label': 'When, in words' });
    const peek = h('p', { class: 'bc-peek' }), body = h('div', { class: 'bc-body' });
    const fold = tool('fold', 'Show or hide the details', () => shut(!el.classList.contains('shut')), 'bc-fold');
    const shut = (on) => { el.classList.toggle('shut', on); body.hidden = on; peek.hidden = !on; peek.textContent = [release.value.trim(), note.value.trim()].filter(Boolean).join(' · ') || 'No details yet'; fold.setAttribute('aria-expanded', String(!on)); };
    const col = () => el.parentElement.dataset.state, at = () => STATES.findIndex((s) => s[0] === col());
    const go = (dir) => { const to = STATES[at() + dir]; if (!to) return; lists[to[0]].append(el); touch(); grip.focus(); say(`Moved to ${to[1]}.`); };
    const step = (dir) => { const sib = dir < 0 ? el.previousElementSibling : el.nextElementSibling; if (!sib) return; dir < 0 ? sib.before(el) : sib.after(el); touch(); grip.focus(); };
    const grip = h('button', { type: 'button', class: 'bc-grip', title: 'Drag to move. Or hold Alt and press the arrow keys.', 'aria-label': 'Move this card. Hold Alt and press the arrow keys.' }, icon('grip', 16));
    grip.addEventListener('keydown', (e) => { if (!e.altKey) return; const k = { ArrowUp: () => step(-1), ArrowDown: () => step(1), ArrowLeft: () => go(-1), ArrowRight: () => go(1) }[e.key]; if (k) { e.preventDefault(); k(); } });
    grip.addEventListener('pointerdown', () => { el.draggable = true; });
    const el = h('article', { class: 'bc', 'data-id': c.id || '', role: 'listitem' },
      h('header', null, grip, type, h('span', { class: 'grow' }), c.id ? pill(n ? 'on plain' : 'plain', n === 1 ? '1 vote' : `${num(n)} votes`) : pill('new', 'New card'), fold),
      title, peek, body);
    body.append(note, release, h('footer', null, tool('left', 'Move to the column on the left', () => go(-1)), tool('up', 'Move up', () => step(-1)), tool('down', 'Move down', () => step(1)), tool('right', 'Move to the column on the right', () => go(1)), h('span', { class: 'grow' }),
      h('button', { class: 'btn sm stop', type: 'button', onclick: () => { const home = el.parentElement, next = el.nextElementSibling; el.remove(); touch();
        say(`Card removed${n ? `, with its ${n === 1 ? 'vote' : num(n) + ' votes'} once you save` : ''}.`, false, { label: 'Undo', run: () => { next && next.parentElement === home ? next.before(el) : home.append(el); touch(); grip.focus(); } }); } }, 'Remove')));
    el.addEventListener('dragstart', (e) => { dragged = el; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', title.value); });
    el.addEventListener('dragend', () => { el.draggable = false; el.classList.remove('dragging'); line.remove(); dragged = null; document.querySelectorAll('.col.over').forEach((x) => x.classList.remove('over')); });
    el._read = () => ({ id: el.dataset.id || undefined, title: title.value, note: note.value.replace(/\s*\n\s*/g, ' '), release: release.value, type: type.value, state: col() });
    shut(!openIt);
    return el;
  };
  STATES.forEach(([k]) => {
    const list = lists[k];
    list.addEventListener('dragover', (e) => {
      if (!dragged) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      const after = [...list.querySelectorAll('.bc:not(.dragging)')].find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      after ? after.before(line) : list.append(line);
      document.querySelectorAll('.col.over').forEach((x) => x.classList.remove('over')); list.closest('.col').classList.add('over');
    });
    list.addEventListener('drop', (e) => { if (!dragged) return; e.preventDefault(); line.replaceWith(dragged); touch(); });
  });
  b.roadmap.forEach((c) => lists[STATES.some((s) => s[0] === c.state) ? c.state : 'planned'].append(one(c)));
  STATES.forEach(([k]) => { counts[k].textContent = lists[k].children.length; });
  const hit = item && cards().find((el) => el.dataset.id === item);   // opened from a search result
  if (hit) { hit.querySelector('.bc-fold').click(); spot(hit); }
  const foldAll = (on) => () => cards().forEach((el) => { if (el.classList.contains('shut') !== on) el.querySelector('.bc-fold').click(); });
  const save = button('Save and show on the site', 'pri', async () => {
    const next = cards().map((el) => el._read()), kept = new Set(next.map((c) => c.id).filter(Boolean)), gone = b.roadmap.filter((c) => c.id && !kept.has(c.id)), lost = gone.reduce((a, c) => a + (votes[c.id] || 0), 0);
    if (gone.length && !(await sure({ title: 'Save the roadmap', go: 'Save and show on the site', text: [`${gone.length === 1 ? 'One card is' : gone.length + ' cards are'} taken off the public roadmap:`, h('ul', { class: 'where' }, gone.map((c) => h('li', null, c.title))), lost ? `They have ${num(lost)} ${lost === 1 ? 'vote' : 'votes'} between them. The votes stay counted but are no longer shown.` : 'None of them has a vote.'] }))) return;
    await api('content', { roadmap: next, changelog: b.changelog }); say('Saved. The site shows it within a minute.'); open('roadmap'); }, 'check');
  return [!d.board && h('p', { class: 'alert' }, 'Nothing has been saved from here yet, so the site shows what it was built with. Saving here replaces it.'),
    section('The board', 'Drag a card by its handle, or put the keys on the handle and hold Alt with an arrow. A card keeps its votes when it moves or is renamed.', button('Open all', 'quiet sm', foldAll(false)), button('Close all', 'quiet sm', foldAll(true)), button('Preview', 'sm', () => previewRoadmap(cards().map((el) => el._read()), votes), 'eye'), link('Open the roadmap', 'https://flexmywork.com/roadmap', 'quiet')),
    h('div', { class: 'board', oninput: () => { mark.hidden = false; } }, STATES.map(([k, name]) => h('section', { class: 'col', 'data-state': k }, h('h3', null, name, counts[k]), lists[k],
      h('button', { class: 'btn dash', type: 'button', onclick: () => { const el = one({ state: k }, true); lists[k].append(el); touch(); el.querySelector('.ttl').focus(); } }, icon('plus', 15), 'Add a card')))),
    h('div', { class: 'savebar' }, mark, h('span', { class: 'muted grow' }, d.updatedAt ? 'Last saved ' + when(d.updatedAt) + '.' : 'Not saved from here yet.', ' Nothing changes on the site until you save.'), save)];
}

// ---- Changelog ----
const bodyOf = (x) => x.body || (x.points || []).map((p) => '- ' + p).join('\n');
const picsIn = (md) => (String(md || '').match(/!\[[^\]]*\]\(/g) || []).length;

function changelog(d, item) {
  const b = d.board || FIRST;
  let entries = [...b.changelog].sort((x, y) => String(y.date).localeCompare(String(x.date)));   // newest first; entries of one day keep their order
  const store = async (next, word, undo) => { const r = await api('content', { roadmap: b.roadmap, changelog: next }); paint(changelog({ ...d, board: r.board, updatedAt: r.updatedAt })); say(word, false, undo); };
  const edit = (x, isNew) => paint(entry(d, b, entries, x, isNew));
  const rowOf = (x, i) => {
    const same = (j) => entries[j] && entries[j].date === x.date, swap = (j) => { const next = [...entries]; [next[i], next[j]] = [next[j], next[i]]; return store(next, 'Order saved.'); };
    const pics = picsIn(x.body), lines = (x.points || []).length;
    return h('article', { class: 'lg', 'data-id': x.id || '' },
      h('time', null, day(x.date)),
      h('div', { class: 'lg-main' }, h('h3', null, x.title, pill(x.status === 'draft' ? 'draft' : 'published', x.status === 'draft' ? 'Draft' : 'Published'), (x.tags || []).map((t) => chip((TAGS.find((y) => y[0] === t) || [t, t])[1]))),
        h('p', { class: 'muted' }, (x.points || [])[0] || 'No words yet.'), h('small', null, `${lines} ${lines === 1 ? 'line' : 'lines'}` + (pics ? ` · ${pics} ${pics === 1 ? 'picture' : 'pictures'}` : ''))),
      h('div', { class: 'lg-acts' }, same(i - 1) && tool('up', 'Show it before the other entry of the same day', () => swap(i - 1)), same(i + 1) && tool('down', 'Show it after the other entry of the same day', () => swap(i + 1)),
        button('Edit', 'sm', () => edit(x, false), 'edit'), button('Delete', 'quiet sm', () => { const was = entries; return store(entries.filter((y) => y !== x), x.status === 'draft' ? 'Draft deleted.' : 'Entry deleted. It is off the changelog.', { label: 'Undo', run: () => store(was, 'Entry put back.') }); }, 'trash')));
  };
  const list = h('div', { class: 'tl lgs' }, entries.map(rowOf));
  const hit = item && [...list.children].find((el) => el.dataset.id === item);
  if (hit) spot(hit);
  const add = () => edit({ date: today(), title: '', status: 'draft', tags: [], body: '' }, true);
  const drafts = entries.filter((x) => x.status === 'draft').length;
  return [!d.board && h('p', { class: 'alert' }, 'Nothing has been saved from here yet, so the site shows what it was built with. Saving an entry here replaces it.'),
    section(['Entries ', h('span', { class: 'pill plain' }, entries.length)], drafts ? `Newest first. ${drafts === 1 ? 'One draft is' : drafts + ' drafts are'} only seen here.` : 'Newest first. One entry for each release.', button('Preview', 'sm', () => previewLog(entries), 'eye'), link('Open the changelog', 'https://flexmywork.com/changelog', 'quiet'), button('New entry', 'pri', add, 'plus')),
    h('button', { class: 'btn dash lg-add', type: 'button', onclick: add, 'aria-label': 'Write a new entry' }, icon('plus', 18), 'Write what shipped'),
    entries.length ? list : empty('No entries yet.', 'Write the first one when something ships.')];
}

// one entry, open in the writer
function entry(d, b, entries, x, isNew) {
  const title = h('input', { type: 'text', class: 'doc-title', value: x.title || '', maxlength: 100, placeholder: 'What this release is', 'aria-label': 'Title' });
  const date = datePick({ value: x.date || today(), label: 'Date of the release' });
  let status = x.status === 'draft' ? 'draft' : 'published'; const tags = new Set(x.tags || []);
  const tagRow = h('div', { class: 'chips', role: 'group', 'aria-label': 'What kind of change' }, TAGS.map(([k, name]) => { const t = h('button', { type: 'button', class: 'chip pick', 'aria-pressed': String(tags.has(k)), onclick: () => { tags.has(k) ? tags.delete(k) : tags.add(k); t.setAttribute('aria-pressed', String(tags.has(k))); dirty(); } }, name); return t; }));
  const w = writer({ kind: 'email', value: bodyOf(x), view: 'write', onChange: () => dirty() });
  let changed = false;
  const dirty = () => { changed = true; w.setState('dirty', 'Not saved yet.'); };
  w.setState('saved', isNew ? 'A new entry. Nothing is saved until you press Save.' : 'As it was saved.');
  title.addEventListener('input', dirty); date.addEventListener('input', dirty);
  const back = async () => { if (changed && !(await sure({ title: 'Leave without saving', go: 'Leave', kind: 'stop', text: ['What you changed in this entry is lost. The entry stays as it was last saved.'] }))) return; paint(changelog(d)); };
  const save = async () => {
    const problems = w.problems(); if (problems.length) throw new Error(problems[0]);
    if (title.value.trim().length < 3) { title.focus(); throw new Error('Give the entry a title.'); }
    if (!w.value().trim()) { w.focus(); throw new Error('Write what changed.'); }
    const mine = { id: x.id, title: title.value.trim(), date: date.value || today(), status, tags: [...tags], body: w.value() };
    const next = isNew ? [mine, ...entries] : entries.map((y) => (y === x ? mine : y));
    const r = await api('content', { roadmap: b.roadmap, changelog: next });
    say(status === 'draft' ? 'Saved as a draft. Only you see it.' : 'Saved. The changelog shows it within a minute.');
    paint(changelog({ ...d, board: r.board, updatedAt: r.updatedAt }));
  };
  return [h('div', { class: 'bar' }, button('Back to the entries', '', back, 'back')),
    h('div', { class: 'doc lg-doc' }, title,
      card(null, h('div', { class: 'line' }, h('div', { class: 'f' }, 'Date', date), h('div', { class: 'f' }, 'Who sees it', seg([['draft', 'Draft'], ['published', 'Published']], status, (v) => { status = v; dirty(); }, 'Draft or published')), h('div', { class: 'f grow' }, 'Kind of change', tagRow))),
      w.el,
      h('p', { class: 'muted' }, 'The changelog shows your lines one under the other, and the pictures, screenshots and GIFs under them. Add one with / and Picture, or drop it on the page.'),
      h('div', { class: 'savebar' }, pill(status, status === 'draft' ? 'Draft' : 'Published'), h('span', { class: 'muted grow' }, 'A draft is only seen here. A published entry shows on flexmywork.com/changelog.'), button('Save', 'pri', save, 'check')))];
}

export const roadmapSection = { id: 'roadmap', title: 'Roadmap', icon: 'roadmap', key: 'r', lede: 'The cards on the public roadmap, and the votes on each.', load: async ({ item } = {}) => roadmap(await api('content'), item) };
export const changelogSection = { id: 'changelog', title: 'Changelog', icon: 'changelog', key: 'c', commands: [['Write a changelog entry', 'New entry']], lede: 'What shipped, by date, as the public changelog shows it.', load: async ({ item } = {}) => changelog(await api('content'), item) };
