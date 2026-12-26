// Pictures while writing: the one upload, and the one dialog that every place uses to put a picture
// somewhere (the cover of a post, the body of a post, the body of a newsletter). The dialog takes a
// picture three ways: a click (from the library, or a file), a paste, and a drop.
import { h, button, input, field, fail, modal } from './ui.js';
import { api, apiSend } from './api.js';

export const KINDS = 'image/png,image/jpeg,image/webp,image/gif';
const NAMES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
/** The picture file in a paste or a drop, or null. */
export const pictureIn = (data) => [...(data?.files || [])].find((f) => NAMES[f.type]) || null;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');

/** Uploads one picture and gives back its address. progress(share) is told how far it is, from 0 to 1. */
export async function upload(f, progress) {
  if (!f) throw new Error('No picture chosen.');
  if (!NAMES[f.type]) throw new Error('Only PNG, JPG, WebP and GIF pictures.');
  if (f.size > 3 * 1024 * 1024) throw new Error('The picture must be under 3 MB.');
  const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
  // a pasted picture has no name of its own
  return (await (progress ? (b) => apiSend('upload', b, progress) : (b) => api('upload', b))({ name: f.name && !/^image\.\w+$/.test(f.name) ? f.name : 'pasted-picture.' + NAMES[f.type], type: f.type, data })).url;
}

/** Makes `el` take a dropped or pasted picture file: got(file) runs with it. Marks el with .dropping while one hovers. */
export function takesPictures(el, got) {
  let depth = 0;
  const off = () => { depth = 0; el.classList.remove('dropping'); };
  el.addEventListener('dragenter', (e) => { if (hasFiles(e)) { e.preventDefault(); depth++; el.classList.add('dropping'); } });
  el.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  el.addEventListener('dragleave', () => { if (--depth <= 0) off(); });
  el.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); off(); const f = pictureIn(e.dataTransfer); if (f) got(f); else fail(new Error('Only PNG, JPG, WebP and GIF pictures.')); });
  el.addEventListener('paste', (e) => { const f = pictureIn(e.clipboardData); if (f) { e.preventDefault(); e.stopPropagation(); got(f); } });
  return el;
}

// Opens the library in a dialog. Resolves to { url, alt }, or null when closed. The words for the picture are always asked for.
// `file`: a picture that was just pasted or dropped somewhere else; it is uploaded and chosen as the dialog opens.
// `url` and `alt`: the picture that is there now, shown as chosen.
export function choosePicture(title = 'Choose a picture', { file: first, alt: words = '', url: now = '' } = {}) {
  let chosen = '';
  const m = modal(title, 'picker');
  const grid = h('div', { class: 'pics choose' }, h('p', { class: 'muted' }, 'Loading the pictures')), busy = h('span', { class: 'muted', role: 'status' });
  const alt = input({ placeholder: 'For example: the work log open on a phone', maxlength: 160, value: words });
  let library = [];
  const choose = (url) => { chosen = url; const known = library.find((x) => x.url === url); if (known?.alt && !alt.value.trim()) alt.value = known.alt; [...grid.children].forEach((b) => { const on = b.dataset.url === url; b.setAttribute?.('aria-pressed', String(on)); if (on) b.scrollIntoView?.({ block: 'nearest' }); }); };
  const fill = (files) => { library = files; grid.textContent = ''; grid.append(...(files.length ? files.map((x) => h('button', { type: 'button', class: 'pic', 'data-url': x.url, 'aria-pressed': 'false', title: x.name, onclick: () => { choose(x.url); alt.focus(); } }, h('img', { src: x.url, alt: '', loading: 'lazy' }), h('span', null, x.name))) : [h('p', { class: 'muted' }, 'No pictures yet. Drop, paste or upload the first one.')])); };
  const add = async (f) => {
    busy.textContent = 'Uploading the picture';
    try { const url = await upload(f); fill((await api('media')).files); choose(url); alt.focus(); } catch (e) { fail(e); }
    busy.textContent = '';
  };
  const file = h('input', { type: 'file', accept: KINDS, hidden: '' });
  file.addEventListener('change', async () => { await add(file.files[0]); file.value = ''; });
  takesPictures(m.dlg, add);
  const use = button('Use this picture', 'pri', () => { if (!chosen) throw new Error('Choose a picture first.'); if (!alt.value.trim()) { alt.focus(); throw new Error('Write what the picture shows.'); } const known = library.find((x) => x.url === chosen); if (known && !known.alt) api('media-alt', { url: chosen, alt: alt.value.trim() }).catch(() => {});   // the library learns the words, for next time
    m.close({ url: chosen, alt: alt.value.trim() }); });
  alt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); use.click(); } });
  api('media').then((d) => { if (!chosen) { fill(d.files); if (now) choose(now); } if (first) add(first); }, (e) => { grid.textContent = e.message; });
  return m.show(m.head,
    h('p', { class: 'muted' }, 'Pick one from the library. To add a new one, drop it here, paste it, or choose a file: PNG, JPG, WebP or GIF, under 3 MB.'),
    h('div', { class: 'dropbox' }, grid, h('div', { class: 'drophint', 'aria-hidden': 'true' }, 'Drop the picture to upload it')),
    field('What the picture shows', alt, 'Needed. It is read aloud to people who cannot see the picture, and search engines read it too.'),
    h('footer', null, button('Choose a file', '', () => file.click(), 'plus'), file, busy, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), use));
}
