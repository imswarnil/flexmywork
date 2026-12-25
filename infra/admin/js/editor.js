// The writer: one block editor, shared by the blog, the newsletter and the email templates.
//
// What is kept and sent is Markdown, nothing else. The page is only a way to write it: every block is read
// back into Markdown by markdown.js, a block that was not touched is written back exactly as it came in,
// and what is typed or pasted goes onto the page as text, never as markup. Bold, italic and links are the
// browser's own editing commands on plain elements; the elements are read back as ** * and [ ]( ).
//
//   const w = writer({ kind: 'blog' | 'email', value, onChange, preview, tokens })
//   w.el            the node to put on the page
//   w.value()       the Markdown
//   w.problems()    what must be fixed before saving, as sentences (a picture without its words)
//   w.setState(s)   'saved' | 'dirty' | 'saving': the mark at the top left
//   w.poke()        draw the preview again (something outside the text changed)
//   tokens          words in {braces} that are filled in when an email is sent, offered under the text
//
// Keys: Enter a new block, Shift Enter a new line, / a list of blocks. Ctrl or Cmd with B, I, K (link),
// E (code), Z (undo), Shift Z (redo), F (find and replace); with Alt and 0, 2 or 3: text, heading, small
// heading. Alt Up and Alt Down move the block. The handle beside a block drags it; with the handle in
// focus, Up and Down move the block and Delete removes it. Typing **words**, *words* or `words` marks them.
import { h, icon, button, seg, pill, input, kbd, num, say, fail } from './ui.js';
import { parse, serialize, runs, inline, words, minutes, linkOk, TEXT_TYPES, TONES } from './markdown.js';
import { choosePicture, upload, pictureIn } from './picture.js';

// key: [name, icon, one line about it, other words it is found by]
const BLOCKS = {
  p: ['Text', 'text', 'A plain paragraph', 'paragraph words'], h2: ['Heading', 'heading', 'A big line that starts a part', 'title h2'], h3: ['Small heading', 'heading', 'A smaller line inside a part', 'subtitle h3'],
  ul: ['List', 'list', 'Points, in any order', 'bullets'], ol: ['Numbered list', 'numbered', 'Steps, one after another', 'steps ordered'], quote: ['Quote', 'quote', 'Words someone said', 'blockquote'],
  callout: ['Callout', 'callout', 'A note that stands out', 'note tip important box'],
  pic: ['Picture', 'pictures', 'From the library, or a new one', 'image photo'], gallery: ['Gallery', 'gallery', 'Two or three pictures side by side', 'images photos'],
  button: ['Button', 'cta', 'One big link to press', 'cta link'], card: ['Link card', 'link', 'A link shown as a card', 'embed bookmark url'],
  hr: ['Divider', 'divider', 'A line between two parts', 'rule line'], code: ['Code', 'code', 'Shown exactly as typed', 'snippet'], table: ['Table', 'table', 'Rows and columns', 'grid'],
};
const MENU = { blog: ['p', 'h2', 'h3', 'ul', 'ol', 'quote', 'callout', 'pic', 'gallery', 'button', 'card', 'hr', 'code', 'table'], email: ['p', 'h2', 'ul', 'ol', 'quote', 'callout', 'pic', 'gallery', 'button', 'card', 'hr'] };
const PLACE = { p: 'Write, or press / for a list of blocks', h: 'Heading', ul: 'List item', ol: 'List item', quote: 'Quote', callout: 'What should stand out' };
const NAME = { p: 'Paragraph', h: 'Heading', ul: 'List item', ol: 'Numbered list item', quote: 'Quote', callout: 'Callout' };
const BLOCKY = /^(#{1,4}\s|[-*]\s|\d+\.\s|>\s?|```|\||!\[[^\]]*\]\(https:|\[[^\]]+\]\(https:[^)\s]*\)$)/;
const WEB = /^https:\/\/[^\s)"'<>]+$/;
const KEYS = [['/', 'A list of blocks'], ['Enter', 'A new block'], ['Shift Enter', 'A new line in the same block'], ['Ctrl B, I', 'Bold, italic'], ['Ctrl K', 'A link on the chosen words'], ['Ctrl E', 'Code (blog)'],
  ['Ctrl Alt 0, 2, 3', 'Text, heading, small heading'], ['Alt ↑, Alt ↓', 'Move the block'], ['Ctrl Z, Ctrl Shift Z', 'Undo, redo'], ['Ctrl F', 'Find and replace'], ['# - 1. > --- ```', 'Typed at the start of a block, they make that block'], ['**words** *words* `words`', 'Bold, italic, code as you type'], ['Esc', 'Close what is open, or leave focus']];
const isText = (b) => TEXT_TYPES.includes(b.type);
const make = (type, more) => ({ type, text: '', gap: null, raw: null, ...more });
// a paragraph that was wrapped at a line width in its file is shown as the one paragraph it is
const shown = (b) => (b.type === 'p' && b.raw && b.raw.length > 1 && !b.raw.some((l) => /( {2}|\\)$/.test(l) || /^\s*\|/.test(l) || /<[a-zA-Z\/!]/.test(l)) ? String(b.text).replace(/\s*\n\s*/g, ' ') : b.text);

// ---- the caret ----
const sel = () => window.getSelection();
const rangeIn = (ed) => { const s = sel(); if (!s.rangeCount) return null; const r = s.getRangeAt(0); return ed.contains(r.commonAncestorContainer) ? r : null; };
const span = (ed, r, after) => { const x = document.createRange(); x.selectNodeContents(ed); if (after) x.setStart(r.endContainer, r.endOffset); else x.setEnd(r.startContainer, r.startOffset); return x; };
const atStart = (ed) => { const r = rangeIn(ed); return !!r && r.collapsed && span(ed, r, false).toString().length === 0; };
const atEnd = (ed) => { const r = rangeIn(ed); return !!r && r.collapsed && span(ed, r, true).toString().length === 0; };
const caret = (ed, end) => { ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(!end); const s = sel(); s.removeAllRanges(); s.addRange(r); };
// a place in a block's text, counted in characters: where the caret is, and a range between two places
const textNodes = (ed) => { const out = [], w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); while (w.nextNode()) out.push(w.currentNode); return out; };
const offsetIn = (ed) => { const r = rangeIn(ed); return r ? span(ed, r, false).toString().length : null; };
const pointAt = (ed, n) => { let left = n; for (const t of textNodes(ed)) { if (left <= t.data.length) return [t, left]; left -= t.data.length; } return [ed, ed.childNodes.length]; };
const rangeOf = (ed, from, to) => { const r = document.createRange(), a = pointAt(ed, from), b = pointAt(ed, to); r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); return r; };
// is the caret on the first (or last) line of the block? Told from where it is drawn.
const onEdge = (ed, last) => {
  const r = rangeIn(ed); if (!r) return false;
  const c = r.getClientRects()[0], box = ed.getBoundingClientRect(), line = parseFloat(getComputedStyle(ed).lineHeight) || 24;
  if (!c) return last ? atEnd(ed) : atStart(ed);
  return last ? c.bottom > box.bottom - line * 0.8 : c.top < box.top + line * 0.8;
};
const marks = window.CSS && CSS.highlights && window.Highlight ? CSS.highlights : null;   // found words are painted, not selected

export function writer({ kind = 'blog', value = '', onChange = () => {}, preview = null, tokens = [], view = '', beside = null }) {
  const first = parse(value, kind), tail = first.length ? first.tail : 0;
  const col = h('div', { class: 'wr-col', role: 'group', 'aria-label': 'The text, block by block' });
  const rows = () => [...col.children];
  let menu = null, kept = null, drag = null, timer, mode = view || (preview && window.innerWidth >= 1180 ? 'both' : 'write'), look = { width: '', dark: false };

  // ---- reading a block back from the page: elements become marks, text stays text ----
  const read = (node, mark = {}, out = []) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { const t = n.data.replace(/​/g, '').replace(/ /g, ' '); if (t) out.push({ text: t, ...mark }); continue; }
      if (n.nodeType !== 1) continue;
      const t = n.tagName, st = n.style || {}, m = { ...mark };
      if (t === 'BR') { out.push({ text: '\n' }); continue; }
      if (t === 'STRONG' || t === 'B' || /^(bold|[6-9]00)$/.test(st.fontWeight || '')) m.b = true;
      if (t === 'EM' || t === 'I' || st.fontStyle === 'italic') m.i = true;
      if (t === 'CODE' && kind === 'blog') m.code = true;
      if (t === 'A') { const url = n.dataset.href || n.getAttribute('href') || ''; if (linkOk(url, kind)) m.href = url; }
      read(n, m, out);
      if (t === 'DIV' || t === 'P') out.push({ text: '\n' });
    }
    return out;
  };
  const textOf = (ed) => inline(read(ed)).replace(/\n+$/, '');
  // putting a block's Markdown on the page: text nodes inside plain elements
  const node = (r) => { let n = document.createTextNode(r.text); if (r.code) n = h('code', null, n); if (r.b) n = h('strong', null, n); if (r.i) n = h('em', null, n); if (r.href) n = h('a', { 'data-href': r.href, title: r.href }, n); return n; };
  const fill = (ed, text) => { ed.textContent = ''; ed.append(...runs(text, kind).map(node)); };
  // a link the browser made carries a real address; it is kept as data, so a click in the text never leaves the page
  const tame = (ed) => { for (const a of ed.querySelectorAll('a[href]')) { const url = a.getAttribute('href'); a.removeAttribute('href'); a.dataset.href = url; a.title = url; } for (const x of ed.querySelectorAll('strong:empty, em:empty, b:empty, i:empty, a:empty, code:empty, span:empty')) x.remove(); };

  // ---- the blocks ----
  const labelled = (word, el) => h('label', null, h('span', null, word), el);
  const removeBtn = (el) => button('Remove', 'quiet sm', () => drop(el), 'trash');
  const body = (b, el) => {
    const touch = () => { b.raw = null; changed(); };
    if (isText(b)) {
      const ed = h('div', { class: 'blk-text', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': NAME[b.type], 'data-ph': PLACE[b.type], spellcheck: 'true' });
      fill(ed, shown(b)); el._ed = ed;
      // a callout says what kind it is; a press moves it on to the next kind
      const tone = h('button', { class: 'blk-tone', type: 'button', title: 'Change the kind of callout', onclick: () => { const all = Object.keys(TONES); b.tone = all[(all.indexOf(b.tone) + 1) % all.length]; el.dataset.tone = b.tone; tone.textContent = TONES[b.tone]; b.raw = null; changed(false, true); } }, TONES[b.tone] || TONES.note);
      el._tone = tone;
      return [tone, ed];
    }
    if (b.type === 'pic') {
      const img = h('img', { src: b.url, alt: '' });
      const alt = input({ value: b.alt || '', maxlength: 160, placeholder: 'What the picture shows. Needed.', 'aria-label': 'What the picture shows' });
      const cap = input({ value: b.caption || '', maxlength: 200, placeholder: 'A line under the picture, if you want one', 'aria-label': 'Line under the picture' });
      const need = () => el.classList.toggle('need', !alt.value.trim());
      const wide = seg([['', 'Normal'], ['wide', 'Wide']], b.wide ? 'wide' : '', (v) => { b.wide = v === 'wide'; el.classList.toggle('wide', b.wide); touch(); }, 'How wide the picture is');
      alt.addEventListener('input', () => { b.alt = alt.value; need(); touch(); });
      cap.addEventListener('input', () => { b.caption = cap.value; touch(); });
      need(); el._first = alt; el.classList.toggle('wide', !!b.wide);
      return h('figure', { class: 'blk-pic' }, img, h('div', { class: 'blk-fields' },
        labelled('Shows', alt), labelled('Caption', cap),
        h('div', { class: 'bar' }, wide, h('small', { class: 'warn' }, 'Write what the picture shows. It is read aloud to people who cannot see it.'), h('span', { class: 'grow' }),
          button('Replace', 'sm', async () => { const p = await choosePicture('Replace the picture', { alt: b.alt, url: b.url }); if (!p) return; b.url = p.url; b.alt = p.alt; img.src = p.url; alt.value = p.alt; need(); touch(); }, 'pictures'),
          removeBtn(el))));
    }
    if (b.type === 'gallery') {
      b.pics = b.pics || [];
      const grid = h('div', { class: 'blk-gal' }), cap = input({ value: b.caption || '', maxlength: 200, placeholder: 'A line under the pictures, if you want one', 'aria-label': 'Line under the pictures' });
      const add = async (at) => { const p = await choosePicture(at == null ? 'Add a picture to the gallery' : 'Replace the picture', at == null ? {} : { alt: b.pics[at].alt, url: b.pics[at].url }); if (!p) return; if (at == null) b.pics.push({ url: p.url, alt: p.alt }); else b.pics[at] = { url: p.url, alt: p.alt }; draw(); touch(); };
      const draw = () => {
        grid.textContent = ''; grid.dataset.n = Math.min(3, b.pics.length + 1);
        grid.append(...b.pics.map((p, i) => {
          const alt = input({ value: p.alt || '', maxlength: 160, placeholder: 'What it shows. Needed.', 'aria-label': `What picture ${i + 1} shows` });
          alt.addEventListener('input', () => { p.alt = alt.value; cell.classList.toggle('need', !alt.value.trim()); touch(); });
          const cell = h('div', { class: 'gal-cell' + (String(p.alt || '').trim() ? '' : ' need') }, h('img', { src: p.url, alt: '' }), alt,
            h('div', { class: 'bar' }, button('Replace', 'quiet sm', () => add(i)), i > 0 && button('Move left', 'quiet sm', () => { b.pics.splice(i - 1, 0, b.pics.splice(i, 1)[0]); draw(); touch(); }), button('Take out', 'quiet sm', () => { b.pics.splice(i, 1); draw(); touch(); })));
          return cell;
        }), ...(b.pics.length < 3 ? [h('button', { class: 'gal-add', type: 'button', onclick: () => add().catch(fail) }, icon('plus', 18), b.pics.length ? 'Add a picture' : 'Choose the first picture')] : []));
        el._first = grid.querySelector('input, button');
      };
      cap.addEventListener('input', () => { b.caption = cap.value; touch(); });
      draw();
      return h('div', { class: 'blk-box' }, grid, h('div', { class: 'blk-fields' }, labelled('Caption', cap),
        h('div', { class: 'bar' }, h('small', null, 'Two or three pictures, side by side. One alone is shown as a picture.'), h('span', { class: 'grow' }), removeBtn(el))));
    }
    if (b.type === 'hr') { const line = h('div', { class: 'blk-hr', tabindex: '0', role: 'separator', 'aria-label': 'Divider. Press Delete to remove it.' }, h('hr')); el._first = line; return line; }
    if (b.type === 'code') {
      const lang = input({ value: b.lang || '', maxlength: 20, placeholder: 'Language, for example js', 'aria-label': 'Language of the code', spellcheck: 'false' });
      const box = h('textarea', { class: 'blk-code', rows: '3', spellcheck: 'false', placeholder: 'Code, shown exactly as typed', 'aria-label': 'Code' }); box.value = b.text || '';
      const grow = () => { box.rows = Math.max(3, box.value.split('\n').length); };
      lang.addEventListener('input', () => { b.lang = lang.value; touch(); });
      box.addEventListener('input', () => { b.text = box.value; grow(); touch(); });
      box.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); box.setRangeText('  ', box.selectionStart, box.selectionEnd, 'end'); box.dispatchEvent(new Event('input', { bubbles: true })); } });
      grow(); el._first = box;
      return h('div', { class: 'blk-codebox' }, h('div', { class: 'bar' }, lang, h('span', { class: 'grow' }), removeBtn(el)), box);
    }
    if (b.type === 'table') {
      b.rows = b.rows && b.rows.length ? b.rows : [['', ''], ['', '']];
      const grid = h('div', { class: 'blk-table', role: 'grid', 'aria-label': 'Table. The first row is the heading row.' });
      const cols = () => b.rows[0].length;
      const draw = (at) => {
        grid.textContent = ''; grid.style.setProperty('--cols', cols());
        b.rows.forEach((r, y) => r.forEach((v, x) => {
          const c = h('input', { type: 'text', value: v, class: y ? '' : 'th', 'aria-label': y ? `Row ${y}, column ${x + 1}` : `Heading of column ${x + 1}`, placeholder: y ? '' : 'Heading' });
          c.addEventListener('input', () => { b.rows[y][x] = c.value; touch(); });
          c.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (y === b.rows.length - 1) { b.rows.push(r.map(() => '')); draw([y + 1, x]); touch(); } else grid.children[(y + 1) * cols() + x].focus(); });
          grid.append(c);
        }));
        el._first = grid.firstChild;
        if (at) grid.children[at[0] * cols() + at[1]]?.focus();
      };
      const act = (label, run, off) => { const x = button(label, 'quiet sm', () => { run(); draw(); touch(); sizes(); }); x._off = off; return x; };
      const acts = [act('Add a row', () => b.rows.push(b.rows[0].map(() => ''))), act('Add a column', () => b.rows.forEach((r) => r.push('')), () => cols() >= 6),
        act('Remove the last row', () => b.rows.pop(), () => b.rows.length <= 2), act('Remove the last column', () => b.rows.forEach((r) => r.pop()), () => cols() <= 1)];
      const sizes = () => acts.forEach((x) => { x.disabled = !!x._off?.(); });
      draw(); sizes();
      return h('div', { class: 'blk-box' }, grid, h('div', { class: 'bar' }, ...acts, h('span', { class: 'grow' }), removeBtn(el)));
    }
    if (b.type === 'card') {
      const url = h('input', { type: 'url', value: b.url || '', maxlength: 300, placeholder: 'https://', 'aria-label': 'Where the card goes', spellcheck: 'false' });
      const title = input({ value: b.title || '', maxlength: 120, placeholder: 'The title on the card', 'aria-label': 'Title on the card' });
      const about = input({ value: b.about || '', maxlength: 200, placeholder: 'One line about it, if you want one', 'aria-label': 'Line about the link' });
      const lookT = h('b'), lookA = h('span'), lookH = h('small');
      const show = () => { lookT.textContent = title.value.trim() || 'Title'; lookA.textContent = about.value.trim(); lookA.hidden = !about.value.trim(); lookH.textContent = (url.value.trim().replace(/^https:\/\//, '').split(/[/?#]/)[0]) || 'the address'; };
      url.addEventListener('input', () => { b.url = url.value.trim(); show(); touch(); }); title.addEventListener('input', () => { b.title = title.value; show(); touch(); }); about.addEventListener('input', () => { b.about = about.value; show(); touch(); });
      show(); el._first = b.url ? title : url;
      return h('div', { class: 'blk-box' }, h('div', { class: 'blk-card' }, lookT, lookA, lookH), h('div', { class: 'blk-fields' }, labelled('Link', url), labelled('Title', title), labelled('About', about),
        h('div', { class: 'bar' }, h('small', null, 'A link shown as a card. The link starts with https://.'), h('span', { class: 'grow' }), removeBtn(el))));
    }
    // a button: one big link
    const label = input({ value: b.label || '', maxlength: 40, placeholder: 'Words on the button', 'aria-label': 'Words on the button' });
    const url = h('input', { type: kind === 'blog' ? 'text' : 'url', value: b.url || '', maxlength: 300, placeholder: kind === 'blog' ? 'https://, or /a-page-on-the-site' : 'https://flexmywork.com', 'aria-label': 'Where the button goes', spellcheck: 'false' });
    const lookB = h('span', { class: 'blk-cta' }), show = () => { lookB.textContent = label.value.trim() || 'Button'; };
    label.addEventListener('input', () => { b.label = label.value; show(); touch(); });
    url.addEventListener('input', () => { b.url = url.value.trim(); touch(); });
    show(); el._first = label;
    return h('div', { class: 'blk-box blk-button' }, lookB, h('div', { class: 'blk-fields' }, labelled('Words', label), labelled('Link', url),
      h('div', { class: 'bar' }, h('span', { class: 'grow' }), removeBtn(el))));
  };
  const row = (b) => {
    const el = h('div', { class: 'blk', 'data-type': b.type });
    el._b = b;
    if (b.type === 'h') el.dataset.level = b.level || 2;
    if (b.type === 'callout') el.dataset.tone = b.tone = TONES[b.tone] ? b.tone : 'note';
    el.append(h('div', { class: 'blk-side' },
      h('button', { class: 'blk-add', type: 'button', title: 'Add a block below', 'aria-label': 'Add a block below', onclick: () => { const n = after(el, make('p')); focus(n); openMenu(n, true); } }, icon('plus', 16)),
      h('button', { class: 'blk-grip', type: 'button', draggable: 'true', title: 'Drag to move', 'aria-label': 'Move this block. Drag it, or press the Up and Down arrows. Delete removes it.' }, icon('grip', 16))),
      h('div', { class: 'blk-main' }, body(b, el)));
    return el;
  };
  const after = (ref, b) => { const el = row(b); if (ref) ref.after(el); else col.prepend(el); return el; };
  const focus = (el, end = false) => { if (!el) return; if (el._ed) caret(el._ed, end); else el._first?.focus(); };
  // there is always a place to type: a text block at the end
  const ensure = () => { const last = col.lastElementChild; if (!last || !isText(last._b)) { const el = row(make('p')); col.append(el); return el; } return last; };
  const drop = (el) => { const next = el.nextElementSibling, near = el.previousElementSibling || next; if (next?._b.type === 'ol') next._b.mark = null; el.remove(); closeMenu(); ensure(); changed(true); focus(near?.isConnected ? near : rows()[0], true); };
  const move = (el, by) => {
    const to = by < 0 ? el.previousElementSibling : el.nextElementSibling;
    if (!to) return false;
    if (by < 0) to.before(el); else to.after(el);
    if (el._b.type === 'ol') el._b.mark = null;
    ensure(); changed(true); return true;
  };
  // turn a text block into another kind of text block, keeping its words
  const turn = (el, type, level) => {
    const b = el._b; b.type = type; b.raw = null; b.mark = null; b.indent = '';
    if (type === 'h') { b.level = level || 2; el.dataset.level = b.level; } else delete el.dataset.level;
    if (type === 'callout') { b.tone = TONES[b.tone] ? b.tone : 'note'; el.dataset.tone = b.tone; el._tone.textContent = TONES[b.tone]; } else delete el.dataset.tone;
    el.dataset.type = type; el._ed.dataset.ph = PLACE[type]; el._ed.setAttribute('aria-label', NAME[type]);
    b.text = textOf(el._ed); changed(true);
  };
  const swap = (el, b) => { const n = row(b); el.replaceWith(n); return n; };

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

  // ---- what the host is told, and the numbers at the top ----
  // An empty block at the end is only a place to type, and a block with nothing in it yet is not part of the text.
  const hollow = (b) => (b.type === 'gallery' && !(b.pics || []).length) || (b.type === 'button' && !b.label && !b.url) || (b.type === 'card' && !b.title && !b.url);
  const md = () => { const list = rows().map((r) => r._b).filter((b) => !hollow(b)); while (list.length && list[list.length - 1].type === 'p' && !list[list.length - 1].raw && !list[list.length - 1].text) list.pop(); return serialize(list, list.length ? tail : 0); };
  const stats = h('span', { class: 'wr-stats' }), state = pill('done', 'Saved');
  const count = () => { const n = words(md()); stats.textContent = `${num(n)} ${n === 1 ? 'word' : 'words'} · ${minutes(md())} min to read`; };
  const frame = preview && h('iframe', { class: 'mail', title: 'Preview', sandbox: '' });
  // a dark look, as mail apps that darken every email show it: the colours turned over, pictures left alone
  const DARK = '<style>html{filter:invert(1) hue-rotate(180deg);background:#fff}img{filter:invert(1) hue-rotate(180deg)}</style>';
  let lastHtml = '';
  const paintFrame = () => { if (frame) frame.srcdoc = look.dark ? (lastHtml.includes('</head>') ? lastHtml.replace('</head>', DARK + '</head>') : DARK + lastHtml) : lastHtml; };
  const poke = (wait = 600) => { if (!preview || mode === 'write') return; clearTimeout(timer); timer = setTimeout(async () => { try { lastHtml = await preview(md()); paintFrame(); } catch { /* keeps the last preview */ } }, wait); };

  // ---- undo and redo: the whole text is kept at each step, so moving, adding and removing blocks come back too ----
  const hist = { past: [], next: [], now: null, key: '', at: 0, off: false };
  const whereNow = () => { const el = document.activeElement?.closest?.('.blk'), i = el ? rows().indexOf(el) : -1; return { i, off: i >= 0 && el._ed && document.activeElement === el._ed ? offsetIn(el._ed) : null }; };
  const take = () => ({ blocks: rows().map((r) => { const { _n, ...b } = r._b; return structuredClone(b); }), where: whereNow() });
  const record = (whole) => {
    if (hist.off) return;
    const snap = take(), key = whole ? '' : 't' + snap.where.i, t = Date.now();
    if (!whole && key === hist.key && t - hist.at < 1200) { hist.now = snap; hist.at = t; return; }   // one run of typing is one step
    if (hist.now) hist.past.push(hist.now);
    if (hist.past.length > 200) hist.past.shift();
    hist.now = snap; hist.next = []; hist.key = key; hist.at = t; steps();
  };
  const restore = (snap) => {
    hist.off = true; closeMenu();
    col.textContent = '';
    for (const b of snap.blocks) col.append(row(structuredClone(b)));
    ensure(); tidy(); count(); poke(); outline(); refind();
    hist.off = false; hist.key = ''; onChange();
    const el = rows()[snap.where.i] || col.lastElementChild;
    if (el?._ed && snap.where.off != null) { el._ed.focus(); const r = rangeOf(el._ed, snap.where.off, snap.where.off), s = sel(); s.removeAllRanges(); s.addRange(r); } else focus(el, true);
    el?.scrollIntoView({ block: 'nearest' });
  };
  const undo = () => { if (!hist.past.length) return; hist.next.push(hist.now); hist.now = hist.past.pop(); restore(hist.now); steps(); };
  const redo = () => { if (!hist.next.length) return; hist.past.push(hist.now); hist.now = hist.next.pop(); restore(hist.now); steps(); };
  const tip = (name, title, run, keys) => { const b = h('button', { class: 'wr-tool', type: 'button', title: title + (keys ? ` (${keys})` : ''), 'aria-label': title, onclick: run }, icon(name, 16)); return b; };
  const undoB = tip('undo', 'Undo', undo, 'Ctrl Z'), redoB = tip('redo', 'Redo', redo, 'Ctrl Shift Z');
  function steps() { undoB.disabled = !hist.past.length; redoB.disabled = !hist.next.length; }

  // shape: blocks were added, moved or removed. step: this change is one undo step of its own.
  function changed(shape, step = shape) {
    if (shape) for (const r of rows()) r._b.gap = null;   // blocks moved: the usual space between them, so two never run together
    tidy(); count(); poke(); record(step); outline(); if (find.open) refind(true); onChange();
  }

  // ---- the list of blocks: opened with / in an empty block, or with the + beside a block ----
  function closeMenu() { if (menu) { menu.el.remove(); menu = null; } }
  function openMenu(el, plus, word = '') {
    closeMenu();
    const w = word.toLowerCase().trim(), keys = MENU[kind].filter((k) => BLOCKS[k].join(' ').toLowerCase().includes(w));
    const list = h('div', { class: 'blk-menu', role: 'listbox', 'aria-label': 'Blocks' }, keys.length ? keys.map((k, i) => h('button', { type: 'button', role: 'option', 'aria-selected': String(i === 0), onmousedown: (e) => e.preventDefault(), onclick: () => choose(k) },
      h('i', null, icon(BLOCKS[k][1], 18)), h('span', null, h('b', null, BLOCKS[k][0]), h('small', null, BLOCKS[k][2])))) : h('p', { class: 'muted' }, 'No block by that name. Press Escape to go on writing.'));
    el.querySelector('.blk-main').append(list);
    menu = { el: list, row: el, keys, at: 0, plus };
    if (list.getBoundingClientRect().bottom > window.innerHeight) list.scrollIntoView({ block: 'nearest' });
  }
  const menuAt = (i) => { if (!menu.keys.length) return; menu.at = (i + menu.keys.length) % menu.keys.length; [...menu.el.children].forEach((b, n) => b.setAttribute('aria-selected', String(n === menu.at))); menu.el.children[menu.at].scrollIntoView({ block: 'nearest' }); };
  async function choose(key) {
    const el = menu ? menu.row : null; closeMenu();
    if (!el || !key) return;
    el._ed.textContent = ''; el._b.text = '';
    const [type, level] = key === 'h2' ? ['h', 2] : key === 'h3' ? ['h', 3] : [key];
    if (TEXT_TYPES.includes(type)) { turn(el, type, level); focus(el); return; }
    if (type === 'pic') {
      const p = await choosePicture('Put a picture in the text');
      if (!p) { focus(el); return; }
      const n = swap(el, make('pic', { url: p.url, alt: p.alt, caption: '', wide: false })); focus(ensure() === n ? n : n.nextElementSibling || n); changed(true); return;
    }
    const n = swap(el, make(type, { code: { lang: '' }, gallery: { pics: [], caption: '' }, button: { label: '', url: '' }, card: { title: '', url: '', about: '' }, table: { rows: [['', ''], ['', '']] } }[type] || {}));
    const last = ensure(); changed(true);
    focus(type === 'hr' ? (n.nextElementSibling && isText(n.nextElementSibling._b) ? n.nextElementSibling : last) : n);
  }

  // ---- bold, italic, code, links and headings on the chosen words ----
  const touched = (el) => { if (!el?._ed) return; tame(el._ed); el._b.raw = null; el._b.text = textOf(el._ed); changed(); };
  const here = () => { const s = sel(); if (!s.rangeCount) return null; const n = s.getRangeAt(0).commonAncestorContainer, ed = (n.nodeType === 1 ? n : n.parentElement)?.closest('.blk-text'); return ed && col.contains(ed) ? ed.closest('.blk') : null; };
  const format = (cmd) => { const el = here(); if (!el || (cmd === 'bold' && el._b.type === 'h')) return; /* a heading is bold already */ document.execCommand('styleWithCSS', false, false); document.execCommand(cmd); touched(el); };
  const within = (tag) => { const s = sel(); if (!s.rangeCount) return null; const n = s.getRangeAt(0).startContainer; return (n.nodeType === 1 ? n : n.parentElement)?.closest(tag); };
  const code = () => {
    const el = here(), s = sel(); if (!el || kind !== 'blog') return;
    const inside = within('code');
    if (inside && el.contains(inside)) inside.replaceWith(document.createTextNode(inside.textContent));
    else if (!s.isCollapsed) { const r = s.getRangeAt(0), c = h('code', null, r.toString()); r.deleteContents(); r.insertNode(c); s.selectAllChildren(c); }
    touched(el);
  };
  const heading = (level) => { const el = here(); if (!el) return; const r = rangeIn(el._ed)?.cloneRange(); if (!level || (el._b.type === 'h' && (el._b.level || 2) === level)) turn(el, 'p'); else turn(el, 'h', level); if (r) { const s = sel(); s.removeAllRanges(); s.addRange(r); } place(); };
  const bar = h('div', { class: 'wr-bar', role: 'toolbar', 'aria-label': 'Format the chosen words', hidden: '' });
  const tool = (label, title, run, cls = '', on = false) => h('button', { type: 'button', class: cls, title, 'aria-label': title, 'aria-pressed': String(!!on), onmousedown: (e) => e.preventDefault(), onclick: run }, label);
  const tools = () => {
    const b = here()?._b, lv = b?.type === 'h' ? b.level || 2 : 0;
    bar.textContent = '';
    bar.append(tool('B', 'Bold (Ctrl B)', () => format('bold'), 'b', !!within('strong, b')), tool('I', 'Italic (Ctrl I)', () => format('italic'), 'i', !!within('em, i')), kind === 'blog' && tool(icon('code', 16), 'Code (Ctrl E)', code, '', !!within('code')), tool(icon('link', 16), 'Link (Ctrl K)', linking, '', !!within('a')),
      h('i', { class: 'sep' }), tool(kind === 'blog' ? 'H2' : 'H', 'Heading', () => heading(2), 'word', lv === 2), kind === 'blog' && tool('H3', 'Small heading', () => heading(3), 'word', lv === 3));
  };
  function linking() {
    const el = here(), s = sel(); if (!el || s.isCollapsed) return;
    kept = s.getRangeAt(0).cloneRange();
    const now = within('a'), box = h('input', { type: 'text', placeholder: kind === 'blog' ? 'https://, or /a-page-on-the-site' : 'https://', 'aria-label': 'Where the link goes', value: now?.dataset.href || '', spellcheck: 'false' });
    const back = () => { const x = sel(); x.removeAllRanges(); x.addRange(kept); };
    const done = () => { kept = null; tools(); place(); };
    const apply = () => {
      const url = box.value.trim();
      if (!linkOk(url, kind)) { box.focus(); return say(kind === 'blog' ? 'A link starts with https://, mailto:, / or #.' : 'A link in an email starts with https:// or mailto:.', true); }
      back(); document.execCommand('createLink', false, url); touched(el); done();
    };
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); apply(); } if (e.key === 'Escape') { e.preventDefault(); back(); done(); } });
    bar.textContent = '';
    bar.append(box, tool('Add', 'Add the link', apply, 'word'), now && tool('Remove', 'Remove the link', () => { back(); document.execCommand('unlink'); touched(el); done(); }, 'word'));
    box.focus(); box.select();
  }
  function place() {
    if (kept) return;   // the address of a link is being typed
    const el = here(), s = sel();
    if (!el || s.isCollapsed || !s.toString().trim() || document.activeElement !== el._ed) { bar.hidden = true; return; }
    tools();
    const r = s.getRangeAt(0).getBoundingClientRect();
    bar.hidden = false;
    bar.style.left = Math.max(8, Math.min(window.innerWidth - bar.offsetWidth - 8, r.left + r.width / 2 - bar.offsetWidth / 2)) + 'px';
    bar.style.top = (r.top > 56 ? r.top - bar.offsetHeight - 8 : r.bottom + 8) + 'px';
  }
  const watch = () => { if (!root.isConnected) return document.removeEventListener('selectionchange', watch); place(); };
  bar.addEventListener('focusout', (e) => { if (kept && !bar.contains(e.relatedTarget)) { kept = null; tools(); bar.hidden = true; } });
  // **words**, *words* and `words`, marked the moment the closing mark is typed
  const AUTO = [[/\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, 'strong'], [/(?<![*\w])\*([^*\s](?:[^*]*[^*\s])?)\*$/, 'em'], ...(kind === 'blog' ? [[/`([^`]+)`$/, 'code']] : [])];
  const autoMark = (el) => {
    const s = sel(), n = s.anchorNode;
    if (!s.isCollapsed || !n || n.nodeType !== 3 || n.parentElement.closest('code')) return false;
    const before = n.data.slice(0, s.anchorOffset);
    for (const [re, tag] of AUTO) {
      const m = before.match(re); if (!m) continue;
      if (tag === 'strong' && el._b.type === 'h') continue;
      const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, s.anchorOffset); r.deleteContents();
      const made = h(tag, null, m[1]), gap = document.createTextNode('​');   // the caret lands after the mark, not inside it
      r.insertNode(gap); r.insertNode(made);
      const c = document.createRange(); c.setStart(gap, 1); c.collapse(true); s.removeAllRanges(); s.addRange(c);
      return true;
    }
    return false;
  };

  // ---- pictures that are pasted or dropped: uploaded, put in as a block, and the words asked for ----
  async function addFile(f, el, before = false) {
    say('Uploading the picture');
    try {
      const url = await upload(f), b = make('pic', { url, alt: '', caption: '', wide: false });
      let n;
      if (el?.isConnected && el._ed && !textOf(el._ed) && el._b.type === 'p') n = swap(el, b);
      else { n = row(b); const ref = el?.isConnected ? el : ensure(); if (before) ref.before(n); else ref.after(n); }
      ensure(); changed(true); focus(n);
      say('Picture added. Write what it shows.');
    } catch (e) { fail(e); }
  }
  const mark = (el, before) => { for (const r of col.querySelectorAll('.over-a, .over-b')) r.classList.remove('over-a', 'over-b'); if (el) el.classList.add(before ? 'over-a' : 'over-b'); };
  const under = (e) => { const el = e.target.closest?.('.blk') || rows().reduce((best, r) => (Math.abs(r.getBoundingClientRect().top - e.clientY) < Math.abs((best || r).getBoundingClientRect().top - e.clientY) ? r : best || r), null); if (!el) return [null, false]; const box = el.getBoundingClientRect(); return [el, e.clientY < box.top + box.height / 2]; };

  // ---- keys ----
  function split(el) {
    const ed = el._ed, b = el._b, r = rangeIn(ed); if (!r) return;
    r.deleteContents();
    if (!textOf(ed) && b.type !== 'p') return turn(el, 'p');   // Enter on an empty list item or heading ends it
    if (atStart(ed) && textOf(ed)) { const n = row(make(b.type === 'ul' || b.type === 'ol' ? b.type : 'p', { indent: b.indent || '' })); el.before(n); changed(true); return; }
    const rest = span(ed, r, true).extractContents();
    const n = after(el, make(b.type === 'ul' || b.type === 'ol' ? b.type : 'p', b.type === 'ul' ? { mark: b.mark, indent: b.indent } : { indent: b.type === 'ol' ? b.indent : '' }));
    n._ed.append(rest); tame(n._ed); tame(ed); n._ed.normalize(); ed.normalize();
    b.raw = null; b.text = textOf(ed); n._b.text = textOf(n._ed);
    caret(n._ed, false); changed(true);
  }
  function back(el) {
    const ed = el._ed, b = el._b, prev = el.previousElementSibling;
    if (b.type !== 'p') return turn(el, 'p');
    if (!prev) return;
    if (!prev._ed) { if (!textOf(ed) && rows().length > 1) { el.remove(); ensure(); changed(true); } focus(prev); return; }
    const p = prev._ed;
    while (p.lastChild && p.lastChild.nodeName === 'BR') p.lastChild.remove();
    const at = p.childNodes.length;
    p.append(...ed.childNodes); el.remove();
    const r = document.createRange(); r.setStart(p, at); r.collapse(true);
    p.focus(); const s = sel(); s.removeAllRanges(); s.addRange(r);
    prev._b.raw = null; prev._b.text = textOf(p); changed(true);
  }
  col.addEventListener('keydown', (e) => {
    const el = e.target.closest('.blk'); if (!el) return;
    if (menu && menu.row === el && ['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'].includes(e.key)) {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') closeMenu(); else if (e.key === 'Enter' || e.key === 'Tab') choose(menu.keys[menu.at]).catch(fail); else menuAt(menu.at + (e.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    const up = e.key === 'ArrowUp', down = e.key === 'ArrowDown';
    if (e.target.classList.contains('blk-grip')) {
      if (up || down) { e.preventDefault(); move(el, up ? -1 : 1); e.target.focus(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(el); }
      return;
    }
    if (e.altKey && !e.metaKey && !e.ctrlKey && (up || down)) { e.preventDefault(); const inText = e.target === el._ed, r = inText && rangeIn(el._ed)?.cloneRange(); if (move(el, up ? -1 : 1)) { if (r) { el._ed.focus(); const s = sel(); s.removeAllRanges(); s.addRange(r); } else e.target.focus(); } return; }
    if (e.target.classList.contains('blk-hr')) {
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(el); }
      else if (e.key === 'Enter') { e.preventDefault(); focus(after(el, make('p'))); changed(true); }
      else if (up || down) { e.preventDefault(); focus(up ? el.previousElementSibling : el.nextElementSibling, up); }
      return;
    }
    const ed = el._ed; if (!ed || e.target !== ed) return;
    if ((e.metaKey || e.ctrlKey) && e.altKey && !e.shiftKey && ['Digit0', 'Digit2', 'Digit3'].includes(e.code)) { e.preventDefault(); heading(e.code === 'Digit0' ? 0 : e.code === 'Digit3' && kind === 'blog' ? 3 : 2); return; }
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); format('bold'); }
      else if (k === 'i') { e.preventDefault(); format('italic'); }
      else if (k === 'e' && kind === 'blog') { e.preventDefault(); code(); }
      else if (k === 'k' && !sel().isCollapsed) { e.preventDefault(); place(); linking(); }   // with no words chosen, Ctrl K is the search box
      return;
    }
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); closeMenu(); if (e.shiftKey && ['p', 'quote', 'callout'].includes(el._b.type)) { document.execCommand('insertLineBreak'); } else if (!e.shiftKey) split(el); return; }
    if (e.key === 'Backspace' && atStart(ed)) { e.preventDefault(); closeMenu(); back(el); return; }
    if (e.key === 'Delete' && atEnd(ed) && el.nextElementSibling?._ed) { e.preventDefault(); const next = el.nextElementSibling; if (next._b.type !== 'p') turn(next, 'p'); caret(next._ed, false); back(next); return; }   // joins the next block onto this one
    if (up && onEdge(ed, false) && el.previousElementSibling) { e.preventDefault(); focus(el.previousElementSibling, true); }
    else if (down && onEdge(ed, true) && el.nextElementSibling) { e.preventDefault(); focus(el.nextElementSibling, false); }
  });
  col.addEventListener('input', (e) => {
    const el = e.target.closest('.blk'), ed = el?._ed;
    if (!ed || e.target !== ed) return;   // the other blocks listen for themselves
    const b = el._b;
    if (e.inputType === 'insertText' && (e.data === '*' || e.data === '`')) autoMark(el);
    let t = textOf(ed);
    if (b.type === 'p') {
      // the usual Markdown starts, typed at the beginning of an empty block, make that block
      const raw = ed.textContent.replace(/ /g, ' ').replace(/​/g, '');
      const to = /^#{1,2} $/.test(raw) ? ['h', 2] : raw === '### ' ? ['h', kind === 'blog' ? 3 : 2] : /^[-*] $/.test(raw) ? ['ul'] : /^1[.)] $/.test(raw) ? ['ol'] : raw === '> ' ? ['quote'] : null;
      if (to) { ed.textContent = ''; closeMenu(); turn(el, to[0], to[1]); caret(ed, false); return; }
      if (raw === '---' || (kind === 'blog' && raw === '```')) { ed.textContent = ''; menu = { row: el, el: h('i') }; choose(raw === '---' ? 'hr' : 'code'); return; }
      if (/^\/[a-z0-9 ]*$/i.test(t)) openMenu(el, false, t.slice(1)); else if (menu && (t || !menu.plus)) closeMenu();
    }
    b.raw = null; b.text = t; changed();
  });
  col.addEventListener('paste', (e) => {
    const el = e.target.closest('.blk'), f = pictureIn(e.clipboardData);
    if (f) { e.preventDefault(); addFile(f, el); return; }
    if (!el?._ed || e.target.closest('.blk-text') !== el._ed) return;   // a box inside a block takes plain text by itself
    e.preventDefault();
    const text = (e.clipboardData.getData('text/plain') || '').replace(/\r\n?/g, '\n').replace(/^\n+|\s+$/g, '');
    if (!text) return;
    // an address pasted on chosen words makes them a link; alone in an empty block it becomes a card
    if (WEB.test(text) && !sel().isCollapsed) { document.execCommand('createLink', false, text); touched(el); return; }
    if (WEB.test(text) && !textOf(el._ed) && el._b.type === 'p') { const n = swap(el, make('card', { url: text, title: '', about: '' })); ensure(); closeMenu(); changed(true); focus(n); say('Made a link card. Give it a title, or remove it and paste again inside a sentence.'); return; }
    if (!text.includes('\n') && !BLOCKY.test(text)) { document.execCommand('insertText', false, text); return; }
    // several lines, or Markdown: each part becomes its own block, after this one
    const empty = !textOf(el._ed);
    let at = el;
    for (const b of parse(text, kind)) at = after(at, { ...b, gap: null });
    if (empty) el.remove();
    closeMenu(); ensure(); changed(true); focus(at, true);
  });
  col.addEventListener('dragstart', (e) => { const g = e.target.closest?.('.blk-grip'); if (!g) return e.preventDefault(); drag = g.closest('.blk'); drag.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(drag, 24, 12); });
  col.addEventListener('dragend', () => { drag?.classList.remove('drag'); drag = null; mark(null); });
  const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const insert = (t) => { const el = here() || ensure(); if (!here()) focus(el, true); document.execCommand('insertText', false, t); };
  const page = h('div', { class: 'wr-page' }, col,
    tokens.length ? h('p', { class: 'wr-hint tokens' }, 'Filled in when it is sent: ', tokens.map((t) => h('button', { type: 'button', class: 'chip', title: 'Put ' + t + ' where the caret is', onmousedown: (e) => e.preventDefault(), onclick: () => insert(t) }, t))) : null,
    h('p', { class: 'wr-hint' }, 'Press / for a list of blocks. Choose words to make them bold, italic, a link or a heading. Paste or drop a picture anywhere.'));
  page.addEventListener('dragover', (e) => { if (!drag && !files(e)) return; e.preventDefault(); const [el, before] = under(e); mark(el && el !== drag ? el : null, before); });
  page.addEventListener('dragleave', (e) => { if (!page.contains(e.relatedTarget)) mark(null); });
  page.addEventListener('drop', (e) => {
    if (!drag && !files(e)) return;
    e.preventDefault(); mark(null);
    const [el, before] = under(e);
    if (drag) { if (el && el !== drag) { if (before) el.before(drag); else el.after(drag); if (drag._b.type === 'ol') drag._b.mark = null; ensure(); changed(true); } return; }
    const f = pictureIn(e.dataTransfer); if (f) addFile(f, el, before); else fail(new Error('Only PNG, JPG, WebP and GIF pictures.'));
  });
  page.addEventListener('click', (e) => { if (e.target === page || e.target === col) focus(ensure(), true); });   // a press on the empty paper under the text

  // ---- the outline: every heading, as a list to jump from ----
  const outBox = h('nav', { class: 'wr-out', 'aria-label': 'Outline of the headings', hidden: '' });
  function outline() {
    if (outBox.hidden) return;
    const heads = rows().filter((r) => r._b.type === 'h' && String(r._b.text || '').trim());
    outBox.textContent = '';
    outBox.append(h('b', null, 'Outline'), ...(heads.length ? heads.map((r) => h('button', { type: 'button', 'data-level': r._b.level || 2, onclick: () => { r.scrollIntoView({ block: 'center', behavior: 'smooth' }); focus(r, true); } }, r._ed.textContent)) : [h('p', { class: 'muted' }, 'No headings yet. Type ## and a space at the start of a block to make one.')]));
  }
  const outB = tip('outline', 'Outline of the headings', () => { outBox.hidden = !outBox.hidden; outB.setAttribute('aria-pressed', String(!outBox.hidden)); root.classList.toggle('outlined', !outBox.hidden); outline(); });

  // ---- find and replace, across every text block ----
  const find = { open: false, hits: [], at: 0 };
  const fq = h('input', { type: 'search', placeholder: 'Find', 'aria-label': 'Find in the text', spellcheck: 'false' }), fr = h('input', { type: 'text', placeholder: 'Replace with', 'aria-label': 'Replace with', spellcheck: 'false' });
  const fn = h('span', { class: 'muted', role: 'status' }), fcase = h('button', { type: 'button', class: 'wr-tool word', 'aria-pressed': 'false', title: 'Match capital letters', onclick: () => { fcase.setAttribute('aria-pressed', String(fcase.getAttribute('aria-pressed') !== 'true')); refind(); } }, 'Aa');
  function refind(keep) {
    const q = fq.value, exact = fcase.getAttribute('aria-pressed') === 'true';
    find.hits = [];
    if (find.open && q) for (const r of rows()) { if (!r._ed) continue; const text = exact ? r._ed.textContent : r._ed.textContent.toLowerCase(), want = exact ? q : q.toLowerCase(); for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + want.length)) find.hits.push({ el: r, from: i, to: i + q.length }); }
    find.at = keep ? Math.min(find.at, Math.max(0, find.hits.length - 1)) : 0;
    paintFind(!keep);
  }
  function paintFind(show) {
    const hit = find.hits[find.at];
    fn.textContent = !fq.value ? '' : find.hits.length ? `${find.at + 1} of ${num(find.hits.length)}` : 'Not found';
    if (marks) { marks.delete('wr-find'); marks.delete('wr-find-now'); if (find.hits.length) { marks.set('wr-find', new Highlight(...find.hits.map((x) => rangeOf(x.el._ed, x.from, x.to)))); marks.set('wr-find-now', new Highlight(rangeOf(hit.el._ed, hit.from, hit.to))); } }
    for (const r of col.querySelectorAll('.found')) r.classList.remove('found');
    if (hit) { hit.el.classList.add('found'); if (show) hit.el.scrollIntoView({ block: 'center' }); }
  }
  const step = (by) => { if (!find.hits.length) return; find.at = (find.at + by + find.hits.length) % find.hits.length; paintFind(true); };
  const swapHit = (x) => { const r = rangeOf(x.el._ed, x.from, x.to); r.deleteContents(); if (fr.value) r.insertNode(document.createTextNode(fr.value)); x.el._ed.normalize(); tame(x.el._ed); x.el._b.raw = null; x.el._b.text = textOf(x.el._ed); };
  const replaceOne = () => { const x = find.hits[find.at]; if (!x) return; swapHit(x); changed(false, true); refind(true); paintFind(true); };
  const replaceAll = () => { const n = find.hits.length; if (!n) return; for (const x of [...find.hits].reverse()) swapHit(x); changed(false, true); refind(); say(`Replaced ${num(n)} ${n === 1 ? 'place' : 'places'}. Undo puts them back.`); };
  const findBar = h('div', { class: 'wr-find', role: 'search', 'aria-label': 'Find and replace', hidden: '' }, h('span', { class: 'search' }, icon('search'), fq), fn, tip('up', 'The one before', () => step(-1), 'Shift Enter'), tip('down', 'The next one', () => step(1), 'Enter'), fcase,
    h('i', { class: 'sep' }), fr, button('Replace', 'sm', replaceOne), button('Replace all', 'sm', replaceAll), h('span', { class: 'grow' }), tip('close', 'Close', () => openFind(false), 'Esc'));
  function openFind(on) {
    find.open = on; findBar.hidden = !on; findB.setAttribute('aria-pressed', String(on));
    if (on) { const s = sel().toString(); if (s && !s.includes('\n') && here()) fq.value = s; refind(); fq.focus(); fq.select(); } else { refind(); }
  }
  fq.addEventListener('input', () => refind());
  findBar.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); openFind(false); focus(find.hits[find.at]?.el || ensure(), true); } else if (e.key === 'Enter' && e.target === fq) { e.preventDefault(); step(e.shiftKey ? -1 : 1); } else if (e.key === 'Enter' && e.target === fr) { e.preventDefault(); replaceOne(); } });
  const findB = tip('search', 'Find and replace', () => openFind(!find.open), 'Ctrl F');

  // ---- the keys, as a list ----
  const keysBox = h('div', { class: 'wr-keys', hidden: '' }, h('b', null, 'Keys'), h('dl', null, KEYS.flatMap(([k, t]) => [h('dt', null, kbd(k)), h('dd', null, t)])), h('p', { class: 'muted' }, 'On a Mac, Cmd in place of Ctrl. Every block can be moved and removed from its handle with the keyboard: Tab to the handle, then the arrows or Delete.'));
  const keysB = tip('keys', 'Keys', () => { keysBox.hidden = !keysBox.hidden; keysB.setAttribute('aria-pressed', String(!keysBox.hidden)); });

  // ---- the frame: state and numbers, what to show, and the full-width mode ----
  const setMode = (v) => { mode = v; root.dataset.mode = v; poke(0); };
  const wide = button('Focus', 'quiet', () => { const on = root.classList.toggle('focus'); document.body.classList.toggle('writing', on); wide.lastChild.textContent = on ? 'Leave focus' : 'Focus'; if (on && mode === 'both') { setMode('write'); modes?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === 'write'))); } }, 'focus');
  wide.title = 'Only the text, full width. Escape leaves it.';
  const modes = preview && seg([['write', 'Write'], ['both', 'Side by side'], ['read', 'Preview']], mode, setMode, 'What to show');
  const viewBar = preview && h('div', { class: 'wr-viewbar' }, h('span', { class: 'muted' }, kind === 'email' ? 'As it arrives' : 'As the site shows it'), h('span', { class: 'grow' }),
    seg([['', 'Desktop'], ['phone', 'Phone']], '', (v) => { look.width = v; frame.className = 'mail ' + v; }, 'Width of the preview'),
    kind === 'email' && seg([['', 'Light'], ['dark', 'Dark']], '', (v) => { look.dark = v === 'dark'; root.classList.toggle('darkview', look.dark); paintFrame(); }, 'Light or dark'));
  const root = h('div', { class: 'wr', 'data-mode': mode, 'data-kind': kind },
    h('div', { class: 'wr-top' }, state, stats, h('span', { class: 'grow' }), h('div', { class: 'wr-tools', role: 'toolbar', 'aria-label': 'Writing tools' }, undoB, redoB, findB, outB, keysB), modes, wide),
    findBar, keysBox,
    h('div', { class: 'wr-panes' }, h('div', { class: 'wr-main' }, outBox, page), preview && h('div', { class: 'wr-view' }, viewBar, beside, frame, kind === 'email' && h('p', { class: 'wr-darknote muted' }, 'Dark shows the email the way mail apps that darken every email do. It is a close guess, not the exact picture.'))), bar);
  root.addEventListener('keydown', (e) => {
    const mod = (e.metaKey || e.ctrlKey) && !e.altKey, k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); redo(); return; }
    if (mod && k === 'f' && !e.shiftKey) { e.preventDefault(); openFind(true); return; }
    if (e.key === 'Escape' && !e.defaultPrevented && !menu) {
      if (!keysBox.hidden) { e.preventDefault(); keysB.click(); }
      else if (root.classList.contains('focus')) { e.preventDefault(); wide.click(); }
    }
  });
  document.addEventListener('selectionchange', watch);
  col.addEventListener('focusout', () => setTimeout(() => { if (menu && !col.contains(document.activeElement)) closeMenu(); }, 150));

  for (const b of first) col.append(row(b));
  ensure(); tidy(); count(); poke(0);
  hist.now = take(); steps();

  return {
    el: root, value: md, poke,
    problems: () => {
      const out = [], see = (r, sentence, el) => { if (!out.length) (el || r._first)?.focus(); out.push(sentence); };
      for (const r of rows()) {
        const b = r._b;
        if (b.type === 'pic' && !String(b.alt || '').trim()) see(r, 'A picture has no words yet. Write what it shows.');
        if (b.type === 'gallery' && (b.pics || []).some((p) => !String(p.alt || '').trim())) see(r, 'A picture in a gallery has no words yet. Write what it shows.', r.querySelector('.gal-cell.need input'));
        if (b.type === 'button' && !hollow(b)) {
          if (!String(b.label || '').trim()) see(r, 'A button has a link but no words.');
          else if (!(kind === 'blog' ? /^(https:\/\/|\/(?!\/))[^\s)"'<>]*$/ : WEB).test(b.url || '')) see(r, kind === 'blog' ? 'A button needs a link that starts with https:// or /.' : 'A button needs a link that starts with https://.');
        }
        if (b.type === 'card' && !hollow(b)) {
          if (!WEB.test(b.url || '')) see(r, 'A link card needs a link that starts with https://.');
          else if (!String(b.title || '').trim()) see(r, 'A link card needs a title.');
        }
      }
      return out;
    },
    focus: () => focus(rows()[0], true),
    // s: 'saved' | 'dirty' | 'saving'. hint: one line said on hover, such as when it was saved.
    setState: (s, hint = '') => { state.className = 'pill ' + (s === 'saved' ? 'published' : s === 'saving' ? 'sending' : 'draft'); state.textContent = s === 'saved' ? 'Saved' : s === 'saving' ? 'Saving' : 'Not saved yet'; state.title = hint; },
  };
}
