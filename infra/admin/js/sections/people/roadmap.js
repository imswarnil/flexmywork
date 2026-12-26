// The roadmap: the same cards three ways. Board: columns, drag to move or order. Canvas: put cards anywhere, the places
// are kept. Calendar: start and due dates, with what else is planned. Everything saves by itself.
import { h, icon, num, fill, day, shortDay, plural, pill, chip, button, iconButton, seg, link, kanban, modal, say, undo, today, tip, spot, empty, toggle } from '../../ui.js';
import { api } from '../../api.js';
import { open, actions } from '../../shell.js';
import { store, firstTime, cardForm, COLUMNS, STATUS, typeOf, colOf, statusIn, statusOf } from './board.js';

const VIEW = 'fmw-admin-roadmap';
const viewNow = () => { try { const v = localStorage.getItem(VIEW); return ['board', 'canvas', 'calendar'].includes(v) ? v : 'board'; } catch { return 'board'; } };
const opened = new Set(), fresh = new Set();   // cards folded open on the board, and cards made in this visit
const STATUS_PILL = { idea: 'plain', planned: 'planned', building: 'building', testing: 'warm', done: 'done' };
const late = (c) => c.due && c.due < today() && colOf(c) !== 'done';

/** The inside of a card, the same on the board and the canvas. */
function face(s, c, { edit, full, onFold, withStatus }) {
  const t = typeOf(c), v = s.votes[c.id] || 0, st = statusOf(c);
  return [c.cover && h('img', { class: 'rc-cover', src: c.cover, alt: '', loading: 'lazy', draggable: 'false' }),
    h('div', { class: 'rc-top' }, tip(h('span', { class: 'rc-type ' + t[0] }, icon(t[2], 14), t[1]), 'Type'), fresh.has(c.id) && h('span', { class: 'rc-new' }, 'New card'), (withStatus || st[0] === 'testing') && pill(STATUS_PILL[st[0]], st[1]), h('span', { class: 'grow' }), c.priority === 'high' && tip(h('span', { class: 'rc-hi' }, icon('flag', 14)), 'High priority'), c.public === false && tip(h('span', { class: 'rc-off' }, icon('eyeoff', 14)), 'Not on the public roadmap'),
      onFold && h('button', { type: 'button', class: 'rc-fold', 'aria-expanded': String(full), 'aria-label': full ? 'Shrink the card' : 'Expand the card', onclick: onFold }, icon(full ? 'up' : 'fold', 14))),
    h('button', { type: 'button', class: 'rc-title', onclick: edit }, c.title),
    full && c.note && h('p', { class: 'rc-note' }, c.note), full && (c.tags || []).length > 0 && h('div', { class: 'chips' }, c.tags.map((x) => chip(x))),
    full && (c.start || c.release) && h('p', { class: 'rc-line' }, [c.start && `From ${shortDay(c.start)}`, c.release].filter(Boolean).join(' · ')), full && (c.video || c.details) && h('p', { class: 'rc-line' }, c.details && h('span', { class: 'pp-ic' }, icon('text', 13), 'Details'), c.video && h('span', { class: 'pp-ic' }, icon('play', 13), 'Video')),
    h('div', { class: 'rc-foot' }, h('span', { class: 'pp-ic', title: 'Votes' }, icon('heart', 13), num(v)), c.due && h('span', { class: 'pp-ic' + (late(c) ? ' rc-late' : '') }, icon('calendar', 13), late(c) ? `${shortDay(c.due)}, late` : shortDay(c.due)), c.doneAt && h('span', { class: 'pp-ic' }, icon('ok', 13), shortDay(c.doneAt)))];
}

// ---- the public page, before anybody else sees it ----
function preview(s) {
  const m = modal('The roadmap, as people see it', 'wide'), out = s.board.roadmap.filter((c) => colOf(c) !== 'done' && c.public !== false && c.title);
  m.show(m.head, h('p', { class: 'muted' }, 'The words, the order and the columns are these. The site draws them in its own style. Priority and places are never shown.'),
    h('div', { class: 'rp' }, COLUMNS.slice(0, 3).reverse().map(([k, name]) => { const mine = out.filter((c) => colOf(c) === k); return h('section', null, h('h3', null, name === 'Now' ? 'Building now' : name), mine.length ? mine.map((c) => h('article', null, c.cover && h('img', { src: c.cover, alt: '' }), h('small', null, icon(typeOf(c)[2], 13), typeOf(c)[1]), h('b', null, c.title), c.note && h('p', null, c.note), h('footer', null, h('span', null, c.release), h('span', null, plural(s.votes[c.id] || 0, 'vote'))))) : h('p', { class: 'muted' }, 'Nothing here.')); })),
    h('footer', null, link('Open the live roadmap', 'https://flexmywork.com/roadmap', 'quiet'), h('span', { class: 'grow' }), button('Done', 'pri', () => m.close(true))));
}

// ---- the canvas ----
function canvas(s, { edit }) {
  const W = 260, world = h('div', { class: 'cn-world' }), view = h('div', { class: 'cn', tabindex: '0', role: 'group', 'aria-label': 'Canvas. Drag the empty part to move around.' }, world), words = h('span', { class: 'muted cn-state' }, 'Drag a card to place it. Drag the empty part to move around.'), size = h('button', { type: 'button', class: 'cn-size', 'data-tip': 'Back to 100%' });
  let x = 24, y = 24, z = 1, timer, box; const changed = new Map();
  const els = new Map(), live = s.board.roadmap.filter((c) => colOf(c) !== 'done');
  const place = () => { world.style.transform = `translate(${x}px, ${y}px) scale(${z})`; view.style.backgroundPosition = `${x}px ${y}px`; view.style.backgroundSize = `${24 * z}px ${24 * z}px`; size.textContent = Math.round(z * 100) + '%'; };
  const zoom = (to, cx, cy) => { const r = view.getBoundingClientRect(); cx ??= r.width / 2; cy ??= r.height / 2; to = Math.min(2, Math.max(0.3, to)); x = cx - (cx - x) * to / z; y = cy - (cy - y) * to / z; z = to; place(); };
  const put = (c, nx, ny) => { c.x = Math.round(nx); c.y = Math.round(ny); const el = els.get(c.id); el.style.left = c.x + 'px'; el.style.top = c.y + 'px'; };
  const keep = (c) => { changed.set(c.id, c); words.textContent = 'Saving the places'; clearTimeout(timer); timer = setTimeout(async () => { const list = [...changed.values()].map((k) => ({ id: k.id, x: k.x, y: k.y })); changed.clear(); try { await s.places(list); words.textContent = 'Places saved.'; } catch (e) { words.textContent = 'The places are not saved.'; say(e.message, true); } }, 500); };
  const fit = () => { if (!live.length) return; const r = view.getBoundingClientRect(); if (!r.width) return; const l = Math.min(...live.map((c) => c.x)), t = Math.min(...live.map((c) => c.y)), right = Math.max(...live.map((c) => c.x + W)), b = Math.max(...live.map((c) => c.y + els.get(c.id).offsetHeight)); z = Math.min(1.1, Math.max(0.3, Math.min((r.width - 56) / (right - l), (r.height - 56) / (b - t)))); x = (r.width - (right - l) * z) / 2 - l * z; y = Math.max(28, (r.height - (b - t) * z) / 2) - t * z; place(); };
  // side by side in the order of the columns; used for cards with no place yet, and by Tidy up
  const tidy = (which) => { COLUMNS.slice(0, 3).reverse().forEach(([col], i) => { let top = Math.max(40, ...(which.length === live.length ? [] : live.filter((c) => c.x != null).map((c) => c.y + (els.get(c.id)?.offsetHeight || 160) + 24))); which.filter((c) => colOf(c) === col).forEach((c) => { put(c, 40 + i * (W + 36), top); top += (els.get(c.id).offsetHeight || 150) + 20; }); }); };
  for (const c of live) {
    const el = h('article', { class: 'rc cn-card', tabindex: '0', 'data-card': c.id, 'aria-label': `${c.title}. The arrows move it.` }, face(s, c, { edit: () => { if (!el._moved) edit(c); }, full: false, withStatus: true }));
    el.style.width = W + 'px'; els.set(c.id, el);
    el.addEventListener('pointerdown', (e) => { if (e.button) return; e.stopPropagation(); const sx = e.clientX, sy = e.clientY, ox = c.x, oy = c.y; el._moved = false; el.setPointerCapture(e.pointerId); world.append(el);
      const mv = (k) => { const dx = (k.clientX - sx) / z, dy = (k.clientY - sy) / z; if (!el._moved && Math.hypot(dx, dy) < 4) return; el._moved = true; el.classList.add('held'); put(c, ox + dx, oy + dy); };
      const up = (k) => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.classList.remove('held'); if (el._moved) keep(c); else if (k.type === 'pointerup' && document.elementFromPoint(k.clientX, k.clientY)?.closest('.rc-title')) edit(c); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); });
    el.querySelector('.rc-title').addEventListener('click', (e) => { if (e.detail) e.stopImmediatePropagation(); }, true);   // a mouse press is handled above, once, so a drag never opens the card
    el.addEventListener('keydown', (e) => { const by = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]; if (!by || e.target !== el) return; e.preventDefault(); put(c, c.x + by[0], c.y + by[1]); keep(c); });
    world.append(el);
  }
  const points = new Map(); let gap = 0;
  view.addEventListener('pointerdown', (e) => { points.set(e.pointerId, [e.clientX, e.clientY]); view.setPointerCapture(e.pointerId); view.classList.add('pan'); });
  view.addEventListener('pointermove', (e) => { const was = points.get(e.pointerId); if (!was) return; points.set(e.pointerId, [e.clientX, e.clientY]);
    if (points.size === 2) { const [a, b] = [...points.values()], now = Math.hypot(a[0] - b[0], a[1] - b[1]), r = view.getBoundingClientRect(); if (gap) zoom(z * now / gap, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); gap = now; return; }
    x += e.clientX - was[0]; y += e.clientY - was[1]; place(); });
  const end = (e) => { points.delete(e.pointerId); gap = 0; if (!points.size) view.classList.remove('pan'); }; view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
  view.addEventListener('wheel', (e) => { e.preventDefault(); const r = view.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) zoom(z * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top); else { x -= e.deltaX; y -= e.deltaY; place(); } }, { passive: false });
  view.addEventListener('keydown', (e) => { if (e.target !== view) return; const act = { '+': () => zoom(z * 1.2), '=': () => zoom(z * 1.2), '-': () => zoom(z / 1.2), 0: fit }[e.key]; if (act) { e.preventDefault(); act(); } });
  size.addEventListener('click', () => zoom(1));
  requestAnimationFrame(() => { const none = live.filter((c) => c.x == null || c.y == null); live.filter((c) => c.x != null && c.y != null).forEach((c) => put(c, c.x, c.y)); if (none.length) tidy(none); fit(); });
  box = h('div', { class: 'cn-box' }, view, h('div', { class: 'cn-tools' }, iconButton('Smaller', 'minus', () => zoom(z / 1.2), 'quiet sm'), size, iconButton('Bigger', 'plus', () => zoom(z * 1.2), 'quiet sm'), h('i', { class: 'sep' }), iconButton('Show all cards', 'focus', fit, 'quiet sm'), button('Tidy up', 'quiet sm', () => { const was = live.map((c) => [c, c.x, c.y]); tidy(live); fit(); live.forEach(keep); undo('Cards are in columns.', () => { was.forEach(([c, a, b]) => { put(c, a, b); keep(c); }); fit(); }); }, 'grid')), words);
  if (!live.length) return empty('No cards to place.', 'Add one with New card.', null, 'canvas');
  return box;
}

// ---- the calendar ----
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const CAL = { start: ['play', 'Starts'], due: ['flag', 'Due'], done: ['ok', 'Done'], changelog: ['changelog', 'Changelog'], post: ['blog', 'Post'], newsletter: ['newsletter', 'Newsletter'] };
let month = null, others = true;
function calendar(s, { edit }) {
  month ||= new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const box = h('div', { class: 'cl' }), title = h('h2', null), grid = h('div', { class: 'cl-grid' }), side = h('aside', { class: 'cl-side' }); let turn = 0, held = null;
  const card = (id) => s.board.roadmap.find((c) => c.id === id);
  const move = async (c, part) => { const was = Object.fromEntries(Object.keys(part).map((k) => [k, c[k] || ''])); await s.card({ id: c.id, title: c.title, ...part }); draw(); const k = Object.keys(part)[0]; undo(`"${c.title}" ${k === 'due' ? 'is due' : 'starts'} ${shortDay(part[k])}.`, async () => { await s.card({ id: c.id, title: c.title, ...was }); draw(); }); };
  const itemEl = (x) => { const c = x.section === 'roadmap' && card(x.id), k = CAL[x.kind] || CAL.due; const el = h('button', { type: 'button', class: `cl-it ${x.kind}${c && late(c) && x.kind === 'due' ? ' late' : ''}`, title: `${k[1]}: ${x.title}`, onclick: () => (c ? edit(c) : open(x.section, x.id)) }, icon(k[0], 12), h('span', { class: 'cut' }, x.title));
    if (c && ['start', 'due'].includes(x.kind)) { el.draggable = true; el.addEventListener('dragstart', (e) => { held = { c, key: x.kind }; e.dataTransfer.setData('text/plain', c.id); }); el.addEventListener('dragend', () => { held = null; }); } return el; };
  function draw() {
    const mine = ++turn, first = new Date(month), from = new Date(first); from.setDate(1 - ((first.getDay() + 6) % 7)); const last = new Date(first.getFullYear(), first.getMonth() + 1, 0), weeks = Math.ceil(((first.getDay() + 6) % 7 + last.getDate()) / 7), to = new Date(from); to.setDate(from.getDate() + weeks * 7 - 1);
    title.textContent = month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const own = s.board.roadmap.flatMap((c) => [c.start && { date: c.start, kind: 'start' }, c.due && { date: c.due, kind: 'due' }].filter(Boolean).map((x) => ({ ...x, id: c.id, title: c.title, section: 'roadmap' })));
    const show = (list) => { const byDay = {}; for (const x of list) (byDay[x.date] ||= []).push(x);
      fill(grid, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => h('b', { class: 'cl-wd' }, d)), Array.from({ length: weeks * 7 }, (_, i) => { const d = new Date(from); d.setDate(from.getDate() + i); const v = isoOf(d), items = byDay[v] || [];
        const el = h('div', { class: 'cl-day' + (d.getMonth() !== month.getMonth() ? ' out' : '') + (v === today() ? ' today' : '') + (items.length ? '' : ' none') }, h('time', { datetime: v }, h('i', null, String(d.getDate())), h('span', null, day(v))), items.map(itemEl));
        el.addEventListener('dragover', (e) => { if (held) { e.preventDefault(); el.classList.add('over'); } }); el.addEventListener('dragleave', () => el.classList.remove('over'));
        el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('over'); const x = held; held = null; if (x && x.c[x.key] !== v) move(x.c, { [x.key]: v }).catch((k) => say(k.message, true)); }); return el; }));
      if (!grid.querySelector('.cl-it')) grid.append(h('p', { class: 'cl-empty muted' }, 'Nothing has a date in this month.')); };
    show(own);
    const loose = s.board.roadmap.filter((c) => colOf(c) !== 'done' && !c.due && !c.start);
    fill(side, h('h3', null, 'No date yet'), h('p', { class: 'muted' }, loose.length ? 'Drag one onto a day to make it due then, or press it and choose a date.' : 'Every card has a date.'), loose.map((c) => { const el = h('button', { type: 'button', class: 'cl-loose', draggable: 'true', onclick: () => edit(c) }, icon(typeOf(c)[2], 14), h('span', null, c.title)); el.addEventListener('dragstart', (e) => { held = { c, key: 'due' }; e.dataTransfer.setData('text/plain', c.id); }); el.addEventListener('dragend', () => { held = null; }); return el; }));
    if (others) api(`calendar?from=${isoOf(from)}&to=${isoOf(to)}`).then((r) => { if (mine === turn && grid.isConnected) show([...own, ...r.items.filter((x) => !['start', 'due'].includes(x.kind))]); }, (e) => { if (mine === turn && e.message !== 'signed out') say(e.message, true); });
  }
  const go = (n) => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); draw(); };
  fill(box, h('div', { class: 'cl-main' }, h('div', { class: 'bar' }, title, h('span', { class: 'grow' }), h('label', { class: 'cl-others' }, toggle(others, (on) => { others = on; draw(); }, 'Show posts, newsletters and the changelog'), 'Posts, newsletters, changelog'), iconButton('The month before', 'left', () => go(-1), 'quiet sm'), button('Today', 'sm', () => { month = null; month = new Date(new Date().getFullYear(), new Date().getMonth(), 1); draw(); }), iconButton('The month after', 'right', () => go(1), 'quiet sm')), grid,
    h('p', { class: 'cl-key muted' }, ['start', 'due', 'done', 'changelog', 'post', 'newsletter'].map((k) => h('span', { class: 'pp-ic ' + k }, icon(CAL[k][0], 13), CAL[k][1])))), side);
  draw();
  return box;
}

export async function roadmap({ item } = {}) {
  const s = store(await api('content')), body = h('div', { class: 'stack-y' }), news = h('div', { class: 'rm-news', role: 'status' }), state = h('span', { class: 'muted rm-state' });
  let view = viewNow();
  s.onBusy = () => { state.textContent = s.busy ? 'Saving' : 'Saved. The site follows within a minute.'; };
  // what a card became: nothing is asked, but both ways on are one press away
  const told = (r) => { const line = h('div', { class: 'note-box good' }, icon('ok', 18), h('span', { class: 'grow' }, h('b', null, `"${r.card.title}" is done. `), !r.entry ? 'It is in no release yet, so the changelog does not mention it.' : r.entry.status === 'draft' ? `It is in "${r.entry.title}", and goes out with it.` : `The changelog shows it under "${r.entry.title}" now.`),
    button('Undo', 'sm', async () => { const x = await s.undone(r.card.id); line.remove(); draw(); say(x.entry ? 'Back on the roadmap. It keeps its place in the release, hidden until it is done.' : 'Back on the roadmap.'); }, 'undo'), button(r.entry ? 'Open the release' : 'Choose a release', 'sm', () => open('changelog', r.entry?.id), 'changelog'), iconButton('Dismiss', 'close', () => line.remove(), 'quiet sm')); fill(news, line); };
  const after = (r) => { if (!r) return; if (r.done) told(r.done); if (r.removed) undo('Card deleted.', async () => { await s.all({ roadmap: [...s.board.roadmap, r.removed] }); draw(); }); draw(); };
  const edit = async (c) => after(await cardForm(s, c));
  const add = async (col = 'planned') => { const r = await cardForm(s, { status: STATUS.find((x) => x[3] === col)[0], state: col }, { isNew: true }); const id = r?.saved?.id || r?.id; if (id) fresh.add(id); after(r); if (id) spot(body.querySelector(`[data-card="${CSS.escape(id)}"]`)); };
  const board = () => {
    const cards = s.board.roadmap.map((c) => ({ id: c.id, col: colOf(c), c }));
    const kb = kanban({ columns: COLUMNS, cards, onAdd: (col) => add(col === 'done' ? 'building' : col), card: (k) => { const c = s.board.roadmap.find((x) => x.id === k.id) || k.c; return h('div', { class: 'rc' }, face(s, c, { edit: () => edit(c), full: opened.has(c.id), onFold: () => { opened.has(c.id) ? opened.delete(c.id) : opened.add(c.id); kb.setCards(s.board.roadmap.map((x) => ({ id: x.id, col: colOf(x), c: x }))); } })); },
      onMove: async (id, col, _before, order) => {
        const c = s.board.roadmap.find((x) => x.id === id), was = colOf(c);
        try {
          if (col === 'done' && was !== 'done') { told(await s.done(id)); draw(); return; }
          if (was === 'done' && col !== 'done') { await s.undone(id); fill(news); }
          const now = new Map(s.board.roadmap.map((x) => [x.id, x]));
          await s.all({ roadmap: order.map((k) => now.get(k.id)).filter(Boolean).map((x) => (x.id === id && col !== 'done' ? { ...x, state: col, status: statusIn(col, x) } : x)) });
          if (was !== col) say(`Moved to ${COLUMNS.find((x) => x[0] === col)[1]}.`);
        } catch (e) { if (e.message !== 'signed out') say(e.message, true); draw(); }
      } });
    const every = s.board.roadmap.length && opened.size >= s.board.roadmap.length;
    kb.classList.add('rm-board');
    return [h('div', { class: 'bar' }, h('span', { class: 'muted grow' }, 'Drag a card, or hold Alt and press the arrows. Drop it on Done when it shipped.'), button(every ? 'Shrink all' : 'Expand all', 'quiet sm', () => { if (every) opened.clear(); else s.board.roadmap.forEach((c) => opened.add(c.id)); draw(); }, every ? 'fold' : 'unfold')), kb];
  };
  function draw() { fill(body, !s.board.roadmap.length ? empty('No cards yet.', 'Add the first thing you plan to make.', button('New card', 'pri', () => add(), 'plus'), 'roadmap') : view === 'canvas' ? canvas(s, { edit }) : view === 'calendar' ? calendar(s, { edit }) : board()); }
  actions(state, button('Preview', 'quiet', () => preview(s), 'eye'), button('New card', 'pri', () => add(), 'plus'));
  draw();
  const hit = item && s.board.roadmap.find((c) => c.id === item); if (hit) setTimeout(() => edit(hit), 60);
  const first = s.never && firstTime(), told1 = s.onBusy; s.onBusy = () => { told1(); if (first && !s.never) first.remove(); };
  return [first, h('div', { class: 'bar' }, seg([['board', 'Board', 'roadmap'], ['canvas', 'Canvas', 'canvas'], ['calendar', 'Calendar', 'calendar']], view, (v) => { view = v; try { localStorage.setItem(VIEW, v); } catch { /* this visit only */ } draw(); }, 'How to see the roadmap'), h('span', { class: 'grow' }), h('span', { class: 'muted' }, `${plural(s.board.roadmap.filter((c) => colOf(c) !== 'done').length, 'card')}, ${plural(Object.values(s.votes).reduce((a, b) => a + b, 0), 'vote')}`)), news, body];
}
