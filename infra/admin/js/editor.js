// The writer: one block editor, shared by the blog and the newsletter.
//
// What is kept and sent is Markdown, nothing else. The page is only a way to write it: every block is read
// back into Markdown by markdown.js, a block that was not touched is written back exactly as it came in,
// and what is typed or pasted goes onto the page as text, never as markup. Bold, italic and links are the
// browser's own editing commands on plain elements; the elements are read back as ** * and [ ]( ).
//
//   const w = writer({ kind: 'blog' | 'email', value, button, onChange, preview })
//   w.el            the node to put on the page
//   w.value()       the Markdown
//   w.button()      { label, url } of the button block (email only; it is not part of the Markdown)
//   w.problems()    what must be fixed before saving, as sentences (a picture without its words)
//   w.setState(s)   'saved' | 'dirty' | 'saving': the mark at the top left
//
// Keys: Enter a new block, Shift Enter a new line, / a list of blocks, Ctrl or Cmd with B, I, K (link) and
// E (code), Alt Up and Alt Down move the block. The handle beside a block drags it; with the handle in
// focus, Up and Down move the block and Delete removes it.
import { h, icon, button, seg, pill, input, num, say, fail } from './ui.js';
import { parse, serialize, runs, inline, words, minutes, linkOk, TEXT_TYPES } from './markdown.js';
import { choosePicture, upload, pictureIn } from './picture.js';

// key: [name, icon, one line about it]
const BLOCKS = {
  p: ['Text', 'text', 'A plain paragraph'], h2: ['Heading', 'heading', 'A big line that starts a part'], h3: ['Small heading', 'heading', 'A smaller line inside a part'],
  ul: ['List', 'list', 'Points, in any order'], ol: ['Numbered list', 'numbered', 'Steps, one after another'], quote: ['Quote', 'quote', 'Words someone said'],
  pic: ['Picture', 'pictures', 'From the library, or a new one'], hr: ['Divider', 'divider', 'A line between two parts'], code: ['Code', 'code', 'Shown exactly as typed'],
  button: ['Button', 'cta', 'One big link, at the end of the email'],
};
const MENU = { blog: ['p', 'h2', 'h3', 'ul', 'ol', 'quote', 'pic', 'hr', 'code'], email: ['p', 'h2', 'ul', 'ol', 'pic', 'button'] };
const PLACE = { p: 'Write, or press / for a list of blocks', h: 'Heading', ul: 'List item', ol: 'List item', quote: 'Quote' };
const NAME = { p: 'Paragraph', h: 'Heading', ul: 'List item', ol: 'Numbered list item', quote: 'Quote' };
const BLOCKY = /^(#{1,4}\s|[-*]\s|\d+\.\s|>\s?|```|!\[[^\]]*\]\(https:)/;
const isText = (b) => TEXT_TYPES.includes(b.type);
const make = (type, more) => ({ type, text: '', gap: null, raw: null, ...more });

// ---- the caret ----
const sel = () => window.getSelection();
const rangeIn = (ed) => { const s = sel(); if (!s.rangeCount) return null; const r = s.getRangeAt(0); return ed.contains(r.commonAncestorContainer) ? r : null; };
const span = (ed, r, after) => { const x = document.createRange(); x.selectNodeContents(ed); if (after) x.setStart(r.endContainer, r.endOffset); else x.setEnd(r.startContainer, r.startOffset); return x; };
const atStart = (ed) => { const r = rangeIn(ed); return !!r && r.collapsed && span(ed, r, false).toString().length === 0; };
const atEnd = (ed) => { const r = rangeIn(ed); return !!r && r.collapsed && span(ed, r, true).toString().length === 0; };
const caret = (ed, end) => { ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(!end); const s = sel(); s.removeAllRanges(); s.addRange(r); };
// is the caret on the first (or last) line of the block? Told from where it is drawn.
const onEdge = (ed, last) => {
  const r = rangeIn(ed); if (!r) return false;
  const c = r.getClientRects()[0], box = ed.getBoundingClientRect(), line = parseFloat(getComputedStyle(ed).lineHeight) || 24;
  if (!c) return last ? atEnd(ed) : atStart(ed);
  return last ? c.bottom > box.bottom - line * 0.8 : c.top < box.top + line * 0.8;
};

export function writer({ kind = 'blog', value = '', button: cta = null, onChange = () => {}, preview = null }) {
  const first = parse(value, kind), tail = first.length ? first.tail : 0;
  const col = h('div', { class: 'wr-col', role: 'group', 'aria-label': 'The text, block by block' });
  const rows = () => [...col.children];
  let menu = null, kept = null, drag = null, timer, mode = preview && window.innerWidth >= 1180 ? 'both' : 'write';

  // ---- reading a block back from the page: elements become marks, text stays text ----
  const read = (node, mark = {}, out = []) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { if (n.data) out.push({ text: n.data.replace(/ /g, ' '), ...mark }); continue; }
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
  const body = (b, el) => {
    if (isText(b)) {
      const ed = h('div', { class: 'blk-text', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': NAME[b.type], 'data-ph': PLACE[b.type], spellcheck: 'true' });
      fill(ed, b.text); el._ed = ed;
      return ed;
    }
    const touch = () => { b.raw = null; changed(); };
    if (b.type === 'pic') {
      const img = h('img', { src: b.url, alt: '' });
      const alt = input({ value: b.alt || '', maxlength: 160, placeholder: 'What the picture shows. Needed.', 'aria-label': 'What the picture shows' });
      const cap = input({ value: b.caption || '', maxlength: 200, placeholder: 'A line under the picture, if you want one', 'aria-label': 'Line under the picture' });
      const need = () => el.classList.toggle('need', !alt.value.trim());
      alt.addEventListener('input', () => { b.alt = alt.value; need(); touch(); });
      cap.addEventListener('input', () => { b.caption = cap.value; touch(); });
      need(); el._first = alt;
      return h('figure', { class: 'blk-pic' }, img, h('div', { class: 'blk-fields' },
        h('label', null, h('span', null, 'Shows'), alt), h('label', null, h('span', null, 'Caption'), cap),
        h('div', { class: 'bar' }, h('small', { class: 'warn' }, 'Write what the picture shows. It is read aloud to people who cannot see it.'), h('span', { class: 'grow' }),
          button('Change', 'sm', async () => { const p = await choosePicture('Change the picture', { alt: b.alt, url: b.url }); if (!p) return; b.url = p.url; b.alt = p.alt; img.src = p.url; alt.value = p.alt; need(); touch(); }, 'pictures'),
          button('Remove', 'quiet sm', () => drop(el), 'trash'))));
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
      return h('div', { class: 'blk-codebox' }, h('div', { class: 'bar' }, lang, h('span', { class: 'grow' }), button('Remove', 'quiet sm', () => drop(el), 'trash')), box);
    }
    // the button of an email: kept beside the Markdown, and always shown last
    const label = input({ value: b.label || '', maxlength: 40, placeholder: 'Words on the button', 'aria-label': 'Words on the button' });
    const url = h('input', { type: 'url', value: b.url || '', maxlength: 300, placeholder: 'https://flexmywork.com', 'aria-label': 'Where the button goes' });
    const look = h('span', { class: 'blk-cta' }), show = () => { look.textContent = label.value.trim() || 'Button'; };
    label.addEventListener('input', () => { b.label = label.value; show(); changed(); });
    url.addEventListener('input', () => { b.url = url.value; changed(); });
    show(); el._first = label;
    return h('div', { class: 'blk-button' }, look, h('div', { class: 'blk-fields' }, h('label', null, h('span', null, 'Words'), label), h('label', null, h('span', null, 'Link'), url),
      h('div', { class: 'bar' }, h('small', null, 'One button, always at the end of the email.'), h('span', { class: 'grow' }), button('Remove', 'quiet sm', () => drop(el), 'trash'))));
  };
  const row = (b) => {
    const el = h('div', { class: 'blk', 'data-type': b.type });
    el._b = b;
    if (b.type === 'h') el.dataset.level = b.level || 2;
    const fixed = b.type === 'button';
    el.append(h('div', { class: 'blk-side' },
      !fixed && h('button', { class: 'blk-add', type: 'button', title: 'Add a block below', 'aria-label': 'Add a block below', onclick: () => { const n = after(el, make('p')); focus(n); openMenu(n, true); } }, icon('plus', 16)),
      !fixed && h('button', { class: 'blk-grip', type: 'button', draggable: 'true', title: 'Drag to move', 'aria-label': 'Move this block. Drag it, or press the Up and Down arrows. Delete removes it.' }, icon('grip', 16))),
      h('div', { class: 'blk-main' }, body(b, el)));
    return el;
  };
  const after = (ref, b) => { const el = row(b); if (ref) ref.after(el); else col.prepend(el); return el; };
  const focus = (el, end = false) => { if (!el) return; if (el._ed) caret(el._ed, end); else el._first?.focus(); };
  const cta0 = () => rows().find((r) => r._b.type === 'button');
  // there is always a place to type: a text block at the end (before the button, when there is one)
  const ensure = () => { const list = rows().filter((r) => r._b.type !== 'button'), last = list[list.length - 1]; if (!last || !isText(last._b)) { const el = row(make('p')); if (last) last.after(el); else col.prepend(el); return el; } return last; };
  const drop = (el) => { const next = el.nextElementSibling, near = el.previousElementSibling || next; if (next?._b.type === 'ol') next._b.mark = null; el.remove(); closeMenu(); ensure(); changed(true); focus(near?.isConnected ? near : rows()[0], true); };
  const move = (el, by) => {
    const to = by < 0 ? el.previousElementSibling : el.nextElementSibling;
    if (!to || to._b.type === 'button') return false;
    if (by < 0) to.before(el); else to.after(el);
    if (el._b.type === 'ol') el._b.mark = null;
    changed(true); return true;
  };
  // turn a text block into another kind of text block, keeping its words
  const turn = (el, type, level) => {
    const b = el._b; b.type = type; b.raw = null; b.mark = null; b.indent = '';
    if (type === 'h') { b.level = level || 2; el.dataset.level = b.level; } else delete el.dataset.level;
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
  // An empty block at the end is only a place to type: it is not part of the text.
  const md = () => { const list = rows().filter((r) => r._b.type !== 'button').map((r) => r._b); while (list.length && list[list.length - 1].type === 'p' && !list[list.length - 1].raw && !list[list.length - 1].text) list.pop(); return serialize(list, list.length ? tail : 0); };
  const stats = h('span', { class: 'wr-stats' }), state = pill('done', 'Saved');
  const count = () => { const n = words(md()); stats.textContent = `${num(n)} ${n === 1 ? 'word' : 'words'} · ${minutes(md())} min to read`; };
  const frame = preview && h('iframe', { class: 'mail', title: 'Preview', sandbox: '' });
  const poke = (wait = 600) => { if (!preview || mode === 'write') return; clearTimeout(timer); timer = setTimeout(async () => { try { frame.srcdoc = await preview(md()); } catch { /* keeps the last preview */ } }, wait); };
  function changed(shape) {
    if (shape) for (const r of rows()) r._b.gap = null;   // blocks moved: the usual space between them, so two never run together
    tidy(); count(); poke(); onChange();
  }

  // ---- the list of blocks: opened with / in an empty block, or with the + beside a block ----
  function closeMenu() { if (menu) { menu.el.remove(); menu = null; } }
  function openMenu(el, plus, word = '') {
    closeMenu();
    const keys = MENU[kind].filter((k) => (k !== 'button' || !cta0()) && (BLOCKS[k][0] + ' ' + BLOCKS[k][2]).toLowerCase().includes(word.toLowerCase()));
    if (!keys.length) return;
    const list = h('div', { class: 'blk-menu', role: 'listbox', 'aria-label': 'Blocks' }, keys.map((k, i) => h('button', { type: 'button', role: 'option', 'aria-selected': String(i === 0), onmousedown: (e) => e.preventDefault(), onclick: () => choose(k) },
      h('i', null, icon(BLOCKS[k][1], 18)), h('span', null, h('b', null, BLOCKS[k][0]), h('small', null, BLOCKS[k][2])))));
    el.querySelector('.blk-main').append(list);
    menu = { el: list, row: el, keys, at: 0, plus };
    if (list.getBoundingClientRect().bottom > window.innerHeight) list.scrollIntoView({ block: 'nearest' });
  }
  const menuAt = (i) => { menu.at = (i + menu.keys.length) % menu.keys.length; [...menu.el.children].forEach((b, n) => b.setAttribute('aria-selected', String(n === menu.at))); menu.el.children[menu.at].scrollIntoView({ block: 'nearest' }); };
  async function choose(key) {
    const el = menu ? menu.row : null; closeMenu();
    if (!el) return;
    el._ed.textContent = ''; el._b.text = '';
    const [type, level] = key === 'h2' ? ['h', 2] : key === 'h3' ? ['h', 3] : [key];
    if (TEXT_TYPES.includes(type)) { turn(el, type, level); focus(el); return; }
    if (type === 'pic') {
      const p = await choosePicture('Put a picture in the text');
      if (!p) { focus(el); return; }
      const n = swap(el, make('pic', { url: p.url, alt: p.alt, caption: '' })); focus(ensure() === n ? n : n.nextElementSibling || n); changed(true); return;
    }
    if (type === 'button') { el.remove(); const n = row(make('button', { label: '', url: '' })); col.append(n); ensure(); changed(true); focus(n); return; }
    const n = swap(el, make(type, type === 'code' ? { lang: '' } : {}));
    const last = ensure(); changed(true);
    focus(type === 'code' ? n : (n.nextElementSibling && isText(n.nextElementSibling._b) ? n.nextElementSibling : last));
  }

  // ---- bold, italic, code and links on the chosen words ----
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
  const bar = h('div', { class: 'wr-bar', role: 'toolbar', 'aria-label': 'Format the chosen words', hidden: '' });
  const tool = (label, title, run, cls = '') => h('button', { type: 'button', class: cls, title, 'aria-label': title, onmousedown: (e) => e.preventDefault(), onclick: run }, label);
  const tools = () => { bar.textContent = ''; bar.append(tool('B', 'Bold', () => format('bold'), 'b'), tool('I', 'Italic', () => format('italic'), 'i'), kind === 'blog' && tool(icon('code', 16), 'Code', code), tool(icon('link', 16), 'Link', linking)); };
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
    if (!el || s.isCollapsed || !s.toString().trim()) { bar.hidden = true; return; }
    const r = s.getRangeAt(0).getBoundingClientRect();
    bar.hidden = false;
    bar.style.left = Math.max(8, Math.min(window.innerWidth - bar.offsetWidth - 8, r.left + r.width / 2 - bar.offsetWidth / 2)) + 'px';
    bar.style.top = (r.top > 56 ? r.top - bar.offsetHeight - 8 : r.bottom + 8) + 'px';
  }
  const watch = () => { if (!root.isConnected) return document.removeEventListener('selectionchange', watch); place(); };
  bar.addEventListener('focusout', (e) => { if (kept && !bar.contains(e.relatedTarget)) { kept = null; tools(); bar.hidden = true; } });
  tools();

  // ---- pictures that are pasted or dropped: uploaded, put in as a block, and the words asked for ----
  async function addFile(f, el, before = false) {
    say('Uploading the picture');
    try {
      const url = await upload(f), b = make('pic', { url, alt: '', caption: '' });
      let n;
      if (el?.isConnected && el._ed && !textOf(el._ed) && el._b.type === 'p') n = swap(el, b);
      else { n = row(b); const ref = el?.isConnected && el._b.type !== 'button' ? el : ensure(); if (before) ref.before(n); else ref.after(n); }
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
    if (e.altKey && (up || down) && el._b.type !== 'button') { e.preventDefault(); const inText = e.target === el._ed, r = inText && rangeIn(el._ed)?.cloneRange(); if (move(el, up ? -1 : 1)) { if (r) { el._ed.focus(); const s = sel(); s.removeAllRanges(); s.addRange(r); } else e.target.focus(); } return; }
    if (e.target.classList.contains('blk-hr')) {
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(el); }
      else if (e.key === 'Enter') { e.preventDefault(); focus(after(el, make('p'))); changed(true); }
      else if (up || down) { e.preventDefault(); focus(up ? el.previousElementSibling : el.nextElementSibling, up); }
      return;
    }
    const ed = el._ed; if (!ed || e.target !== ed) return;
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') { e.preventDefault(); format('bold'); }
      else if (k === 'i') { e.preventDefault(); format('italic'); }
      else if (k === 'e' && kind === 'blog') { e.preventDefault(); code(); }
      else if (k === 'k' && !sel().isCollapsed) { e.preventDefault(); place(); linking(); }   // with no words chosen, Ctrl K is the search box
      return;
    }
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); closeMenu(); if (e.shiftKey && (el._b.type === 'p' || el._b.type === 'quote')) { document.execCommand('insertLineBreak'); } else if (!e.shiftKey) split(el); return; }
    if (e.key === 'Backspace' && atStart(ed)) { e.preventDefault(); closeMenu(); back(el); return; }
    if (e.key === 'Delete' && atEnd(ed) && el.nextElementSibling?._ed && el.nextElementSibling._b.type !== 'button') { e.preventDefault(); const next = el.nextElementSibling; if (next._b.type !== 'p') turn(next, 'p'); caret(next._ed, false); back(next); return; }   // joins the next block onto this one
    if (up && onEdge(ed, false) && el.previousElementSibling) { e.preventDefault(); focus(el.previousElementSibling, true); }
    else if (down && onEdge(ed, true) && el.nextElementSibling) { e.preventDefault(); focus(el.nextElementSibling, false); }
  });
  col.addEventListener('input', (e) => {
    const el = e.target.closest('.blk'), ed = el?._ed;
    if (!ed || e.target !== ed) return;   // the other blocks listen for themselves
    const b = el._b; let t = textOf(ed);
    if (b.type === 'p') {
      // the usual Markdown starts, typed at the beginning of an empty block, make that block
      const raw = ed.textContent.replace(/ /g, ' ');
      const to = /^#{1,2} $/.test(raw) ? ['h', 2] : raw === '### ' ? ['h', kind === 'blog' ? 3 : 2] : /^[-*] $/.test(raw) ? ['ul'] : /^1[.)] $/.test(raw) ? ['ol'] : kind === 'blog' && raw === '> ' ? ['quote'] : null;
      if (to) { ed.textContent = ''; closeMenu(); turn(el, to[0], to[1]); caret(ed, false); return; }
      if (kind === 'blog' && (raw === '---' || raw === '```')) { ed.textContent = ''; menu = { row: el, el: h('i') }; choose(raw === '---' ? 'hr' : 'code'); return; }
      if (/^\/[a-z ]*$/i.test(t)) openMenu(el, false, t.slice(1)); else if (menu && (t || !menu.plus)) closeMenu();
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
  const page = h('div', { class: 'wr-page' }, col, h('p', { class: 'wr-hint' }, 'Press / for a list of blocks. Choose words to make them bold, italic or a link. Paste or drop a picture anywhere.'));
  page.addEventListener('dragover', (e) => { if (!drag && !files(e)) return; e.preventDefault(); const [el, before] = under(e); if (el && el !== drag && el._b.type !== 'button') mark(el, before); else mark(el && el._b.type === 'button' ? el : null, true); });
  page.addEventListener('dragleave', (e) => { if (!page.contains(e.relatedTarget)) mark(null); });
  page.addEventListener('drop', (e) => {
    if (!drag && !files(e)) return;
    e.preventDefault(); mark(null);
    let [el, before] = under(e); if (el?._b.type === 'button') before = true;
    if (drag) { if (el && el !== drag) { if (before) el.before(drag); else el.after(drag); if (drag._b.type === 'ol') drag._b.mark = null; changed(true); } return; }
    const f = pictureIn(e.dataTransfer); if (f) addFile(f, el, before); else fail(new Error('Only PNG, JPG, WebP and GIF pictures.'));
  });
  page.addEventListener('click', (e) => { if (e.target === page || e.target === col) focus(ensure(), true); });   // a press on the empty paper under the text

  // ---- the frame: state and numbers, what to show, and the full-width mode ----
  const setMode = (v) => { mode = v; root.dataset.mode = v; poke(0); };
  const wide = button('Focus', 'quiet', () => { const on = root.classList.toggle('focus'); document.body.classList.toggle('writing', on); wide.lastChild.textContent = on ? 'Leave focus' : 'Focus'; if (on && mode === 'both') { setMode('write'); modes?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === 'write'))); } }, 'focus');
  wide.title = 'Only the text, full width. Escape leaves it.';
  const modes = preview && seg([['write', 'Write'], ['both', 'Side by side'], ['read', 'Preview']], mode, setMode, 'What to show');
  const root = h('div', { class: 'wr', 'data-mode': mode, 'data-kind': kind },
    h('div', { class: 'wr-top' }, state, stats, h('span', { class: 'grow' }), modes, wide),
    h('div', { class: 'wr-panes' }, page, preview && h('div', { class: 'wr-view' }, frame)), bar);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && root.classList.contains('focus') && !menu) { e.preventDefault(); wide.click(); } });
  document.addEventListener('selectionchange', watch);
  col.addEventListener('focusout', () => setTimeout(() => { if (menu && !col.contains(document.activeElement)) closeMenu(); }, 150));

  for (const b of first) col.append(row(b));
  if (cta && (cta.label || cta.url)) col.append(row(make('button', { label: cta.label || '', url: cta.url || '' })));
  ensure(); tidy(); count(); poke(0);

  return {
    el: root, value: md, poke,
    button: () => { const b = cta0()?._b; return { label: (b?.label || '').trim(), url: (b?.url || '').trim() }; },
    problems: () => {
      const out = [], b = cta0()?._b;
      const bare = rows().find((r) => r._b.type === 'pic' && !String(r._b.alt || '').trim());
      if (bare) { out.push('A picture has no words yet. Write what it shows.'); bare._first.focus(); }
      if (b && (b.label || '').trim() && !/^https:\/\/\S+$/.test((b.url || '').trim())) { out.push('The button needs a link that starts with https://.'); if (!bare) cta0()._first.focus(); }
      if (b && !(b.label || '').trim() && (b.url || '').trim()) out.push('The button has a link but no words.');
      return out;
    },
    focus: () => focus(rows()[0], true),
    // s: 'saved' | 'dirty' | 'saving'. hint: one line said on hover, such as when it was saved.
    setState: (s, hint = '') => { state.className = 'pill ' + (s === 'saved' ? 'published' : s === 'saving' ? 'sending' : 'draft'); state.textContent = s === 'saved' ? 'Saved' : s === 'saving' ? 'Saving' : 'Not saved yet'; state.title = hint; },
  };
}
