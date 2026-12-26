// The roadmap and the changelog are one stored thing. This file holds it for both pages: reading, saving one
// at a time in order, the words for types and states, and the form of one card.
import { h, icon, num, fill, ago, button, iconButton, select, input, area, field, grows, counter, datePick, tagInput, toggleRow, drawer, sure, say, choice } from '../../ui.js';
import { api } from '../../api.js';
import { choosePicture } from '../../picture.js';
import { letter } from './bits.js';

export const TYPES = [['feature', 'Feature', 'feature'], ['improvement', 'Improvement', 'improvement'], ['bug', 'Bug', 'bug'], ['idea', 'Idea', 'idea']];
export const STATUS = [['idea', 'Idea', 'idea', 'later'], ['planned', 'Planned', 'calendar', 'planned'], ['building', 'Building', 'tools', 'building'], ['testing', 'Testing', 'flask', 'building'], ['done', 'Done', 'ok', 'done']];
export const COLUMNS = [['later', 'Later', ''], ['planned', 'Next', 'info'], ['building', 'Now', 'hot'], ['done', 'Done', 'good']];
export const PRIORITY = [['high', 'High', 'flag'], ['normal', 'Normal', 'minus'], ['low', 'Low', 'down']];
const KIND = { plan: 'feature', fix: 'bug', idea: 'idea' };
export const typeOf = (c) => TYPES.find((t) => t[0] === (c.type || KIND[c.kind])) || TYPES[0];
export const colOf = (c) => (c.status === 'done' ? 'done' : COLUMNS.some((x) => x[0] === c.state) ? c.state : 'planned');
/** the status that goes with a column, unless the card has one that fits it already */
export const statusIn = (col, c = {}) => (STATUS.find((s) => s[0] === c.status)?.[3] === col ? c.status : STATUS.find((s) => s[3] === col)[0]);
export const statusOf = (c) => STATUS.find((s) => s[0] === statusIn(colOf(c), c));
export const YOUTUBE = /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)[A-Za-z0-9_-]{6,}/;
// What the site was built with (apps/web/src/data/board.ts), shown until something is saved here. The ids are the same, so votes stay.
export const FIRST = { roadmap: [{ id: 'work-log', title: 'The work log, with sign in', note: 'Write a line a day. Your log is yours alone.', type: 'feature', state: 'building', release: 'Launch, 1 January 2027' }, { id: 'resume-from-log', title: 'A resume from your log', note: 'Built only from what you logged.', type: 'feature', state: 'planned', release: 'After launch' }],
  changelog: [{ id: 'waitlist', date: '2026-12-25', title: 'The site and the waitlist', points: ['Join the list for the launch on 1 January 2027.', 'Leave a note in the guestbook, vote on the roadmap, and try the typing game.', 'The code is open source.'], status: 'published' }] };
export const firstTime = () => h('p', { class: 'note-box' }, icon('info', 17), 'Nothing was saved from here yet. These are the cards and entries the site was built with. Your first change saves them all here.');

/** One saved thing, one save at a time: a second change waits for the first, so none is lost. */
export function store(d) {
  const s = { board: d.board || FIRST, votes: d.votes || {}, never: !d.board, updatedAt: d.updatedAt, busy: 0 };
  let line = Promise.resolve();
  const next = (run) => { s.busy++; s.onBusy?.(); const p = line.then(run); line = p.catch(() => {}); return p.finally(() => { s.busy--; s.onBusy?.(); }); };
  const take = (r) => { if (r.board) s.board = r.board; s.never = false; return r; };
  // one card can only be saved when the whole board was saved once
  const begun = async () => { if (s.never) take(await api('content', s.board)); };
  s.card = (c) => next(async () => (await begun(), take(await api('card', c))));
  s.removeCard = (id) => next(async () => (await begun(), take(await api('card-remove', { id }))));
  s.done = (id) => next(async () => (await begun(), take(await api('card-done', { id }))));
  s.undone = (id) => next(async () => take(await api('card-undo', { id })));
  s.all = (part) => next(async () => take(await api('content', { roadmap: part.roadmap || s.board.roadmap, changelog: part.changelog || s.board.changelog })));
  s.places = (places) => next(async () => { await begun(); const r = await api('cards-place', { places }); for (const p of places) { const c = s.board.roadmap.find((x) => x.id === p.id); if (c) { c.x = p.x; c.y = p.y; } } return r; });
  return s;
}

/** A picture on top, chosen from the library. value is its address or ''. */
export function coverPick(url, onChange, word = 'Add a cover picture') {
  let now = url || ''; const box = h('div', { class: 'cv' });
  const pickOne = async () => { const p = await choosePicture('Choose a cover', { url: now }); if (p) { now = p.url; draw(); onChange(now); } };
  const draw = () => fill(box, now ? [h('img', { src: now, alt: 'The cover' }), h('div', { class: 'cv-acts' }, button('Change', 'sm', pickOne, 'picture'), button('Take away', 'sm', () => { now = ''; draw(); onChange(''); }, 'close'))] : button(word, 'dash', pickOne, 'picture'));
  draw(); Object.defineProperty(box, 'value', { get: () => now }); return box;
}
export const videoField = (value, onChange) => { const el = input({ value: value || '', type: 'url', placeholder: 'https://www.youtube.com/watch?v=', spellcheck: 'false' }), f = field('Video', el, { icon: 'youtube', optional: true, hint: 'A YouTube address. It plays on the site only when somebody presses it.' }); el.addEventListener('input', onChange);
  f.read = () => { const v = el.value.trim(); if (v && !YOUTUBE.test(v)) { f.error('That is not a YouTube address.'); throw new Error('The video needs a YouTube address.'); } return v; }; return f; };

/**
 * One card, open to write. Resolves to null, or { saved } | { removed } | { done }.
 * It opens as a panel on the right and can be made as wide as the window.
 */
export function cardForm(s, c, { isNew = false } = {}) {
  const m = drawer(isNew ? 'New card' : 'Card', 'cf'), votes = c.id ? s.votes[c.id] || 0 : 0; let dirty = false;
  const touch = () => { dirty = true; state.textContent = 'Not saved yet'; };
  const title = grows(area({ class: 'cf-title', rows: 1, maxlength: 80, placeholder: 'What it is, in a few words', 'aria-label': 'Title' }, c.title || '')); title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); note.focus(); } });
  const note = grows(area({ rows: 2, maxlength: 240, placeholder: 'One sentence people read on the roadmap' }, c.note || ''));
  const type = choice(TYPES, typeOf(c)[0], { label: 'Type', onPick: touch }), status = select(STATUS.map((x) => x.slice(0, 3)), statusOf(c)[0], { label: 'Status', onPick: touch }), priority = select(PRIORITY, c.priority || 'normal', { label: 'Priority', onPick: touch });
  const start = datePick({ value: c.start || '', label: 'Start', clear: true, placeholder: 'No date' }), due = datePick({ value: c.due || '', label: 'Due', clear: true, placeholder: 'No date' }), dueField = field('Due', due), release = input({ value: c.logId ? '' : c.release || '', maxlength: 40, placeholder: 'For example: After launch' });
  // the release it is in; the roadmap then shows that release's name. In none, "when" is said in your own words
  const inWords = field('When, in words', release, 'People read this on the roadmap.'), rel = select([['', 'No release yet', 'minus'], ...[...s.board.changelog].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((x) => [x.id, x.title, x.status === 'draft' ? 'calendar' : 'globe', x.status === 'draft' ? 'Planned' : 'Out'])], c.logId || '', { label: 'Release', wide: true, onPick: () => { touch(); inWords.hidden = !!rel.value; } }); inWords.hidden = !!c.logId;
  const known = [...new Set(s.board.roadmap.flatMap((x) => x.tags || []))], tags = tagInput(c.tags || [], { suggest: known, max: 8, onChange: touch });
  const cover = coverPick(c.cover, touch), video = videoField(c.video, touch), words = letter({ kind: 'blog', value: c.details || '', onChange: touch });
  const shown = toggleRow({ title: 'On the public roadmap', icon: 'globe', on: c.public !== false, text: 'Off keeps the card here only.', run: touch });
  const state = h('span', { class: 'muted grow' }, isNew ? 'A new card' : c.doneAt ? `Done ${ago(c.doneAt)}` : `${num(votes)} ${votes === 1 ? 'vote' : 'votes'}`);
  [title, note, release].forEach((el) => el.addEventListener('input', touch)); [start, due].forEach((el) => el.addEventListener('change', touch));
  const close = m.close, leave = async () => { if (dirty && !(await sure({ title: 'Leave without saving?', text: 'What you changed on this card is lost.', go: 'Leave', kind: 'stop' }))) return; close(null); };
  m.dlg.addEventListener('cancel', (e) => { if (e.target === m.dlg) { e.stopImmediatePropagation(); e.preventDefault(); leave(); } }, true);
  let down = null; m.dlg.addEventListener('pointerdown', (e) => { down = e.target; });
  m.dlg.addEventListener('click', (e) => { if (e.target === m.dlg) { e.stopImmediatePropagation(); if (down === m.dlg) leave(); } }, true);
  const wide = iconButton('Make it wide', 'wide', () => { const on = m.dlg.classList.toggle('cf-wide'); fill(wide, icon(on ? 'narrow' : 'wide', 16), h('span', null, on ? 'Make it small' : 'Make it wide')); wide.dataset.tip = on ? 'Make it small' : 'Make it wide'; });
  const save = async () => {
    if (title.value.trim().length < 3) { title.focus(); throw new Error('Give the card a title.'); }
    if (start.value && due.value && due.value < start.value) { dueField.error('Due is before the start.'); throw new Error('The due date is before the start.'); }
    const p = words.problems(); if (p.length) throw new Error(p[0]);
    const st = status.value, col = STATUS.find((x) => x[0] === st)[3], was = colOf(c);
    const body = { ...(c.id ? { id: c.id } : {}), title: title.value.trim(), note: note.value.trim().replace(/\s*\n\s*/g, ' '), type: type.value, priority: priority.value, start: start.value, due: due.value, release: rel.value ? '' : release.value.trim(), ...(rel.value !== (c.logId || '') || !rel.value && c.logId ? { releaseId: rel.value } : {}), tags: tags.value, cover: cover.value, video: video.read(), details: words.value(), public: shown.toggle.value,
      ...(col === 'done' ? {} : { status: st, state: col }), ...(c.x != null ? { x: c.x, y: c.y } : {}) };
    if (was === 'done' && col !== 'done') await s.undone(c.id);
    const r = await s.card(body), id = r.card.id;
    dirty = false;
    if (col === 'done' && was !== 'done') { const x = await s.done(id); return close({ done: x, id }); }
    say(isNew ? 'Card added.' : 'Card saved.'); close({ saved: r.card });
  };
  const remove = async () => {
    if (!(await sure({ title: 'Delete this card', go: 'Delete', kind: 'stop', text: [`"${c.title}" leaves the roadmap.`, votes ? `Its ${num(votes)} ${votes === 1 ? 'vote stays' : 'votes stay'} counted but no longer show.` : 'Nobody has voted for it.'] }))) return;
    await s.removeCard(c.id); dirty = false; close({ removed: c });
  };
  const done = m.show(h('header', { class: 'cf-head' }, h('span', { class: 'cf-type' }, icon(typeOf(c)[2], 16), h('b', null, isNew ? 'New card' : typeOf(c)[1])), h('span', { class: 'grow' }), wide, iconButton('Close', 'close', leave)),
    h('div', { class: 'cf-body' }, h('div', { class: 'cf-main' }, cover, title, field('In one sentence', note, { side: counter(note, { max: 240 })[1] }), h('div', { class: 'f' }, h('span', { class: 'f-label' }, h('span', null, 'Details')), words.el, h('small', { class: 'f-hint' }, 'Everything there is to say. Pictures and lists are welcome.')), video),
      h('div', { class: 'cf-side' }, field('Status', status), field('Type', type), field('Priority', priority, 'Only you see this.'), h('div', { class: 'cf-dates' }, field('Start', start), dueField), field('Release', rel, 'It goes in that release\'s changelog when it is done.'), inWords, field('Tags', tags), shown)),
    h('footer', null, !isNew && button('Delete', 'stop', remove, 'trash'), state, button('Cancel', 'quiet', leave), button(isNew ? 'Add the card' : 'Save', 'pri', save, 'check')));
  setTimeout(() => { title.refit(); note.refit(); if (isNew) title.focus(); }, 30);
  return done;
}
