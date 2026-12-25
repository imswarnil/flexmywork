// Pictures: the one library of pictures for blog posts and emails. Also the picture chooser and the
// Markdown buttons that the blog editor and the newsletter composer share.
import { h, size, card, empty, button, input, field, say, fail, copy, icon } from '../ui.js';
import { api } from '../api.js';
import { open } from '../shell.js';

const KINDS = 'image/png,image/jpeg,image/webp,image/gif';

export async function upload(f) {
  if (!f) throw new Error('No picture chosen.');
  if (f.size > 3 * 1024 * 1024) throw new Error('The picture must be under 3 MB.');
  const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
  return (await api('upload', { name: f.name, type: f.type, data })).url;
}

// Opens the library in a dialog. Resolves to { url, alt }, or null when closed. The words for the picture are always asked for.
export function choosePicture(title = 'Choose a picture') {
  return new Promise((done) => {
    let chosen = '';
    const grid = h('div', { class: 'pics choose' }, h('p', { class: 'muted' }, 'Loading the pictures'));
    const alt = input({ placeholder: 'For example: the work log open on a phone', maxlength: 160, autofocus: '' });
    const close = (v) => { dlg.close(); dlg.remove(); done(v); };
    const choose = (url) => { chosen = url; [...grid.children].forEach((b) => b.setAttribute?.('aria-pressed', String(b.dataset.url === url))); };
    const fill = (files) => { grid.textContent = ''; grid.append(...(files.length ? files.map((x) => h('button', { type: 'button', class: 'pic', 'data-url': x.url, 'aria-pressed': 'false', title: x.name, onclick: () => choose(x.url) }, h('img', { src: x.url, alt: '', loading: 'lazy' }), h('span', null, x.name))) : [h('p', { class: 'muted' }, 'No pictures yet. Upload the first one.')])); };
    const file = h('input', { type: 'file', accept: KINDS, hidden: '' });
    file.addEventListener('change', async () => { try { const url = await upload(file.files[0]); fill((await api('media')).files); choose(url); } catch (e) { fail(e); } file.value = ''; });
    const dlg = h('dialog', { class: 'dlg', 'aria-label': title },
      h('header', null, h('h2', null, title), button('Close', 'quiet sm', () => close(null), 'close')),
      h('p', { class: 'muted' }, 'From the picture library. Pick one, or upload a new one: PNG, JPG, WebP or GIF, under 3 MB.'),
      grid,
      field('What the picture shows', alt, 'Needed. It is read aloud to people who cannot see the picture, and search engines read it too.'),
      h('footer', null, button('Upload a new one', '', () => file.click(), 'plus'), file, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => close(null)),
        button('Use this picture', 'pri', () => { if (!chosen) throw new Error('Choose a picture first.'); if (!alt.value.trim()) { alt.focus(); throw new Error('Write what the picture shows.'); } close({ url: chosen, alt: alt.value.trim() }); })));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    document.body.append(dlg); dlg.showModal();
    api('media').then((d) => fill(d.files), (e) => { grid.textContent = e.message; });
  });
}

// The row of buttons above a Markdown box. changed() runs after each one, to refresh the preview.
export function markdownTools(t, changed) {
  const wrap = (before, after = '') => () => { const a = t.selectionStart, b = t.selectionEnd; t.setRangeText(before + (t.value.slice(a, b) || 'text') + after, a, b, 'select'); t.focus(); changed(); };
  const picture = async () => { const p = await choosePicture('Put a picture in the text'); if (!p) return; t.setRangeText(`\n![${p.alt.replace(/[\[\]]/g, '')}](${p.url})\n`, t.selectionStart, t.selectionEnd, 'end'); t.focus(); changed(); };
  return h('div', { class: 'tools' }, [['Bold', wrap('**', '**')], ['Italic', wrap('*', '*')], ['Heading', wrap('\n## ')], ['List', wrap('\n- ')], ['Link', wrap('[', '](https://)')]].map(([label, run]) => h('button', { class: 'btn sm', type: 'button', onclick: run }, label)),
    h('button', { class: 'btn sm', type: 'button', onclick: () => picture().catch(fail) }, icon('pictures', 14), h('span', null, 'Picture')));
}

export default { id: 'pictures', title: 'Pictures', icon: 'pictures', lede: 'The pictures used in blog posts and emails. They are served from flexmywork.com/media/.', load: async () => {
  const d = await api('media');
  const file = h('input', { type: 'file', accept: KINDS, 'aria-label': 'Choose a picture' });
  return [card('Add a picture', h('p', { class: 'muted' }, 'Name the file with plain words before you upload, like resume-builder-screen.png: the name becomes its address, which helps it get found in image search. PNG, JPG, WebP or GIF, under 3 MB. You can also upload while writing a post or a newsletter, with the Picture button there.'),
      h('div', { class: 'bar mt' }, file, button('Upload', 'pri', async () => { const url = await upload(file.files[0]); await copy(url, 'Uploaded. Link'); open('pictures'); }, 'plus'))),
    d.files.length ? h('div', { class: 'pics' }, d.files.map((x) => h('figure', null, h('img', { src: x.url, alt: '', loading: 'lazy' }), h('figcaption', { title: x.name }, x.name, h('small', null, size(x.bytes))),
      h('div', null, button('Copy link', 'sm', () => copy(x.url, 'Link'), 'copy'), button('Copy for a post', 'quiet sm', () => copy(`![describe the picture](${x.url})`, 'Picture line'))))))
      : empty('No pictures yet.', 'Upload the first one above.')];
} };
