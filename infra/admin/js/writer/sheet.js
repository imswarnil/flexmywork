// The writer's sheet: a column of blocks a person types in. editor.js puts one on the paper; a card and each of two
// columns hold a small one of their own, so words, pictures and buttons inside them are written the same way.
//
// Rules that keep the text safe: what is typed or pasted goes onto the page as text, never as markup. Bold, italic and
// links are the browser's own editing on plain elements, read back as ** * and [ ]( ) by markdown.js. A block that was
// not touched is written back exactly as it came in.
//
// sheet(W, { value | blocks, inside: true, onChange }) -> { el, rows, blocks, md, put, focus, ensure }
// W is the writer around it (editor.js): what kind of writing, what is picked, the menu, undo.
import { h, say, fail } from '../ui.js';
import { parse, serialize, runs, inline, linkOk, TEXT_TYPES, TONES } from '../markdown.js';
import { upload, pictureIn } from '../picture.js';
import { icon } from '../ui.js';
import { make, drawBlock, PLACE, NAME } from './blocks.js';

export const isText = (b) => TEXT_TYPES.includes(b.type);
export const WEB = /^https:\/\/[^\s)"'<>]+$/;
const BLOCKY = /^(#{1,4}\s|[-*]\s|\d+\.\s|>\s?|```|\||:::[a-z]|!\[[^\]]*\]\(https:|\[[^\]]+\]\(https:[^)\s]*\)$)/;
const ZERO = '\u200b';
// a paragraph that was wrapped at a line width in its file is shown as the one paragraph it is
const shown = (b) => (b.type === 'p' && b.raw && b.raw.length > 1 && !b.raw.some((l) => /( {2}|\\)$/.test(l) || /^\s*\|/.test(l) || /<[a-zA-Z\/!]/.test(l)) ? String(b.text).replace(/\s*\n\s*/g, ' ') : b.text);

// ---- the caret ----
export const sel = () => window.getSelection();
export const rangeIn = (ed) => { const s = sel(); if (!s.rangeCount) return null; const r = s.getRangeAt(0); return ed.contains(r.commonAncestorContainer) ? r : null; };
const span = (ed, r, after) => { const x = document.createRange(); x.selectNodeContents(ed); if (after) x.setStart(r.endContainer, r.endOffset); else x.setEnd(r.startContainer, r.startOffset); return x; };
const atStart = (ed) => { const r = rangeIn(ed); return !!r && r.collapsed && span(ed, r, false).toString().replaceAll(ZERO, '').length === 0; };
const atEnd = (ed) => { const r = rangeIn(ed); return !!r && r.collapsed && span(ed, r, true).toString().replaceAll(ZERO, '').length === 0; };
export const caret = (ed, end) => { ed.focus({ preventScroll: true }); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(!end); const s = sel(); s.removeAllRanges(); s.addRange(r); };
// a place in a block's text, counted in characters: where the caret is, and a range between two places
const textNodes = (ed) => { const out = [], w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); while (w.nextNode()) out.push(w.currentNode); return out; };
export const offsetIn = (ed) => { const r = rangeIn(ed); return r ? span(ed, r, false).toString().length : null; };
const pointAt = (ed, n) => { let left = n; for (const t of textNodes(ed)) { if (left <= t.data.length) return [t, left]; left -= t.data.length; } return [ed, ed.childNodes.length]; };
export const rangeOf = (ed, from, to) => { const r = document.createRange(), a = pointAt(ed, from), b = pointAt(ed, to); r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); return r; };
// is the caret on the first (or last) line of the block? Told from where it is drawn.
const onEdge = (ed, last) => {
  const r = rangeIn(ed); if (!r) return false;
  const c = r.getClientRects()[0], box = ed.getBoundingClientRect(), line = parseFloat(getComputedStyle(ed).lineHeight) || 24;
  if (!c) return last ? atEnd(ed) : atStart(ed);
  return last ? c.bottom > box.bottom - line * 0.8 : c.top < box.top + line * 0.8;
};

// ---- reading a block back from the page: elements become marks, text stays text ----
const read = (node, kind, mark = {}, out = []) => {
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { const t = n.data.replaceAll(ZERO, '').replace(/\u00a0/g, ' '); if (t) out.push({ text: t, ...mark }); continue; }
    if (n.nodeType !== 1) continue;
    const t = n.tagName, st = n.style || {}, m = { ...mark };
    if (t === 'BR') { out.push({ text: '\n' }); continue; }
    if (t === 'STRONG' || t === 'B' || /^(bold|[6-9]00)$/.test(st.fontWeight || '')) m.b = true;
    if (t === 'EM' || t === 'I' || st.fontStyle === 'italic') m.i = true;
    if (t === 'CODE' && kind === 'blog') m.code = true;
    if (t === 'A') { const url = n.dataset.href || n.getAttribute('href') || ''; if (linkOk(url, kind)) m.href = url; }
    read(n, kind, m, out);
    if (t === 'DIV' || t === 'P') out.push({ text: '\n' });
  }
  return out;
};
export const textOf = (ed, kind) => inline(read(ed, kind)).replace(/\n+$/, '');
// a link the browser made carries a real address; it is kept as data, so a click in the text never leaves the page
export const tame = (ed) => { for (const a of ed.querySelectorAll('a[href]')) { const url = a.getAttribute('href'); a.removeAttribute('href'); a.dataset.href = url; a.title = url; } for (const x of ed.querySelectorAll('strong:empty, em:empty, b:empty, i:empty, a:empty, code:empty, span:empty')) x.remove(); };

export function sheet(W, { value, blocks, inside = false, onChange = () => {} }) {
  const kind = W.kind, first = blocks || parse(value ?? '', kind), tail = first.tail || 0;
  const col = h('div', { class: 'wr-col' + (inside ? ' inside' : ''), role: 'group', 'aria-label': inside ? 'The words inside this block' : 'The text, block by block' });
  const S = { el: col, inside, row: null };   // row: the block this small sheet belongs to
  const rows = () => [...col.children].filter((x) => x._b);
  const text = (ed) => textOf(ed, kind);

  // putting a block's Markdown on the page: text nodes inside plain elements
  const node = (r) => { let n = document.createTextNode(r.text); if (r.code) n = h('code', null, n); if (r.b) n = h('strong', null, n); if (r.i) n = h('em', null, n); if (r.href) n = h('a', { 'data-href': r.href, title: r.href }, n); return n; };
  const fillText = (ed, t) => { ed.textContent = ''; ed.append(...runs(t, kind).map(node)); };

  // ---- one block on the page ----
  const row = (b) => {
    const el = h('div', { class: 'blk', 'data-type': b.type }), main = h('div', { class: 'blk-main' });
    el._b = b; el._s = S;
    if (isText(b)) {
      if (b.type === 'h') el.dataset.level = b.level || 2;
      if (b.type === 'callout') el.dataset.tone = b.tone = TONES[b.tone] ? b.tone : 'note';
      const ed = h('div', { class: 'blk-text', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': NAME[b.type], 'data-ph': PLACE[b.type], spellcheck: 'true' });
      fillText(ed, shown(b)); el._ed = ed;
      const tone = h('button', { class: 'blk-tone', type: 'button', 'data-tip': 'Change the kind', onclick: () => { const all = Object.keys(TONES); b.tone = all[(all.indexOf(b.tone) + 1) % all.length]; el.dataset.tone = b.tone; tone.textContent = TONES[b.tone]; b.raw = null; changed(el, false, true); } }, TONES[b.tone] || TONES.note);
      el._tone = tone; main.append(tone, ed);
    } else {
      const see = h('div', { class: 'blk-see' }); main.append(see);
      el._draw = () => { const f = document.activeElement; if (see.contains(f) && f.isContentEditable) return; see.textContent = ''; see.append(...[drawBlock(b, { W, row: el, sheet: (o) => { const s = sheet(W, { ...o, inside: true }); s.row = el; return s; }, touch: (shape) => { b.raw = null; changed(el, false, shape); } })].flat().filter(Boolean)); el.classList.toggle('wide', !!(b.wide || b.full || b.type === 'title')); };
      el._draw();
    }
    if (!inside) el.append(h('div', { class: 'blk-side' },
      h('button', { class: 'blk-add', type: 'button', 'data-tip': 'Add a block under this one', 'aria-label': 'Add a block under this one', onclick: () => { const n = after(el, make('p')); focus(n); W.menu(n, '', true); } }, icon('plus', 16)),
      h('button', { class: 'blk-grip', type: 'button', draggable: 'true', 'data-tip': 'Drag to move. Press for more.', 'aria-label': 'This block. Drag it, press the Up and Down arrows to move it, Delete to remove it, or Enter for more.', onclick: (e) => (e.shiftKey ? W.pick(el, true) : W.blockMenu(el, e.currentTarget)) }, icon('grip', 16))));
    el.append(main);
    return el;
  };
  const after = (ref, b) => { const el = row(b); if (ref) ref.after(el); else col.prepend(el); return el; };
  const focus = (el, end = false) => { if (!el) return; if (el._ed) return caret(el._ed, end); const f = el.querySelector('.blk-see [contenteditable], .blk-see input, .blk-see textarea, .blk-see [tabindex]'); W.pick(el); if (f) f.focus({ preventScroll: true }); else el.querySelector('.blk-grip')?.focus(); };
  // there is always a place to type: a text block at the end
  const ensure = () => { const l = rows().at(-1); if (!l || !isText(l._b)) { const el = row(make('p')); col.append(el); return el; } return l; };
  const changed = (el, shape, step = shape) => { if (shape) for (const r of rows()) r._b.gap = null; tidy(); if (inside) onChange(md()); W.changed(inside ? S.row : el, shape, step, el); };
  const drop = (el) => { const next = el.nextElementSibling, near = el.previousElementSibling || next; if (next?._b?.type === 'ol') next._b.mark = null; el.remove(); ensure(); changed(null, true); focus(near?.isConnected ? near : rows()[0], true); };
  const move = (el, by) => {
    const to = by < 0 ? el.previousElementSibling : el.nextElementSibling; if (!to) return false;
    if (by < 0) to.before(el); else to.after(el);
    if (el._b.type === 'ol') el._b.mark = null;
    ensure(); changed(el, true); return true;
  };
  // turn a text block into another kind of text block, keeping its words
  const turn = (el, type, level) => {
    const b = el._b; b.type = type; b.raw = null; b.mark = null; b.indent = '';
    if (type === 'h') { b.level = level || 2; el.dataset.level = b.level; } else delete el.dataset.level;
    if (type === 'callout') { b.tone = TONES[b.tone] ? b.tone : 'note'; el.dataset.tone = b.tone; el._tone.textContent = TONES[b.tone]; } else delete el.dataset.tone;
    el.dataset.type = type; el._ed.dataset.ph = PLACE[type]; el._ed.setAttribute('aria-label', NAME[type]);
    b.text = text(el._ed); changed(el, true);
  };
  const swap = (el, b) => { const n = row(b); el.replaceWith(n); return n; };
  /** Puts blocks in after `ref` (or in its place, when it is an empty text block). Gives back the new rows. */
  const put = (list, ref, before = false) => {
    const at = ref || ensure(), empty = !before && at._ed && at._b.type === 'p' && !text(at._ed), out = list.map(row);
    if (before) at.before(...out); else at.after(...out);
    if (empty) at.remove();
    ensure(); changed(out[0], true); return out;
  };

  // numbers of a numbered list. A list that was not touched keeps the numbers it came with.
  const tidy = () => {
    let run = [];
    const close = () => {
      if (run.some((r) => !r._b.mark)) { const from = parseInt(run[0]._b.mark, 10) || 1; run.forEach((r, i) => { const want = from + i + '.'; if (r._b.mark !== want) { r._b.mark = want; r._b.raw = null; } }); }
      for (const r of run) r.querySelector('.blk-main').dataset.n = r._b.mark; run = [];
    };
    for (const r of rows()) { const b = r._b; if (b.type === 'ol' && (!run.length || (run[0]._b.indent || '') === (b.indent || ''))) run.push(r); else { close(); if (b.type === 'ol') run.push(r); } }
    close();
  };
  // An empty block at the end is only a place to type, and a block with nothing in it yet is not part of the text.
  const hollow = (b) => (b.type === 'gallery' && !(b.pics || []).length) || (b.type === 'button' && !b.label && !b.url) || (b.type === 'card' && !b.title && !b.url) || (b.type === 'pic' && !b.url) || (b.type === 'video' && !b.url) || (b.type === 'title' && !b.big && !b.small) || (b.type === 'social' && !(b.links || []).some((l) => l.url)) || (b.type === 'box' && !String(b.body || '').trim()) || (b.type === 'cols' && !String(b.left || '').trim() && !String(b.right || '').trim());
  const live = () => { const list = rows().map((r) => r._b).filter((b) => !hollow(b)); while (list.length && list.at(-1).type === 'p' && !list.at(-1).raw && !list.at(-1).text) list.pop(); return list; };
  const md = () => { const list = live(); return serialize(list, list.length ? tail : 0); };

  // **words**, *words* and `words`, marked the moment the closing mark is typed
  const AUTO = [[/\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, 'strong'], [/(?<![*\w])\*([^*\s](?:[^*]*[^*\s])?)\*$/, 'em'], ...(kind === 'blog' ? [[/`([^`]+)`$/, 'code']] : [])];
  const autoMark = (el) => {
    const s = sel(), n = s.anchorNode;
    if (!s.isCollapsed || !n || n.nodeType !== 3 || n.parentElement.closest('code')) return;
    const before = n.data.slice(0, s.anchorOffset);
    for (const [re, tag] of AUTO) {
      const m = before.match(re); if (!m || (tag === 'strong' && el._b.type === 'h')) continue;
      const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, s.anchorOffset); r.deleteContents();
      const made = h(tag, null, m[1]), gap = document.createTextNode(ZERO);   // the caret lands after the mark, not inside it
      r.insertNode(gap); r.insertNode(made);
      const c = document.createRange(); c.setStart(gap, 1); c.collapse(true); s.removeAllRanges(); s.addRange(c); return;
    }
  };

  // ---- pictures that are pasted or dropped: uploaded, put in as a block, and the words asked for ----
  const addFile = async (f, el, before = false) => {
    say('Uploading the picture');
    try { const url = await upload(f), [n] = put([make('pic', { url, alt: '' })], el?.isConnected ? el : ensure(), before); W.pick(n); say('Picture added. Write what it shows.'); } catch (e) { fail(e); }
  };

  // ---- keys ----
  function split(el) {
    const ed = el._ed, b = el._b, r = rangeIn(ed); if (!r) return;
    r.deleteContents();
    if (!text(ed) && b.type !== 'p') return turn(el, 'p');   // Enter on an empty list item or heading ends it
    if (atStart(ed) && text(ed)) { const n = row(make(b.type === 'ul' || b.type === 'ol' ? b.type : 'p', { indent: b.indent || '' })); el.before(n); changed(el, true); return; }
    const rest = span(ed, r, true).extractContents();
    const n = after(el, make(b.type === 'ul' || b.type === 'ol' ? b.type : 'p', b.type === 'ul' ? { mark: b.mark, indent: b.indent } : { indent: b.type === 'ol' ? b.indent : '' }));
    n._ed.append(rest); tame(n._ed); tame(ed); n._ed.normalize(); ed.normalize();
    b.raw = null; b.text = text(ed); n._b.text = text(n._ed); if (b.comp) n._b.comp = b.comp;
    caret(n._ed, false); changed(n, true);
  }
  function back(el) {
    const ed = el._ed, b = el._b, prev = el.previousElementSibling;
    if (b.type !== 'p') return turn(el, 'p');
    if (!prev) return;
    if (!prev._ed) { if (!text(ed) && rows().length > 1) { el.remove(); ensure(); changed(prev, true); } W.pick(prev); prev.querySelector('.blk-grip')?.focus(); return; }
    const p = prev._ed;
    while (p.lastChild && p.lastChild.nodeName === 'BR') p.lastChild.remove();
    const at = p.childNodes.length;
    p.append(...ed.childNodes); el.remove();
    const r = document.createRange(); r.setStart(p, at); r.collapse(true);
    p.focus(); const s = sel(); s.removeAllRanges(); s.addRange(r);
    prev._b.raw = null; prev._b.text = text(p); changed(prev, true);
  }
  col.addEventListener('keydown', (e) => {
    const el = e.target.closest('.blk'); if (!el || el._s !== S) return;   // a small sheet inside listens for itself
    const up = e.key === 'ArrowUp', down = e.key === 'ArrowDown', mod = e.metaKey || e.ctrlKey;
    if (W.menuKeys(e, el)) return;
    if (e.target.classList.contains('blk-grip')) {
      if (up || down) { e.preventDefault(); move(el, up ? -1 : 1); e.target.focus(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); W.remove(); }
      return;
    }
    if (e.altKey && !mod && (up || down)) { e.preventDefault(); const r = e.target === el._ed && rangeIn(el._ed)?.cloneRange(); if (move(el, up ? -1 : 1)) { if (r) { el._ed.focus(); const s = sel(); s.removeAllRanges(); s.addRange(r); } else e.target.focus(); } return; }
    const ed = el._ed; if (!ed || e.target !== ed) return;
    if (mod && e.altKey && !e.shiftKey && ['Digit0', 'Digit2', 'Digit3'].includes(e.code)) { e.preventDefault(); W.heading(e.code === 'Digit0' ? 0 : e.code === 'Digit3' && kind === 'blog' ? 3 : 2); return; }
    if (mod && !e.altKey && !e.shiftKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); W.format('bold'); } else if (k === 'i') { e.preventDefault(); W.format('italic'); }
      else if (k === 'e' && kind === 'blog') { e.preventDefault(); W.code(); }
      else if (k === 'k' && !sel().isCollapsed) { e.preventDefault(); W.linking(); }   // with no words chosen, Ctrl K is the search box
      return;
    }
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (e.shiftKey && ['p', 'quote', 'callout'].includes(el._b.type)) document.execCommand('insertLineBreak'); else if (!e.shiftKey) split(el); return; }
    if (e.key === 'Backspace' && atStart(ed)) { e.preventDefault(); back(el); return; }
    if (e.key === 'Delete' && atEnd(ed) && el.nextElementSibling?._ed) { e.preventDefault(); const next = el.nextElementSibling; if (next._b.type !== 'p') turn(next, 'p'); caret(next._ed, false); back(next); return; }   // joins the next block onto this one
    if (up && onEdge(ed, false) && el.previousElementSibling) { e.preventDefault(); focus(el.previousElementSibling, true); }
    else if (down && onEdge(ed, true) && el.nextElementSibling) { e.preventDefault(); focus(el.nextElementSibling, false); }
  });
  col.addEventListener('input', (e) => {
    const el = e.target.closest('.blk'), ed = el?._ed;
    if (!ed || el._s !== S || e.target !== ed) return;   // the other blocks listen for themselves
    const b = el._b;
    if (e.inputType === 'insertText' && (e.data === '*' || e.data === '`')) autoMark(el);
    const t = text(ed);
    if (b.type === 'p') {
      // the usual Markdown starts, typed at the beginning of an empty block, make that block
      const raw = ed.textContent.replace(/\u00a0/g, ' ').replaceAll(ZERO, '');
      const to = /^#{1,2} $/.test(raw) ? ['h', 2] : raw === '### ' ? ['h', kind === 'blog' ? 3 : 2] : /^[-*] $/.test(raw) ? ['ul'] : /^1[.)] $/.test(raw) ? ['ol'] : raw === '> ' ? ['quote'] : null;
      if (to) { ed.textContent = ''; W.closeMenu(); turn(el, to[0], to[1]); caret(ed, false); return; }
      if (!inside && (raw === '---' || (kind === 'blog' && raw === '```'))) { ed.textContent = ''; b.text = ''; W.add(raw === '---' ? 'hr' : 'code', el); return; }
      if (/^\/[a-z0-9 ]*$/i.test(t)) W.menu(el, t.slice(1)); else if (t) W.closeMenu();
    }
    b.raw = null; b.text = t; changed(el, false);
  });
  col.addEventListener('focusin', (e) => { const el = e.target.closest('.blk'); if (el?._s === S && el._ed === e.target) { e.stopPropagation(); W.pick(el); } });
  col.addEventListener('paste', (e) => {
    const el = e.target.closest('.blk'); if (el && el._s !== S) return;
    const f = pictureIn(e.clipboardData);
    if (f) { e.preventDefault(); e.stopPropagation(); addFile(f, el); return; }
    if (!el?._ed || e.target.closest('.blk-text') !== el._ed) return;   // a box inside a block takes plain text by itself
    e.preventDefault(); e.stopPropagation();
    const t = (e.clipboardData.getData('text/plain') || '').replace(/\r\n?/g, '\n').replace(/^\n+|\s+$/g, ''); if (!t) return;
    // an address pasted on chosen words makes them a link; alone in an empty block it becomes a card or a video
    if (WEB.test(t) && !sel().isCollapsed) { document.execCommand('createLink', false, t); W.touched(el); return; }
    if (WEB.test(t) && !text(el._ed) && el._b.type === 'p' && !inside) { W.closeMenu(); const [n] = put([/^https:\/\/((www|m)\.)?(youtube\.com|youtu\.be)\//.test(t) ? make('video', { url: t }) : make('card', { url: t })], el); W.pick(n); return; }
    if (!t.includes('\n') && !BLOCKY.test(t)) { document.execCommand('insertText', false, t); return; }
    W.closeMenu(); const made = put(parse(t, kind).map((b) => ({ ...b, gap: null })).filter((b) => !inside || W.fits(b.type)), el); focus(made.at(-1), true);
  });

  for (const b of first) col.append(row(b));
  ensure(); tidy();
  return Object.assign(S, { rows, md, live, row, after, focus, ensure, drop, move, turn, swap, put, addFile, tidy, text, changed: (el, shape, step) => changed(el, shape, step) });
}
