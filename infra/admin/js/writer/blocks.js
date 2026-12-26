// The writer's blocks: what each is called, how it looks on the paper, and what can be changed about it at the side.
// The words they become are in ../markdown.js, and what the email and the site make of them is in services/admin/API.md.
// On the paper a block looks like the email or the post. Words in it can be typed in place; everything else is at the side.
import { h, icon, fill, button, iconButton, seg, input, area, field, select } from '../ui.js';
import { youtube, COLOURS, TONES } from '../markdown.js';
import { choosePicture } from '../picture.js';
import { api } from '../api.js';

// key: [name, icon, one line about it, other words it is found by, where it stands in the library]
export const BLOCKS = {
  p: ['Text', 'text', 'A plain paragraph', 'paragraph words', 'Words'], h2: ['Heading', 'heading', 'A big line that starts a part', 'title h2', 'Words'], h3: ['Small heading', 'heading', 'A smaller line inside a part', 'subtitle h3', 'Words'],
  ul: ['List', 'list', 'Points, in any order', 'bullets', 'Words'], ol: ['Numbered', 'numbered', 'Steps, one after another', 'steps ordered list', 'Words'], quote: ['Quote', 'quote', 'Words someone said', 'blockquote', 'Words'],
  callout: ['Callout', 'callout', 'A note that stands out', 'note tip important box', 'Words'], title: ['Title band', 'header', 'Big words on a colour', 'hero banner heading', 'Words'],
  pic: ['Picture', 'picture', 'With a caption and a link', 'image photo', 'Media'], gallery: ['Gallery', 'gallery', 'Two or three side by side', 'images photos', 'Media'], video: ['Video', 'play', 'From YouTube', 'youtube film movie', 'Media'],
  button: ['Button', 'cta', 'One link to press', 'cta link', 'Links'], card: ['Link card', 'link', 'A link shown as a card', 'embed bookmark url', 'Links'], social: ['Social links', 'share', 'Your places, in a row', 'linkedin youtube x instagram', 'Links'],
  cols: ['Two columns', 'columns2', 'Side by side, one under the other on a phone', 'layout grid', 'Layout'], box: ['Card', 'card', 'Words on a panel of colour', 'panel section', 'Layout'], space: ['Space', 'spacer', 'Room to breathe', 'spacer gap empty', 'Layout'], hr: ['Divider', 'divider', 'A line between two parts', 'rule line', 'Layout'],
  code: ['Code', 'code', 'Shown exactly as typed', 'snippet', 'More'], table: ['Table', 'table', 'Rows and columns', 'grid', 'More'],
};
const ALL = ['p', 'h2', 'h3', 'ul', 'ol', 'quote', 'callout', 'title', 'pic', 'gallery', 'video', 'button', 'card', 'social', 'cols', 'box', 'space', 'hr', 'code', 'table'];
export const MENU = { blog: ALL, email: ALL.filter((k) => !['h3', 'code', 'table'].includes(k)), inside: ['p', 'h2', 'ul', 'ol', 'pic', 'button'] };
export const PLACE = { p: 'Write, or press / for blocks', h: 'Heading', ul: 'List item', ol: 'List item', quote: 'Quote', callout: 'What should stand out' };
export const NAME = { p: 'Paragraph', h: 'Heading', ul: 'List item', ol: 'Numbered list item', quote: 'Quote', callout: 'Callout' };
const START = { code: { lang: '' }, gallery: { pics: [], caption: '' }, button: { label: '', url: '', colour: 'ink', align: 'center' }, card: { title: '', url: '', about: '' }, table: { rows: [['', ''], ['', '']] }, pic: { url: '', alt: '', caption: '', link: '', wide: false, full: false },
  title: { big: '', small: '', colour: 'ink', align: 'left' }, video: { url: '', title: '', cover: null }, cols: { left: '', right: '' }, box: { body: '', colour: 'paper' }, space: { size: 'medium' }, social: { links: [], align: 'center' } };
export const make = (type, more) => ({ type, text: '', gap: null, raw: null, ...structuredClone(START[type] || {}), ...more });
/** What a block is called, from the block itself. */
export const nameOf = (b) => (b.type === 'h' ? (b.level > 2 ? BLOCKS.h3 : BLOCKS.h2) : BLOCKS[b.type] || BLOCKS.p);
/** Which kind of saved component a group of blocks makes. */
export const componentKind = (list) => { const t = [...new Set(list.map((b) => b.type))]; if (t.length > 1) return t.every((x) => ['p', 'ul', 'ol', 'quote', 'callout', 'h'].includes(x)) ? 'text' : 'mix'; return { h: 'title', title: 'title', pic: 'picture', gallery: 'picture', video: 'video', button: 'button', p: 'text', ul: 'text', ol: 'text', quote: 'text', callout: 'text' }[t[0]] || 'mix'; };

// ---- on the paper ----
// typed: words that are changed where they stand
const typed = (b, key, cls, place, touch, { tag = 'span', multi = false } = {}) => {
  const el = h(tag, { class: cls, contenteditable: 'plaintext-only', role: 'textbox', 'aria-label': place, 'data-ph': place, spellcheck: 'true' }); el.textContent = b[key] || '';
  el.addEventListener('input', () => { b[key] = el.textContent.replace(/\u00a0/g, ' ').replace(multi ? /$^/ : /\s*\n\s*/g, ' '); touch(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !multi) { e.preventDefault(); el.blur(); } });
  return el;
};
const host = (url) => String(url || '').replace(/^https:\/\//, '').split(/[/?#]/)[0];
const ours = (url) => /^(https:\/\/([a-z0-9-]+\.)?flexmywork\.com\/|data:image\/|blob:|\/)/.test(url || '');
const hole = (ic, words, run) => h('button', { type: 'button', class: 'blk-hole', onclick: run }, icon(ic, 22), h('span', null, words));

export function drawBlock(b, { W, row, sheet, touch }) {
  const kind = W.kind, look = () => { touch(true); row._draw(); W.panel(); };
  if (b.type === 'title') return h('div', { class: `v-title c-${b.colour} a-${b.align}` }, typed(b, 'big', 'v-big', 'Big words', touch, { tag: 'div' }), typed(b, 'small', 'v-small', 'A smaller line, if you want one', touch, { tag: 'div', multi: true }));
  if (b.type === 'pic') {
    if (!b.url) return hole('picture', 'Choose, drop or paste a picture', () => swapPicture(b, look));
    return h('figure', { class: 'v-pic' }, h('img', { src: b.url, alt: b.alt || '' }), !String(b.alt || '').trim() && h('span', { class: 'v-need' }, icon('warn', 13), 'Say what it shows'), b.link && h('span', { class: 'v-link' }, icon('link', 13), host(b.link)), typed(b, 'caption', 'v-cap', 'A line under it, if you want one', touch, { tag: 'figcaption' }));
  }
  if (b.type === 'gallery') return h('figure', { class: 'v-gal' }, h('div', { 'data-n': Math.max(1, Math.min(3, (b.pics || []).length + 1)) }, (b.pics || []).map((p) => h('img', { src: p.url, alt: p.alt || '' })), (b.pics || []).length < 3 && hole('plus', b.pics?.length ? 'Add one' : 'Choose the first picture', () => addPicture(b, look))), typed(b, 'caption', 'v-cap', 'A line under them, if you want one', touch, { tag: 'figcaption' }));
  if (b.type === 'video') {
    const id = youtube(b.url), cover = b.cover?.url || (ours(b.thumb) ? b.thumb : '');
    if (!id) return hole('play', b.url ? 'That is not a YouTube address' : 'Paste a YouTube address at the side', () => W.panel(true));
    return h('div', { class: 'v-video' }, h('div', { class: 'v-cover' }, cover ? h('img', { src: cover, alt: '' }) : h('span', null, 'The picture from YouTube shows here'), h('i', null, icon('play', 34))), h('div', { class: 'v-vt' }, '\u25b6\ufe0e ', typed(b, 'title', '', 'Title of the video', touch)));
  }
  if (b.type === 'button') return h('div', { class: `v-btn a-${b.align || 'center'}` }, typed(b, 'label', `v-cta c-${b.colour || 'ink'}`, 'Words on the button', touch), !b.url && h('span', { class: 'v-need' }, icon('warn', 13), 'Needs a link'));
  if (b.type === 'card') return h('div', { class: 'v-card' }, typed(b, 'title', 'v-ct', 'Title of the link', touch, { tag: 'b' }), typed(b, 'about', 'v-ca', 'One line about it, if you want one', touch), h('small', null, host(b.url) || 'the address'));
  if (b.type === 'social') return h('div', { class: `v-social a-${b.align}` }, (b.links || []).length ? b.links.map((l) => h('span', null, l.label || 'Link')) : hole('share', 'Add your places at the side', () => W.panel(true)));
  if (b.type === 'space') return h('div', { class: `v-space s-${b.size}`, tabindex: '-1' }, h('span', null, { small: 'Small', medium: 'Medium', large: 'Large' }[b.size] + ' space'));
  if (b.type === 'hr') return h('hr', { class: 'v-hr' });
  if (b.type === 'box') { const s = sheet({ value: b.body, onChange: (md) => { b.body = md; b.raw = null; } }); return h('div', { class: `v-box c-${b.colour}` }, s.el); }
  if (b.type === 'cols') return h('div', { class: 'v-cols' }, ['left', 'right'].map((k) => h('div', null, sheet({ value: b[k], onChange: (md) => { b[k] = md; b.raw = null; } }).el)));
  if (b.type === 'code') {
    const box = h('textarea', { class: 'v-code', rows: '3', spellcheck: 'false', placeholder: 'Code, shown exactly as typed', 'aria-label': 'Code' }); box.value = b.text || '';
    const grow = () => { box.rows = Math.max(2, box.value.split('\n').length); }; grow();
    box.addEventListener('input', () => { b.text = box.value; grow(); touch(); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); box.setRangeText('  ', box.selectionStart, box.selectionEnd, 'end'); box.dispatchEvent(new Event('input', { bubbles: true })); } });
    return box;
  }
  if (b.type === 'table') {
    const n = b.rows[0].length, grid = h('div', { class: 'v-table', role: 'grid', 'aria-label': 'Table. The first row is the heading row.' }); grid.style.setProperty('--cols', n);
    b.rows.forEach((r, y) => r.forEach((v, x) => { const c = h('input', { type: 'text', class: y ? '' : 'th', 'aria-label': y ? `Row ${y}, column ${x + 1}` : `Heading of column ${x + 1}`, placeholder: y ? '' : 'Heading' }); c.value = v; c.addEventListener('input', () => { b.rows[y][x] = c.value; touch(); });
      c.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (y === b.rows.length - 1) { b.rows.push(r.map(() => '')); touch(true); row._draw(); } row.querySelectorAll('.v-table input')[(y + 1) * n + x]?.focus(); }); grid.append(c); }));
    return grid;
  }
  return h('p', { class: 'muted' }, kind);
}
async function swapPicture(b, look) { const p = await choosePicture(b.url ? 'Replace the picture' : 'Put a picture in', { alt: b.alt, url: b.url }); if (!p) return; b.url = p.url; b.alt = p.alt; look(); }
async function addPicture(b, look, at) { const old = at == null ? null : b.pics[at], p = await choosePicture(old ? 'Replace the picture' : 'Add a picture', old ? { alt: old.alt, url: old.url } : {}); if (!p) return; if (old) b.pics[at] = { url: p.url, alt: p.alt }; else (b.pics ||= []).push({ url: p.url, alt: p.alt }); look(); }

// ---- at the side ----
const DOT = { ink: '#14161a', accent: 'var(--theme-accent)', teal: '#1fa59c', sun: '#f2b705', paper: '#fff3e6', plain: '#ffffff' };
const swatches = (now, run) => { const el = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Colour' }, Object.entries(COLOURS).map(([k, name]) => { const s = h('button', { type: 'button', 'aria-pressed': String(k === now), 'aria-label': name, 'data-tip': name, onclick: () => { [...el.children].forEach((x) => x.setAttribute('aria-pressed', String(x === s))); run(k); } }, icon('check', 14)); s.style.setProperty('--dot', DOT[k]); s.dataset.c = k; return s; })); return el; };
const sides = (now, run) => seg([['left', '', 'aleft', 'Left'], ['center', '', 'acenter', 'In the middle'], ['right', '', 'aright', 'Right']], now, run, 'Side');
const SOCIAL = [['LinkedIn', 'linkedin', 'https://www.linkedin.com/company/'], ['YouTube', 'youtube', 'https://www.youtube.com/@'], ['X', 'x', 'https://x.com/'], ['Instagram', 'instagram', 'https://www.instagram.com/'], ['GitHub', 'github', 'https://github.com/'], ['Website', 'globe', 'https://flexmywork.com']];
let films;

/** The settings of one block, as a list of nodes. set(change) puts values on the block and draws it again. */
export function settings(b, { W, row }) {
  const s = row._s, redo = () => { row._draw?.(); W.panel(); }, touch = (step = false) => { b.raw = null; s.changed(row, false, step); };
  const set = (change, whole = true) => { Object.assign(b, change); touch(true); if (whole) redo(); else row._draw?.(); };
  const line = (key, place, o = {}) => { const el = input({ placeholder: place, maxlength: o.max || 300, type: o.type || 'text', spellcheck: o.type === 'url' ? 'false' : 'true' }); el.value = b[key] || ''; el.addEventListener('input', () => { b[key] = o.type === 'url' ? el.value.trim() : el.value; touch(); row._draw?.(); }); return el; };
  const words = (key, place, max = 400) => { const el = area({ rows: 3, placeholder: place, maxlength: max }, b[key] || ''); el.addEventListener('input', () => { b[key] = el.value; touch(); row._draw?.(); }); return el; };
  const link = (key, label, hint, optional) => field(label, line(key, W.kind === 'blog' && b.type === 'button' ? 'https:// or /page' : 'https://', { type: b.type === 'button' && W.kind === 'blog' ? 'text' : 'url' }), { icon: 'link', hint, optional });
  if (row._ed) {
    const inside = s.inside, now = b.type === 'h' ? 'h' + Math.min(3, b.level || 2) : b.type, kinds = (inside ? ['p', 'h2', 'ul', 'ol'] : ['p', 'h2', ...(W.kind === 'blog' ? ['h3'] : []), 'ul', 'ol', 'quote', 'callout']).map((k) => [k, BLOCKS[k][0], BLOCKS[k][1]]);
    return [field('Style', select(kinds, now, { label: 'Style of this block', wide: true, search: false, onPick: (k) => { const r = row; k === 'h2' || k === 'h3' ? s.turn(r, 'h', k === 'h2' ? 2 : 3) : s.turn(r, k); s.focus(r, true); } })),
      b.type === 'callout' && field('Kind', seg(Object.entries(TONES), b.tone, (v) => { b.tone = v; row.dataset.tone = v; row._tone.textContent = TONES[v]; touch(true); }, 'Kind of callout')),
      h('div', { class: 'fmt', role: 'group', 'aria-label': 'Mark the chosen words' }, [['bold', 'Bold', () => W.format('bold')], ['italic', 'Italic', () => W.format('italic')], ['link', 'Link', () => W.linking()], ...(W.kind === 'blog' ? [['code', 'Code', () => W.code()]] : [])].map(([ic, name, run]) => { const x = iconButton(name, ic, run, ''); x.addEventListener('mousedown', (e) => e.preventDefault()); return x; })),
      h('p', { class: 'muted small' }, 'Choose words first, then mark them.')];
  }
  if (b.type === 'title') return [field('Big words', line('big', 'It is open')), field('Under them', words('small', 'The first version is live'), { optional: true }), field('Colour', swatches(b.colour, (v) => set({ colour: v }, false))), field('Side', sides(b.align, (v) => set({ align: v }, false)))];
  if (b.type === 'pic') return [
    h('div', { class: 'side-pic' }, b.url && h('img', { src: b.url, alt: '' }), button(b.url ? 'Replace' : 'Choose a picture', 'sm', () => swapPicture(b, () => { touch(true); redo(); }), 'picture')),
    field('What it shows', line('alt', 'The work log open on a phone', { max: 160 }), { hint: 'Needed. It is read aloud to people who cannot see it.' }), field('Caption', line('caption', 'A line under the picture', { max: 200 }), { optional: true }), link('link', 'Link', 'Where a press on it goes.', true),
    field('Size', seg(W.kind === 'blog' ? [['', 'Normal'], ['wide', 'Wide'], ['full', 'Full']] : [['', 'Normal'], ['wide', 'To the edges']], b.full ? (W.kind === 'blog' ? 'full' : 'wide') : b.wide ? 'wide' : '', (v) => set({ wide: v === 'wide', full: v === 'full' }, false), 'Size of the picture'))];
  if (b.type === 'gallery') return [...(b.pics || []).map((p, i) => { const alt = input({ maxlength: 160, placeholder: 'What it shows. Needed.' }); alt.value = p.alt || ''; alt.addEventListener('input', () => { p.alt = alt.value; touch(); row._draw(); }); return h('div', { class: 'gal-row' }, h('img', { src: p.url, alt: '' }), alt, h('div', null, iconButton('Replace', 'picture', () => addPicture(b, () => { touch(true); redo(); }, i), 'quiet sm'), i > 0 && iconButton('Move left', 'left', () => { b.pics.splice(i - 1, 0, b.pics.splice(i, 1)[0]); set({}); }, 'quiet sm'), iconButton('Take out', 'close', () => { b.pics.splice(i, 1); set({}); }, 'quiet sm'))); }),
    (b.pics || []).length < 3 && button('Add a picture', '', () => addPicture(b, () => { touch(true); redo(); }), 'plus'), field('Caption', line('caption', 'A line under them', { max: 200 }), { optional: true }), h('p', { class: 'muted small' }, 'Two or three pictures. One alone is shown as a picture.')];
  if (b.type === 'video') {
    const list = h('div', { class: 'films' }); films ||= api('media').then((d) => d.videos || [], () => { films = null; return []; });
    films.then((all) => fill(list, all.length ? [h('p', { class: 'f-label' }, 'From the library'), ...all.slice(0, 6).map((v) => h('button', { type: 'button', class: 'film', onclick: () => set({ url: v.url, title: v.title || b.title, thumb: v.thumb }) }, icon('play', 16), h('span', { class: 'cut' }, v.title || v.url)))] : null));
    return [field('YouTube address', line('url', 'https://www.youtube.com/watch?v=...', { type: 'url' }), { icon: 'youtube', hint: b.url && !youtube(b.url) ? 'We only know YouTube addresses.' : 'Paste the address of the video.' }), field('Title', line('title', 'How a work log looks', { max: 160 })),
      field('Cover', h('div', { class: 'side-pic' }, b.cover?.url && h('img', { src: b.cover.url, alt: '' }), h('div', { class: 'bar' }, button(b.cover ? 'Replace' : 'Choose a cover', 'sm', async () => { const p = await choosePicture('The cover of the video', b.cover || {}); if (p) set({ cover: p }); }, 'picture'), b.cover && button('Take off', 'quiet sm', () => set({ cover: null })))), { optional: true, hint: 'Without one, the picture YouTube has is used.' }), list];
  }
  if (b.type === 'button') return [field('Words', line('label', 'Open Flexmywork', { max: 40 })), link('url', 'Link'), field('Colour', swatches(b.colour || 'ink', (v) => set({ colour: v }, false))), field('Side', sides(b.align || 'center', (v) => set({ align: v }, false)))];
  if (b.type === 'card') return [link('url', 'Link', 'It starts with https://.'), field('Title', line('title', 'The title on the card', { max: 120 })), field('About', line('about', 'One line about it', { max: 200 }), { optional: true })];
  if (b.type === 'box') return [field('Colour', swatches(b.colour, (v) => set({ colour: v }, false))), h('p', { class: 'muted small' }, 'Write in the card itself. It takes words, headings, lists, pictures and buttons.')];
  if (b.type === 'cols') return [h('p', { class: 'muted small' }, 'Write in each column. On a phone the right one goes under the left one.'), button('Swap the sides', '', () => set({ left: b.right, right: b.left }), 'repeat')];
  if (b.type === 'space') return [field('How much', seg([['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']], b.size, (v) => set({ size: v }, false), 'How much space'))];
  if (b.type === 'social') return [...(b.links || []).map((l, i) => { const n = input({ placeholder: 'LinkedIn', maxlength: 40, 'aria-label': 'Name' }), u = input({ type: 'url', placeholder: 'https://', maxlength: 300, 'aria-label': 'Address' }); n.value = l.label; u.value = l.url; n.addEventListener('input', () => { l.label = n.value; touch(); row._draw(); }); u.addEventListener('input', () => { l.url = u.value.trim(); touch(); }); return h('div', { class: 'soc-row' }, h('div', null, n, u), iconButton('Take out', 'close', () => { b.links.splice(i, 1); set({}); }, 'quiet sm')); }),
    (b.links || []).length < 8 && field('Add one', h('div', { class: 'chips' }, SOCIAL.map(([name, ic, url]) => h('button', { type: 'button', class: 'chip', onclick: () => { b.links = [...(b.links || []), { label: name, url }]; set({}); } }, icon(ic, 13), name)))), field('Side', sides(b.align, (v) => set({ align: v }, false)))];
  if (b.type === 'code') return [field('Language', line('lang', 'js', { max: 20 }), { optional: true })];
  if (b.type === 'table') { const cols = b.rows[0].length, act = (label, ic, run, off) => { const x = button(label, 'sm', () => { run(); set({}); }, ic); x.disabled = !!off; return x; }; return [h('div', { class: 'bar' }, act('Row', 'plus', () => b.rows.push(b.rows[0].map(() => ''))), act('Column', 'plus', () => b.rows.forEach((r) => r.push('')), cols >= 6), act('Row', 'minus', () => b.rows.pop(), b.rows.length <= 2), act('Column', 'minus', () => b.rows.forEach((r) => r.pop()), cols <= 1)), h('p', { class: 'muted small' }, 'The first row is the heading row. Enter goes down, and adds a row at the end.')]; }
  return [h('p', { class: 'muted small' }, 'A line between two parts. Nothing to set.')];
}

/** What stops a save, for one block, or ''. */
export function wrong(b, kind) {
  const web = /^https:\/\/[^\s)"'<>]+$/, some = (t) => String(t || '').trim();
  if (b.type === 'pic') { if (!some(b.alt)) return 'A picture has no words yet. Write what it shows.'; if (b.link && !web.test(b.link)) return 'The link of a picture starts with https://.'; }
  if (b.type === 'gallery' && (b.pics || []).some((p) => !some(p.alt))) return 'A picture in a gallery has no words yet. Write what it shows.';
  if (b.type === 'button') { if (!some(b.label)) return 'A button has a link but no words.'; if (!(kind === 'blog' && (!b.colour || b.colour === 'ink') && (!b.align || b.align === 'center') ? /^(https:\/\/|\/(?!\/))[^\s)"'<>]*$/ : web).test(b.url || '')) return kind === 'blog' ? 'A button needs a link that starts with https://. A plain one may start with /.' : 'A button needs a link that starts with https://.'; }
  if (b.type === 'card') { if (!web.test(b.url || '')) return 'A link card needs a link that starts with https://.'; if (!some(b.title)) return 'A link card needs a title.'; }
  if (b.type === 'video' && !youtube(b.url)) return 'A video needs a YouTube address.';
  if (b.type === 'title' && !some(b.big)) return 'A title band needs its big words.';
  if (b.type === 'social' && (b.links || []).some((l) => !web.test(l.url || '') || !some(l.label))) return 'Each social link needs a name and an address that starts with https://.';
  return '';
}
