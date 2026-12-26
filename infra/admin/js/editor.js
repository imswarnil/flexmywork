// The writer: one block editor for everything we write. Newsletters, email templates, journey emails, blog posts, an
// email to one person, an answer to a case, a changelog entry.
//
//   const w = writer({ mount, kind: 'email' | 'blog', value, onChange })
//
//   mount        an element: the writer is put in it (it is emptied first). Leave it out and put w.el on the page yourself.
//   kind         which reader the words are for. An email has no code, tables or small headings.
//   value        Markdown to begin with. What comes out is Markdown too; a block that was not touched comes out exactly as it went in.
//   onChange     (md) => {}      after every change
//   stored       true when what is opened is already saved. Without it the mark says "Not saved yet" until `save` has run; without `save` there is no mark.
//   save         async (md) => {}   saves by itself 2 seconds after the last change, and shows Saving, Saved, or why not. A `return false` means "not now".
//   preview      async (md) => html   the real email or page, from the API. With it there is a preview: computer, phone, light, dark.
//   tokens       ['{name}', '{first}']   words that are filled in when it is sent, offered in the tool bar
//   full         true: the big layout, with the blocks on the left and the settings on the right. It fills its mount, so give the mount
//                a height (a page calls full(true) from shell.js). Without it: a small one, for a card or a drawer, with a button that opens the big one.
//   top          nodes above the paper: the line in the inbox
//   head, foot   nodes above and below the words, on the paper: a title, a cover
//   bar          { left: [nodes], right: [nodes] }   the page's own buttons, in the writer's top bar (big layout only)
//   theme        { accent, background, width, font, header, footer }   how the paper looks (emails). w.setTheme(theme) changes it.
//   aside        [[name, icon, () => nodes]]   more tabs at the right, such as the settings of a post
//   placeholder  the words shown in an empty text
//
//   w.el   w.value()   w.set(md)   w.focus()   w.poke() draws the preview again   w.flush() saves now, if something is waiting
//   w.problems()   what must be fixed before saving, as sentences. The first is brought into view; problems(true) only tells.
//   w.setState('saved' | 'dirty' | 'saving', hint)   the mark at the top, for a page that saves by itself without `save`
//   w.dirty()      true while something is not saved     w.stop()  the page is left: no more saving
//
// Keys: / the blocks, Enter a new block, Shift Enter a new line. Ctrl or Cmd with B, I, K (link), E (code), Z, Shift Z, F (find);
// with Alt and 0, 2, 3: text, heading, small heading. Alt Up and Down move a block. The handle beside a block drags it, and opens its menu.
// The sheet itself is writer/sheet.js, the blocks and their settings writer/blocks.js, saved components writer/components.js.
import { h, icon, fill, button, iconButton, menu, menuButton, seg, input, kbd, num, say, fail, float, modal } from './ui.js';
import { parse, words, minutes, linkOk } from './markdown.js';
import { pictureIn } from './picture.js';
import { sheet, isText, sel, rangeIn, offsetIn, rangeOf, tame, textOf } from './writer/sheet.js';
import { BLOCKS, MENU, make, settings, nameOf, wrong } from './writer/blocks.js';
import { components, saveComponent, askChange, savedPanel } from './writer/components.js';

const KEYS = [['/', 'The blocks'], ['Enter', 'A new block'], ['Shift Enter', 'A new line in the same block'], ['Ctrl B, I', 'Bold, italic'], ['Ctrl K', 'A link on the chosen words'], ['Ctrl E', 'Code (blog)'],
  ['Ctrl Alt 0, 2, 3', 'Text, heading, small heading'], ['Alt ↑, Alt ↓', 'Move the block'], ['Ctrl Z, Ctrl Shift Z', 'Undo, redo'], ['Ctrl F', 'Find and replace'], ['# - 1. > ---', 'Typed at the start of a block, they make that block'], ['**words** *words*', 'Bold and italic as you type'], ['Shift, press the handle', 'Choose several blocks'], ['Esc', 'Close what is open']];
const painted = window.CSS && CSS.highlights && window.Highlight ? CSS.highlights : null;   // found words are painted, not selected
const FONTS = { system: '', arial: 'Arial, Helvetica, sans-serif', georgia: "Georgia, 'Times New Roman', serif", verdana: 'Verdana, Geneva, sans-serif', trebuchet: "'Trebuchet MS', Helvetica, sans-serif", tahoma: 'Tahoma, Geneva, sans-serif', times: "'Times New Roman', Times, serif", courier: "'Courier New', Courier, monospace" };

export function writer({ mount, kind = 'blog', value = '', onChange = () => {}, save = null, stored = false, preview = null, tokens = [], full = false, top: above = null, head = null, foot = null, bar: own = {}, theme = null, aside = [], beside = null, view = '', placeholder = '' }) {
  let S, picked = [], anchor = null, fl = null, at = 0, keys = [], drag = null, fresh = null, timer, look = { width: '', dark: false }, last = '', side = 'block', mode = 'write', big = full, linkUp = false;
  const ctx = { kind };   // what the sheet and the blocks may ask of the writer

  // ---- which block is picked ----
  const rows = () => S.rows(), top = (el) => (el?._s?.inside ? el._s.row : el);
  ctx.pick = (el, more = false) => {
    if (more && anchor?.isConnected && !el._s.inside) { const all = rows(), a = all.indexOf(top(anchor)), b = all.indexOf(el); picked = all.slice(Math.min(a, b), Math.max(a, b) + 1); }
    else { if (picked.length === 1 && picked[0] === el) return; picked = el ? [el] : []; anchor = el; }
    root.querySelectorAll('.blk.picked').forEach((x) => x.classList.remove('picked')); picked.forEach((x) => x.classList.add('picked'));
    root.classList.toggle('several', picked.length > 1);
    ctx.panel();
  };
  const chosen = () => picked.filter((x) => x.isConnected);

  // ---- after every change ----
  const md = () => S.md();
  ctx.changed = (el, shape, step, inner) => {
    if (!S) return;
    count(); poke(); record(step, el); if (find.open) refind(true); if (side === 'outline') drawAside(); onChange(md());
    if (el?._b?.comp && !hist.off) askChange(ctx, el, S, el._b.comp);
    if (shape && inner && !inner.isConnected) ctx.pick(null);
    if (save) { state('dirty', 'Saving by itself in a moment.'); wait = true; clearTimeout(timerSave); timerSave = setTimeout(keep, 2000); }
  };
  ctx.touched = (el) => { if (!el?._ed) return; tame(el._ed); el._b.raw = null; el._b.text = textOf(el._ed, kind); el._s.changed(el, false); };

  // ---- saving by itself ----
  let wait = false, saving = null, timerSave, over = false, unsaved = false;
  const stateEl = h('span', { class: 'wr-state', role: 'status', hidden: '' });
  const state = (s, hint = '') => { unsaved = s !== 'saved'; stateEl.hidden = false; stateEl.dataset.s = s; fill(stateEl, h('i'), s === 'saved' ? 'Saved' : s === 'saving' ? 'Saving' : 'Not saved yet'); stateEl.dataset.tip = hint; };
  async function keep() {
    clearTimeout(timerSave); if (over || !save || !wait) return saving; if (saving) { await saving; return keep(); }
    wait = false; state('saving');
    saving = (async () => { try { const r = await save(md()); if (r === false || typeof r === 'string') state('dirty', r || 'Not saved yet.'); else if (!wait) state('saved', 'Saved at ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '.'); } catch (e) { if (e.message !== 'signed out') { state('dirty', e.message); stateEl.classList.add('bad'); setTimeout(() => stateEl.classList.remove('bad'), 4000); } } })();
    await saving; saving = null;
  }

  // ---- undo and redo: the whole text is kept at each step, so moving, adding and removing blocks come back too ----
  const hist = { past: [], next: [], now: null, key: '', at: 0, off: false };
  const whereNow = () => { const el = document.activeElement?.closest?.('.blk'), t = el && S.el.contains(el) ? top(el) : null, i = t ? rows().indexOf(t) : -1; return { i, off: i >= 0 && t._ed && document.activeElement === t._ed ? offsetIn(t._ed) : null }; };
  const take = (el) => { const where = whereNow(); if (where.i < 0 && el) where.i = rows().indexOf(el); return { blocks: rows().map((r) => { const { _n, ...b } = r._b; return structuredClone(b); }), where }; };
  const record = (whole, el) => {
    if (hist.off) return;
    const snap = take(el), key = whole ? '' : 't' + snap.where.i, t = Date.now();
    if (!whole && key === hist.key && t - hist.at < 1200) { hist.now = snap; hist.at = t; return; }   // one run of typing is one step
    if (hist.now) hist.past.push(hist.now); if (hist.past.length > 200) hist.past.shift();
    hist.now = snap; hist.next = []; hist.key = key; hist.at = t; steps();
  };
  const restore = (snap) => {
    hist.off = true; ctx.closeMenu();
    S.el.textContent = ''; for (const b of snap.blocks) S.el.append(S.row(structuredClone(b)));
    S.ensure(); S.tidy(); picked = []; const el = rows()[snap.where.i] || rows().at(-1);
    ctx.changed(el, false, false); hist.off = false; hist.key = '';
    if (el?._ed && snap.where.off != null) { el._ed.focus({ preventScroll: true }); const r = rangeOf(el._ed, snap.where.off, snap.where.off), s = sel(); s.removeAllRanges(); s.addRange(r); } else ctx.pick(el);
    el?.scrollIntoView({ block: 'nearest' });
  };
  const undo = () => { if (!hist.past.length) return; hist.next.push(hist.now); hist.now = hist.past.pop(); restore(hist.now); steps(); };
  const redo = () => { if (!hist.next.length) return; hist.past.push(hist.now); hist.now = hist.next.pop(); restore(hist.now); steps(); };
  const tool = (ic, name, run, k) => { const b = h('button', { class: 'wr-tool', type: 'button', 'aria-label': name, 'data-tip': name + (k ? ` (${k})` : ''), onclick: run }, icon(ic, 17)); return b; };
  const undoB = tool('undo', 'Undo', undo, 'Ctrl Z'), redoB = tool('redo', 'Redo', redo, 'Ctrl Shift Z');
  function steps() { undoB.disabled = !hist.past.length; redoB.disabled = !hist.next.length; }

  // ---- the blocks: opened with / in an empty block, or with the + beside one ----
  ctx.fits = (type) => MENU.inside.includes(type) || type === 'h';
  ctx.closeMenu = () => { fl?.close(false); fl = null; };
  ctx.menu = (el, word = '', plus = false) => {
    const w = word.toLowerCase().trim(), inside = el._s.inside, saved = inside ? [] : components.now().filter((c) => w && (c.name + ' saved').toLowerCase().includes(w)).slice(0, 5);
    keys = [...(inside ? MENU.inside : MENU[kind]).filter((k) => BLOCKS[k].slice(0, 4).join(' ').toLowerCase().includes(w)), ...saved];
    if (!inside) components.load();
    const list = h('div', { class: 'blk-menu', role: 'listbox', 'aria-label': 'Blocks' }, keys.length ? keys.map((k, i) => { const c = typeof k === 'object', [name, ic, text] = c ? [k.name, 'component', 'Saved component'] : BLOCKS[k];
      return h('button', { type: 'button', role: 'option', 'aria-selected': String(i === 0), onmousedown: (e) => e.preventDefault(), onclick: () => choose(k, el) }, h('i', null, icon(ic, 17)), h('span', null, h('b', null, name), h('small', null, text))); }) : h('p', null, 'No block by that name.'));
    ctx.closeMenu(); at = 0; fl = float(plus ? el : el._ed || el, list, { back: false, onClose: () => { fl = null; } }); fl.row = el;
  };
  ctx.menuKeys = (e, el) => {
    if (!fl || fl.row !== el || !['ArrowDown', 'ArrowUp', 'Enter', 'Tab'].includes(e.key) || !keys.length) return false;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Enter' || e.key === 'Tab') choose(keys[at], el); else { at = (at + (e.key === 'ArrowDown' ? 1 : keys.length - 1)) % keys.length; [...fl.panel.children].forEach((b, n) => b.setAttribute('aria-selected', String(n === at))); fl.panel.children[at].scrollIntoView({ block: 'nearest' }); }
    return true;
  };
  function choose(k, el) {
    ctx.closeMenu(); if (el._ed) { el._ed.textContent = ''; el._b.text = ''; el._b.raw = null; }
    if (typeof k === 'object') return putSaved(k, el); ctx.add(k, el);
  }
  // add(key, after): a new block after that one, or in its place when it is empty. A small sheet takes only what fits in it.
  ctx.add = (k, el, before = false) => {
    const [type, level] = k === 'h2' ? ['h', 2] : k === 'h3' ? ['h', 3] : [k], b = make(type, level ? { level } : {}), T = b.type;
    let ref = el || (chosen().length ? chosen().at(-1) : null), s = ref?._s || S;
    if (s.inside && !MENU.inside.includes(k)) { ref = s.row; s = S; }
    if (ref?._ed && isText(b) && !before && !textOf(ref._ed, kind) && ref._b.type === 'p') { s.turn(ref, T, level); s.focus(ref); return ref; }
    const [n] = s.put([b], ref, before); s.focus(n); ctx.pick(n); n.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (T === 'pic' || T === 'gallery') n.querySelector('.blk-hole')?.click();
    else if (!isText(b) && ['button', 'video', 'card', 'social'].includes(T)) ctx.panel(true);
    return n;
  };
  const putSaved = (c, el, before = false) => { const tag = { id: c.id, name: c.name, n: Math.random().toString(36).slice(2) }; const made = S.put(parse(c.body, kind).map((b) => ({ ...b, raw: null, gap: null, comp: tag })), top(el) || top(chosen().at(-1)), before); ctx.pick(made[0]); made[0].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); say(`"${c.name}" is in.`); };
  ctx.putSaved = putSaved;

  // ---- what can be done with the picked blocks ----
  const copies = (list) => list.map((r) => { const { raw, _n, comp, ...b } = structuredClone(r._b); return { ...b, raw: null, gap: null, mark: null }; });
  ctx.remove = () => { const list = chosen(); if (!list.length) return; if (list.length === 1) return list[0]._s.drop(list[0]); const near = list[0].previousElementSibling; list.forEach((x) => x.remove()); S.ensure(); S.changed(near || rows()[0], true); ctx.pick(near || rows()[0]); };
  const duplicate = () => { const list = chosen(); if (!list.length) return; const made = list[0]._s.put(copies(list), list.at(-1)); ctx.pick(made[0]); };
  const shift = (by) => { const list = chosen(); if (!list.length) return; const s = list[0]._s; if (list.length === 1) return void s.move(list[0], by); const edge = by < 0 ? list[0].previousElementSibling : list.at(-1).nextElementSibling; if (!edge) return; if (by < 0) list.at(-1).after(edge); else list[0].before(edge); S.changed(list[0], true); };
  const keepIt = async () => { const list = chosen().map(top); if (!list.length) return; const c = await saveComponent(list.map((r) => r._b), kind); if (!c) return; const tag = { id: c.id, name: c.name, n: Math.random().toString(36).slice(2) }; list.forEach((r) => { r._b.comp = tag; }); ctx.panel(); if (side === 'saved') drawLib(); };
  ctx.blockMenu = (el, anchorEl) => {
    if (!chosen().includes(el)) ctx.pick(el);
    const one = chosen().length === 1, b = el._b, kinds = kind === 'blog' ? ['p', 'h2', 'h3', 'ul', 'ol', 'quote', 'callout'] : ['p', 'h2', 'ul', 'ol', 'quote', 'callout'];
    menu(anchorEl, [...(one && isText(b) ? [{ title: 'Turn into' }, ...kinds.map((k) => ({ label: BLOCKS[k][0], icon: BLOCKS[k][1], on: (b.type === 'h' ? 'h' + Math.min(3, b.level || 2) : b.type) === k ? true : undefined, run: () => { k[0] === 'h' ? el._s.turn(el, 'h', +k[1]) : el._s.turn(el, k); el._s.focus(el, true); ctx.panel(); } })), '-'] : []),
      { label: 'Move up', icon: 'up', run: () => shift(-1) }, { label: 'Move down', icon: 'down', run: () => shift(1) }, { label: 'Duplicate', icon: 'duplicate', run: duplicate }, { label: 'Save as a component', icon: 'component', run: keepIt }, '-', { label: one ? 'Delete' : `Delete ${chosen().length} blocks`, icon: 'trash', danger: true, run: ctx.remove }]);
  };

  // ---- bold, italic, code, links and headings on the chosen words ----
  const here = () => { const s = sel(); if (!s.rangeCount) return null; const n = s.getRangeAt(0).commonAncestorContainer, ed = (n.nodeType === 1 ? n : n.parentElement)?.closest('.blk-text'); return ed && S.el.contains(ed) ? ed.closest('.blk') : null; };
  const within = (tag) => { const s = sel(); if (!s.rangeCount) return null; const n = s.getRangeAt(0).startContainer; return (n.nodeType === 1 ? n : n.parentElement)?.closest(tag); };
  ctx.format = (cmd) => { const el = here(); if (!el) return say('Choose some words first.'); if (cmd === 'bold' && el._b.type === 'h') return; /* a heading is bold already */ document.execCommand('styleWithCSS', false, false); document.execCommand(cmd); ctx.touched(el); place(); };
  ctx.code = () => {
    const el = here(), s = sel(); if (!el || kind !== 'blog') return; const inside = within('code');
    if (inside && el.contains(inside)) inside.replaceWith(document.createTextNode(inside.textContent));
    else if (!s.isCollapsed) { const r = s.getRangeAt(0), c = h('code', null, r.toString()); r.deleteContents(); r.insertNode(c); s.selectAllChildren(c); }
    ctx.touched(el);
  };
  ctx.heading = (level) => { const el = here(); if (!el) return; const r = rangeIn(el._ed)?.cloneRange(), s = el._s; if (!level || (el._b.type === 'h' && (el._b.level || 2) === level)) s.turn(el, 'p'); else s.turn(el, 'h', level); if (r) { const x = sel(); x.removeAllRanges(); x.addRange(r); } place(); ctx.panel(); };
  const tools = h('div', { class: 'wr-bar', role: 'toolbar', 'aria-label': 'Format the chosen words', hidden: '' });
  const mark = (inside, name, run, on = false) => { const b = h('button', { type: 'button', 'aria-label': name, 'data-tip': name, 'aria-pressed': String(!!on), onmousedown: (e) => e.preventDefault(), onclick: run }, inside); return b; };
  const drawTools = () => { const b = here()?._b, lv = b?.type === 'h' ? b.level || 2 : 0; fill(tools, mark(icon('bold', 16), 'Bold (Ctrl B)', () => ctx.format('bold'), within('strong, b')), mark(icon('italic', 16), 'Italic (Ctrl I)', () => ctx.format('italic'), within('em, i')), kind === 'blog' && mark(icon('code', 16), 'Code (Ctrl E)', ctx.code, within('code')), mark(icon('link', 16), 'Link (Ctrl K)', ctx.linking, within('a')), h('i', { class: 'sep' }), mark(icon('heading', 16), 'Heading', () => ctx.heading(2), lv === 2), kind === 'blog' && mark('H3', 'Small heading', () => ctx.heading(3), lv === 3)); };
  ctx.linking = () => {
    const el = here(), s = sel(); if (!el || s.isCollapsed) return say('Choose the words for the link first.');
    const keepR = s.getRangeAt(0).cloneRange(), now = within('a'), box = h('input', { type: 'text', placeholder: kind === 'blog' ? 'https://, or /a-page' : 'https://', 'aria-label': 'Where the link goes', spellcheck: 'false' }); box.value = now?.dataset.href || ''; linkUp = true;
    const back = () => { const x = sel(); el._ed.focus({ preventScroll: true }); x.removeAllRanges(); x.addRange(keepR); }, done = () => { linkUp = false; place(); };
    const apply = () => { const url = box.value.trim(); if (!linkOk(url, kind)) { box.focus(); return say(kind === 'blog' ? 'A link starts with https://, mailto:, / or #.' : 'A link in an email starts with https:// or mailto:.', true); } back(); document.execCommand('createLink', false, url); ctx.touched(el); done(); };
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); apply(); } if (e.key === 'Escape') { e.preventDefault(); back(); done(); } });
    place(true); fill(tools, box, mark(icon('check', 16), 'Add the link', apply), now && mark(icon('trash', 16), 'Take the link off', () => { back(); document.execCommand('unlink'); ctx.touched(el); done(); })); box.focus(); box.select();
  };
  tools.addEventListener('focusout', (e) => { if (linkUp && !tools.contains(e.relatedTarget)) { linkUp = false; hideTools(); } });
  const hideTools = () => { if (tools.hidden) return; tools.hidden = true; if (tools.matches(':popover-open')) tools.hidePopover(); };
  function place(stay = false) {
    if (linkUp && !stay) return;   // the address of a link is being typed
    const el = here(), s = sel();
    if (!el || s.isCollapsed || !s.toString().trim() || (!stay && document.activeElement !== el._ed)) { hideTools(); return; }
    if (!stay) drawTools(); tools.hidden = false; tools.setAttribute('popover', 'manual'); if (!tools.matches(':popover-open')) tools.showPopover();
    const r = s.getRangeAt(0).getBoundingClientRect();
    tools.style.left = Math.max(8, Math.min(innerWidth - tools.offsetWidth - 8, r.left + r.width / 2 - tools.offsetWidth / 2)) + 'px'; tools.style.top = (r.top > 120 ? r.top - tools.offsetHeight - 8 : r.bottom + 8) + 'px';
  }
  const watch = () => { if (!root.isConnected) { document.removeEventListener('selectionchange', watch); return; } place(); };

  // ---- find and replace, across every text block ----
  const find = { open: false, hits: [], at: 0 };
  const fq = h('input', { type: 'search', placeholder: 'Find', 'aria-label': 'Find in the text', spellcheck: 'false' }), fr = input({ placeholder: 'Replace with', 'aria-label': 'Replace with', spellcheck: 'false' }), fn = h('span', { class: 'muted', role: 'status' });
  const textRows = () => [...S.el.querySelectorAll('.blk')].filter((r) => r._ed);
  function refind(stay) { const want = fq.value.toLowerCase(); find.hits = []; if (find.open && want) for (const r of textRows()) { const t = r._ed.textContent.toLowerCase(); for (let i = t.indexOf(want); i >= 0; i = t.indexOf(want, i + want.length)) find.hits.push({ el: r, from: i, to: i + want.length }); } find.at = stay ? Math.min(find.at, Math.max(0, find.hits.length - 1)) : 0; paintFind(!stay); }
  function paintFind(show) {
    const hit = find.hits[find.at]; fn.textContent = !fq.value ? '' : find.hits.length ? `${find.at + 1} of ${num(find.hits.length)}` : 'Not found';
    if (painted) { painted.delete('wr-find'); painted.delete('wr-find-now'); if (find.hits.length) { painted.set('wr-find', new Highlight(...find.hits.map((x) => rangeOf(x.el._ed, x.from, x.to)))); painted.set('wr-find-now', new Highlight(rangeOf(hit.el._ed, hit.from, hit.to))); } }
    if (hit && show) hit.el.scrollIntoView({ block: 'center' });
  }
  const step = (by) => { if (find.hits.length) { find.at = (find.at + by + find.hits.length) % find.hits.length; paintFind(true); } };
  const swapHit = (x) => { const r = rangeOf(x.el._ed, x.from, x.to); r.deleteContents(); if (fr.value) r.insertNode(document.createTextNode(fr.value)); x.el._ed.normalize(); ctx.touched(x.el); };
  const findBar = h('div', { class: 'wr-find', role: 'search', 'aria-label': 'Find and replace', hidden: '' }, h('span', { class: 'search' }, icon('search', 15), fq), fn, tool('up', 'The one before', () => step(-1)), tool('down', 'The next one', () => step(1)), fr,
    button('Replace', 'sm', () => { const x = find.hits[find.at]; if (x) { swapHit(x); refind(true); } }), button('All', 'sm', () => { const n = find.hits.length; if (!n) return; [...find.hits].reverse().forEach(swapHit); refind(); say(`Replaced ${num(n)} ${n === 1 ? 'place' : 'places'}. Undo puts them back.`); }), h('span', { class: 'grow' }), tool('close', 'Close', () => openFind(false)));
  function openFind(on) { find.open = on; findBar.hidden = !on; if (on) { const t = sel().toString(); if (t && !t.includes('\n') && here()) fq.value = t; refind(); fq.focus(); fq.select(); } else refind(); }
  fq.addEventListener('input', () => refind());
  findBar.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); openFind(false); } else if (e.key === 'Enter' && e.target === fq) { e.preventDefault(); step(e.shiftKey ? -1 : 1); } });

  // ---- the left side: blocks to press or drag, and saved components ----
  const lib = h('aside', { class: 'wr-lib', 'aria-label': 'Blocks' }), libBody = h('div', { class: 'wr-lib-body' }); let libTab = 'blocks';
  const block = (k) => { const [name, ic, text] = BLOCKS[k], b = h('button', { type: 'button', class: 'wr-block', draggable: 'true', 'data-tip': text, 'data-side': 'right', 'data-block': k, onclick: () => { ctx.add(k); if (small()) root.classList.remove('lib-up'); } }, icon(ic, 19), h('span', null, name)); b.addEventListener('dragstart', (e) => { fresh = { key: k }; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', ''); }); b.addEventListener('dragend', () => { fresh = null; markDrop(null); }); return b; };
  const libQ = h('input', { type: 'search', placeholder: 'Find a block', 'aria-label': 'Find a block' }); libQ.addEventListener('input', () => drawLib());
  function drawLib() {
    if (libTab === 'saved') return fill(libBody, savedPanel(ctx, { drag: (c) => { fresh = { saved: c }; }, end: () => { fresh = null; markDrop(null); }, put: (c) => { putSaved(c); if (small()) root.classList.remove('lib-up'); } }));
    const w = libQ.value.toLowerCase().trim(), all = MENU[kind].filter((k) => BLOCKS[k].slice(0, 4).join(' ').toLowerCase().includes(w));
    fill(libBody, h('div', { class: 'search' }, icon('search', 15), libQ), ...['Words', 'Media', 'Links', 'Layout', 'More'].map((g) => { const list = all.filter((k) => BLOCKS[k][4] === g); return list.length ? h('section', null, h('h3', null, g), h('div', { class: 'wr-blocks' }, list.map(block))) : null; }), !all.length && h('p', { class: 'muted small' }, 'No block by that name.')); }
  const libSeg = seg([['blocks', 'Blocks'], ['saved', 'Saved']], 'blocks', (v) => { libTab = v; drawLib(); }, 'What to add');
  lib.append(h('header', null, libSeg, h('span', { class: 'grow' }), h('span', { class: 'wr-x' }, tool('close', 'Close', () => root.classList.remove('lib-up')))), libBody);

  // ---- the right side: the picked block, the preview, the outline, and the page's own tabs ----
  const panel = h('aside', { class: 'wr-side', 'aria-label': 'Settings' }), panelBody = h('div', { class: 'wr-side-body' }), tabBar = h('div', { class: 'tabs', role: 'tablist' });
  const TABS = [['block', 'Block', 'sliders'], ...aside.map(([name, ic], i) => ['own' + i, name, ic]), ...(preview ? [['look', 'Preview', 'eye']] : []), ['outline', 'Outline', 'outline']];
  const made = {};
  const show = (id) => { side = id; [...tabBar.children].forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === id))); root.dataset.side = id; drawAside(); if (id === 'look') poke(0); };
  tabBar.append(...TABS.map(([id, name, ic]) => h('button', { type: 'button', role: 'tab', 'data-id': id, 'aria-selected': 'false', 'aria-label': name, 'data-tip': TABS.length > 3 && id === 'outline' ? name : null, onclick: () => show(id) }, id === 'outline' ? icon(ic, 16) : name)));
  function drawAside() {
    if (side === 'look') { if (!panelBody.contains(sideLook)) fill(panelBody, sideLook); return; }
    if (side.startsWith('own')) { made[side] ||= h('div', { class: 'stack-y' }, aside[+side.slice(3)][2]()); return fill(panelBody, made[side]); }
    if (side === 'outline') { const heads = rows().filter((r) => (r._b.type === 'h' && String(r._b.text || '').trim()) || (r._b.type === 'title' && r._b.big)); return fill(panelBody, heads.length ? h('nav', { class: 'wr-out', 'aria-label': 'Outline' }, heads.map((r) => h('button', { type: 'button', 'data-level': r._b.level || 2, onclick: () => { r.scrollIntoView({ block: 'center', behavior: 'smooth' }); S.focus(r, true); } }, r._ed ? r._ed.textContent : r._b.big))) : h('p', { class: 'muted small' }, 'No headings yet. Each one shows here, to jump to.')); }
    ctx.panel();
  }
  ctx.panel = (openIt = false) => {
    if (openIt && small()) root.classList.add('side-up'); if (openIt && side !== 'block') return show('block'); if (side !== 'block') return;
    const list = chosen();
    if (!list.length) return fill(panelBody, h('div', { class: 'wr-none' }, icon('visit', 22), h('b', null, 'Press a block'), h('p', null, 'Its settings show here. Drag blocks in from the left, or press / while you write.')), beside);
    const several = list.length > 1, r = list[0], b = r._b, meta = nameOf(b);
    if (panelBody.contains(document.activeElement) && panelBody.dataset.for === String(r._id) && document.activeElement.matches('input, textarea')) return;   // being typed in
    panelBody.dataset.for = String(r._id ||= Math.random());
    fill(panelBody, h('div', { class: 'wr-what' }, h('span', { class: 'panel-ic' }, icon(several ? 'layers' : meta[1], 17)), h('div', null, h('b', null, several ? `${list.length} blocks` : meta[0]), h('small', null, several ? 'Moved, copied and saved together' : r._s.inside ? h('button', { type: 'button', class: 'link', onclick: () => ctx.pick(r._s.row) }, `Inside: ${nameOf(r._s.row._b)[0].toLowerCase()}`) : meta[2]))),
      b.comp && !several && h('p', { class: 'note-box small' }, icon('component', 15), h('span', null, 'From the saved component ', h('b', null, b.comp.name), '. A change here stays here, unless you say so.')),
      !several && h('div', { class: 'wr-set' }, settings(b, { W: ctx, row: r })),
      h('div', { class: 'wr-do' }, tool('up', 'Move up', () => shift(-1)), tool('down', 'Move down', () => shift(1)), tool('duplicate', 'Duplicate', duplicate), !r._s.inside && tool('component', 'Save as a component', () => keepIt().catch(fail)), h('span', { class: 'grow' }), tool('trash', several ? 'Delete these' : 'Delete', ctx.remove)), beside && !several && isText(b) && beside);
  };

  // ---- the preview: the real thing, from the API ----
  const frameOf = () => h('iframe', { class: 'mail', title: 'Preview', sandbox: '', tabindex: '-1' }), sideFrame = frameOf(), bigFrame = frameOf(), looks = [];
  const lookBar = () => { const el = h('div', { class: 'wr-lookbar' }, seg([['', '', 'computer', 'On a computer'], ['phone', '', 'phone', 'On a phone']], look.width, (v) => { look.width = v; looks.forEach((x) => x.sync()); }, 'Which screen'), seg([['', '', 'sun', 'Light'], ['dark', '', 'moon', 'As apps that darken emails show it']], look.dark ? 'dark' : '', (v) => { look.dark = v === 'dark'; looks.forEach((x) => x.sync()); paint(); }, 'Light or dark'), h('span', { class: 'muted' }, kind === 'email' ? 'As it arrives' : 'As the site shows it')); el.sync = () => { el.children[0].set(look.width); el.children[1].set(look.dark ? 'dark' : ''); }; looks.push(el); return el; };
  const sideLook = h('div', { class: 'wr-look' }, preview && lookBar(), h('div', { class: 'wr-frame' }, sideFrame)), bigLook = h('div', { class: 'wr-look big' }, preview && lookBar(), h('div', { class: 'wr-frame' }, bigFrame));
  // a computer's width is shown whole, made smaller to fit. A phone is 390 wide.
  const fit = () => { for (const f of [sideFrame, bigFrame]) { const box = f.parentNode, w = box.clientWidth, t = box.clientHeight; if (!w || !t) continue; const phone = look.width === 'phone', want = phone ? Math.min(390, w) : Math.max(720, w), by = phone ? 1 : Math.min(1, w / want); f.style.width = want + 'px'; f.style.height = t / by + 'px'; f.style.transform = `translateX(${Math.max(0, (w - want * by) / 2)}px) scale(${by})`; } };
  const sized = new ResizeObserver(fit); sized.observe(sideFrame.parentNode); sized.observe(bigFrame.parentNode);
  // a dark look, as mail apps that darken every email show it: the colours turned over, pictures left alone
  const DARK = '<style>html{filter:invert(1) hue-rotate(180deg);background:#fff}img{filter:invert(1) hue-rotate(180deg)}</style>';
  const paint = () => { const out = !look.dark ? last : kind === 'blog' ? last.replace(/<html/, '<html data-theme="dark"').replace('</head>', DARK + '</head>') : last.includes('</head>') ? last.replace('</head>', DARK + '</head>') : DARK + last; for (const f of [sideFrame, bigFrame]) { if (f.isConnected) f.srcdoc = out; f.closest('.wr-look').classList.toggle('phone', look.width === 'phone'); f.closest('.wr-look').classList.toggle('dark', look.dark); } fit(); };
  looks.forEach((x) => { const old = x.sync; x.sync = () => { old(); paint(); }; });
  function poke(ms = 500) { if (!preview || (mode === 'write' && side !== 'look')) return; clearTimeout(timer); timer = setTimeout(async () => { root.classList.add('looking'); try { last = await preview(md()); paint(); } catch (e) { if (!last && e.message !== 'signed out') { last = `<p style="font:15px sans-serif;padding:24px;color:#5a5d66">${'The preview could not be made just now.'}</p>`; paint(); } } root.classList.remove('looking'); }, ms); }

  // ---- the paper ----
  const paper = h('div', { class: 'wr-paper' }), stage = h('div', { class: 'wr-stage' }, h('div', { class: 'wr-desk' }, paper), bigLook);
  const small = () => root.clientWidth < 1000 || !big;
  const setTheme = (t) => { const x = { accent: '#ff5a1f', background: '#f6f4ee', width: 660, font: 'system', header: true, footer: true, ...t }; if (kind !== 'email') { x.width = 760; x.background = '#ffffff'; } root.style.setProperty('--theme-accent', x.accent); root.style.setProperty('--theme-bg', x.background); root.style.setProperty('--theme-w', x.width + 'px'); root.style.setProperty('--theme-font', FONTS[x.font] || (kind === 'email' ? 'system-ui, -apple-system, "Segoe UI", sans-serif' : 'var(--font)'));
    const c = x.accent.match(/\w\w/g).map((v) => parseInt(v, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); root.style.setProperty('--theme-on', 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 0.18 ? '#ffffff' : '#14161b'); root.classList.toggle('no-header', !x.header); root.classList.toggle('no-footer', !x.footer); };
  const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const markDrop = (el, before) => { S.el.querySelectorAll('.over-a, .over-b').forEach((r) => r.classList.remove('over-a', 'over-b')); if (el) el.classList.add(before ? 'over-a' : 'over-b'); };
  const under = (e) => { const el = rows().reduce((best, r) => { const m = r.getBoundingClientRect(), d = e.clientY < m.top ? m.top - e.clientY : e.clientY > m.bottom ? e.clientY - m.bottom : 0; return !best || d < best[1] ? [r, d] : best; }, null)?.[0]; if (!el) return [null, false]; const m = el.getBoundingClientRect(); return [el, e.clientY < m.top + m.height / 2]; };
  stage.addEventListener('dragstart', (e) => { const g = e.target.closest?.('.blk-grip'); if (!g) return e.preventDefault(); const el = g.closest('.blk'); drag = chosen().length > 1 && chosen().includes(el) ? chosen() : [el]; setTimeout(() => drag?.forEach((x) => x.classList.add('drag'))); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); e.dataTransfer.setDragImage(el, 24, 12); });
  stage.addEventListener('dragend', () => { drag?.forEach((x) => x.classList.remove('drag')); drag = null; markDrop(null); });
  stage.addEventListener('dragover', (e) => { if (!drag && !fresh && !files(e)) return; e.preventDefault(); const [el, before] = under(e); markDrop(el && !(drag || []).includes(el) ? el : null, before); });
  stage.addEventListener('dragleave', (e) => { if (!stage.contains(e.relatedTarget)) markDrop(null); });
  stage.addEventListener('drop', (e) => {
    if (!drag && !fresh && !files(e)) return; e.preventDefault(); e.stopPropagation(); markDrop(null); const [el, before] = under(e);
    if (drag) { if (el && !drag.includes(el)) { if (before) el.before(...drag); else el.after(...drag); drag.forEach((x) => { if (x._b.type === 'ol') x._b.mark = null; x.classList.remove('drag'); }); const moved = drag[0]; drag = null; S.ensure(); S.changed(moved, true); ctx.pick(moved); } return; }
    if (fresh) { const f = fresh; fresh = null; if (f.saved) putSaved(f.saved, el, before); else ctx.add(f.key, el, before); return; }
    const f = pictureIn(e.dataTransfer); if (f) S.addFile(f, el, before); else fail(new Error('Only PNG, JPG, WebP and GIF pictures.'));
  });
  stage.addEventListener('mousedown', (e) => { const el = e.target.closest('.blk'); if (el && !el._ed && !e.target.closest('.blk-side')) { e.shiftKey ? (e.preventDefault(), ctx.pick(top(el), true)) : ctx.pick(el); } });
  stage.addEventListener('click', (e) => { if (e.target === paper || e.target === S.el) S.focus(S.ensure(), true); else if (e.target.classList.contains('wr-desk')) { ctx.pick(null); } });   // a press on the empty paper under the words

  // ---- the frame ----
  const statsEl = h('span', { class: 'wr-stats' }), count = () => { const n = words(md()); statsEl.textContent = kind === 'blog' ? `${num(n)} ${n === 1 ? 'word' : 'words'} · ${minutes(md())} min` : `${num(n)} ${n === 1 ? 'word' : 'words'}`; };
  const setMode = (v) => { mode = v; root.dataset.mode = v; modeSeg?.set(v); if (v === 'read') poke(0); };
  const modeSeg = preview && seg([['write', 'Write', 'edit'], ['read', 'Preview', 'eye']], 'write', setMode, 'Write or preview');
  const insert = (t) => { const el = here() || (chosen()[0]?._ed ? chosen()[0] : S.ensure()); if (!here()) S.focus(el, true); document.execCommand('insertText', false, t); };
  const tokenB = tokens.length ? menuButton('Fill in', () => [{ title: 'Filled in when it is sent' }, ...tokens.map((t) => ({ label: t, icon: 'code2', run: () => insert(t) }))], { icon: 'code2', kind: 'quiet sm' }) : null;
  if (tokenB) tokenB.addEventListener('mousedown', (e) => e.preventDefault());
  const libB = tool('plus', 'Blocks', () => { if (small() && big) { root.classList.remove('side-up'); root.classList.toggle('lib-up'); } else if (!big) { const el = chosen()[0] ? top(chosen()[0]) : S.ensure(), n = el._ed && !textOf(el._ed, kind) ? el : S.after(el, make('p')); S.focus(n); ctx.menu(n, '', true); } else { root.classList.toggle('no-lib'); libB.setAttribute('aria-pressed', String(!root.classList.contains('no-lib'))); } });
  const sideB = tool('sliders', 'Settings of the block', () => { if (small()) { root.classList.remove('lib-up'); root.classList.toggle('side-up'); } else { root.classList.toggle('no-side'); sideB.setAttribute('aria-pressed', String(!root.classList.contains('no-side'))); } });
  const moreB = iconButton('More', 'more', () => menu(moreB, [{ label: 'Find and replace', icon: 'search', keys: 'Ctrl F', run: () => openFind(true) }, { label: 'Copy as Markdown', icon: 'copy', run: () => navigator.clipboard.writeText(md()).then(() => say('Copied.')) }, { label: 'Keys', icon: 'keys', run: keysHelp }], { side: 'end' }), 'quiet sm');
  const keysHelp = () => { const m = modal('Keys while writing', 'small'); m.show(m.head, h('div', { class: 'stack-y tight' }, KEYS.map(([k, t]) => h('div', { class: 'key-row' }, h('span', null, t), kbd(k)))), h('p', { class: 'muted small' }, 'On a Mac, Cmd in place of Ctrl.')); };
  const growB = !full && tool('focus', 'Write on a full page', () => grow());
  const grow = () => {
    big = !big; growB.replaceChildren(icon(big ? 'close' : 'focus', 17)); growB.dataset.tip = big ? 'Back to the page' : 'Write on a full page';
    root.classList.toggle('big', big); document.body.classList.toggle('writing', big);
    if (big) { root.setAttribute('popover', 'manual'); root.showPopover(); } else { if (root.matches(':popover-open')) root.hidePopover(); root.removeAttribute('popover'); setMode('write'); }
    drawLib(); drawAside();
  };
  const root = h('div', { class: 'wr' + (full ? ' big' : ''), 'data-kind': kind, 'data-mode': 'write', 'data-side': 'block' },
    h('div', { class: 'wr-top' }, full && own.left, h('div', { class: 'wr-tools' }, libB, undoB, redoB), tokenB, h('span', { class: 'grow' }), h('span', { class: 'wr-info' }, statsEl, stateEl), modeSeg, h('div', { class: 'wr-tools' }, sideB, moreB, growB), full && own.right && h('div', { class: 'wr-own' }, own.right)),
    findBar, h('div', { class: 'wr-body' }, lib, stage, h('div', { class: 'wr-side-wrap' }, panel)), tools);
  panel.append(h('header', null, tabBar, h('span', { class: 'wr-x' }, tool('close', 'Close', () => root.classList.remove('side-up')))), panelBody);
  root.addEventListener('keydown', (e) => {
    const mod = (e.metaKey || e.ctrlKey) && !e.altKey, k = e.key.toLowerCase(), box = e.target.matches('input, textarea') && !e.target.closest('.wr-paper');
    if (mod && k === 'z' && !box) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; } if (mod && k === 'y' && !box) { e.preventDefault(); redo(); return; }
    if (mod && k === 'f' && !e.shiftKey) { e.preventDefault(); openFind(true); return; }
    if (mod && k === 's') { e.preventDefault(); keep(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && chosen().length && !box && !e.target.isContentEditable && !e.target.closest('input, textarea') && !e.target.classList.contains('blk-grip') && (e.target.closest('.blk, .wr-stage') || e.target === root)) { e.preventDefault(); ctx.remove(); return; }
    if (e.key === 'Escape' && !e.defaultPrevented) { if (root.classList.contains('lib-up') || root.classList.contains('side-up')) { e.preventDefault(); e.stopPropagation(); root.classList.remove('lib-up', 'side-up'); } else if (!full && big) { e.preventDefault(); e.stopPropagation(); grow(); } else if (picked.length > 1) ctx.pick(picked[0]); }
  });
  document.addEventListener('selectionchange', watch);

  ctx.root = root; S = sheet(ctx, { value });
  // an email on the big paper: our name above, the card with the words, and the lines every email ends with
  const mailTop = () => h('div', { class: 'mail-top', 'aria-hidden': 'true' }, h('span', null, h('span', { class: 'mark' }, h('i'), h('i'), h('i')), 'flexmywork'), h('small', null, 'Log it. Remember it.'));
  const mailEnd = () => h('div', { class: 'mail-end', 'aria-hidden': 'true' }, h('span', { class: 'mail-reason' }, 'Why you get this email. '), h('u', null, 'Choose which emails you get, or unsubscribe'), h('span', { class: 'mail-reason' }, h('br'), 'Flexmywork · admin@flexmywork.com'));
  const inner = [head, S.el, foot].flat().filter(Boolean);
  paper.append(...[above].flat().filter(Boolean), ...(kind === 'email' && full ? [mailTop(), h('div', { class: 'mail-card' }, inner), mailEnd()] : inner)); if (placeholder && rows()[0]?._ed) rows()[0]._ed.dataset.ph = placeholder;
  setTheme(theme); drawLib(); show('block'); count(); hist.now = take(); steps();
  // nothing was typed yet, so leaving is fine in every case; the mark only says what is true
  if (save) state(stored ? 'saved' : 'dirty', stored ? 'Nothing has changed since it was opened.' : 'It saves by itself once you write.'); unsaved = false;
  if (view === 'read' && preview) setMode('read');
  if (mount) fill(mount, root);

  return {
    el: root, value: md, poke, setTheme, dirty: () => unsaved, flush: async () => { if (wait) await keep(); else await saving; }, stop: () => { over = true; clearTimeout(timerSave); clearTimeout(timer); sized.disconnect(); ctx.closeMenu(); document.body.classList.remove('writing'); },
    touch: () => ctx.changed(null, false, false), show, preview: () => setMode('read'),
    set: (v) => { S.el.textContent = ''; for (const b of parse(v, kind)) S.el.append(S.row(b)); S.ensure(); S.tidy(); picked = []; ctx.changed(rows()[0], true); drawAside(); },
    problems: (quiet = false) => { const out = []; const see = (s) => s.live().forEach((b) => { const w = wrong(b, kind); if (w) { if (!out.length && !quiet) { const r = s.rows().find((x) => x._b === b); if (r) { ctx.pick(r); r.scrollIntoView({ block: 'center' }); ctx.panel(true); } } out.push(w); } }); see(S); for (const r of rows()) for (const c of r.querySelectorAll('.wr-col.inside')) { const inner = [...c.children].find((x) => x._s)?._s; if (inner) see(inner); } return out; },
    focus: () => S.focus(rows()[0], true),
    // s: 'saved' | 'dirty' | 'saving'. hint: one line said on hover, such as when it was saved.
    setState: state,
  };
}
