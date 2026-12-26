// Pictures while writing: the one upload, and the one dialog that every place uses to choose a picture (a block, a cover).
// The dialog takes a picture three ways: a press (from the library, or a file), a paste, and a drop.
import { h, icon, fill, button, input, field, fail, modal, select, wait, empty, fileDrop, progress, size } from './ui.js';
import { api, apiSend } from './api.js';

export const KINDS = 'image/png,image/jpeg,image/webp,image/gif', MAX = 4 * 1024 * 1024;
const NAMES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4' };
const isPicture = (f) => !!NAMES[f?.type] && f.type.startsWith('image/');
/** The picture file in a paste or a drop, or null. */
export const pictureIn = (data) => [...(data?.files || [])].find(isPicture) || null;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');

/** Uploads one picture (or a short film, with { film: true }) and gives back its address. progress(share) is told how far it is, from 0 to 1. */
export async function upload(f, progress, { folder, tags, film = false } = {}) {
  if (!f) throw new Error('No picture chosen.');
  if (!(film ? NAMES[f.type] : isPicture(f))) throw new Error(film ? 'Only PNG, JPG, WebP and GIF pictures, and MP4 films.' : 'Only PNG, JPG, WebP and GIF pictures.');
  if (f.size > MAX) throw new Error(`"${f.name}" is ${size(f.size)}. 4 MB is the most.${f.type === 'video/mp4' ? ' Put a longer film on YouTube.' : ''}`);
  const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
  // a pasted picture has no name of its own
  const body = { name: f.name && !/^image\.\w+$/.test(f.name) ? f.name : 'pasted-picture.' + NAMES[f.type], type: f.type, data, ...(folder ? { folder } : {}), ...(tags?.length ? { tags } : {}) };
  return (await (progress ? apiSend('upload', body, progress) : api('upload', body))).url;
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

/** Opens the library in a dialog. Resolves to { url, alt }, or null when closed. The words for the picture are always asked for.
 *  file: a picture just pasted or dropped somewhere else; it is uploaded and chosen as the dialog opens. url, alt: the one there now. */
export function choosePicture(title = 'Choose a picture', { file: first, alt: words = '', url: now = '' } = {}) {
  let chosen = '', files = [], folder = '';
  const m = modal(title, 'picker wide'), grid = h('div', { class: 'pics choose' }, wait('Reading the library')), up = h('div', { class: 'pick-up' });
  const alt = input({ placeholder: 'The work log open on a phone', maxlength: 160, value: words }), q = h('input', { type: 'search', placeholder: 'Find a picture', 'aria-label': 'Find a picture' }), folders = h('span');
  const see = h('div', { class: 'pick-see' }), words2 = field('What it shows', alt, 'Needed. It is read aloud to people who cannot see it.');
  const drawSee = () => { const f = files.find((x) => x.url === chosen); fill(see, chosen ? h('img', { src: chosen, alt: '' }) : h('div', { class: 'pick-none' }, icon('picture', 26), 'Nothing chosen yet'), f && h('small', null, `${f.name} · ${size(f.bytes)}`)); };
  const choose = (url) => { chosen = url; const known = files.find((x) => x.url === url); if (known?.alt && !alt.value.trim()) alt.value = known.alt; grid.querySelectorAll('.pic').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.url === url))); drawSee(); };
  const draw = () => {
    const w = q.value.toLowerCase().trim(), list = files.filter((x) => x.kind !== 'film' && (!folder || x.folder === folder) && [x.name, x.alt, ...(x.tags || [])].join(' ').toLowerCase().includes(w));
    fill(grid, list.length ? list.map((x) => h('button', { type: 'button', class: 'pic', 'data-url': x.url, 'aria-pressed': String(x.url === chosen), 'aria-label': x.alt || x.name, ondblclick: () => use.click(), onclick: () => { choose(x.url); alt.focus(); } }, h('img', { src: x.url, alt: '', loading: 'lazy' }), h('span', null, x.name))) : empty(files.length ? 'No picture like that.' : 'No pictures yet.', files.length ? '' : 'Drop or choose the first one.', null, 'picture'));
  };
  const take = (d) => { files = d.files; const all = d.folders || []; fill(folders, all.length ? select([['', 'All folders', 'folder'], ...all.map((x) => [x, x, 'folder'])], folder, { label: 'Folder', onPick: (v) => { folder = v; draw(); } }) : null); draw(); };
  const add = async (f) => { if (!f) return; const p = progress(0, `Uploading ${f.name || 'the picture'}`); fill(up, p); try { const url = await upload(f, (n) => p.set(n)); take(await api('media')); choose(url); alt.focus(); } catch (e) { fail(e); } fill(up); };
  q.addEventListener('input', draw); takesPictures(m.dlg, add);
  const use = button('Use this picture', 'pri', () => {
    if (!chosen) throw new Error('Choose a picture first.'); if (!alt.value.trim()) { words2.error('Write what the picture shows.'); alt.focus(); return; }
    const known = files.find((x) => x.url === chosen); if (known && !known.alt) api('media-alt', { url: chosen, alt: alt.value.trim() }).catch(() => {});   // the library learns the words, for next time
    m.close({ url: chosen, alt: alt.value.trim() });
  }, 'check');
  alt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); use.click(); } });
  api('media').then((d) => { take(d); if (now) choose(now); if (first) add(first); }, (e) => { fill(grid, h('p', { class: 'muted' }, e.message)); });
  drawSee();
  return m.show(m.head, h('div', { class: 'pick-two' },
    h('div', { class: 'stack-y tight' }, h('div', { class: 'bar' }, h('span', { class: 'search grow' }, icon('search', 15), q), folders), h('div', { class: 'dropbox' }, grid, h('div', { class: 'drophint', 'aria-hidden': 'true' }, icon('upload', 22), 'Drop it to upload'))),
    h('aside', { class: 'stack-y' }, see, words2, fileDrop({ accept: KINDS, title: 'Add a new one', text: 'Drop it, paste it, or choose a file. 4 MB at most.', onFiles: (l) => add(l[0]) }), up)),
    h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), use));
}
