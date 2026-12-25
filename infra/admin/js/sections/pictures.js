// Pictures: the one library of pictures for blog posts and emails. The dialog that picks one while
// writing is in ../picture.js; this page is the library itself.
import { h, size, card, empty, button, copy, fail } from '../ui.js';
import { api } from '../api.js';
import { open } from '../shell.js';
import { KINDS, upload, takesPictures } from '../picture.js';

export default { id: 'pictures', title: 'Pictures', icon: 'pictures', lede: 'The pictures used in blog posts and emails. They are served from flexmywork.com/media/.', load: async () => {
  const d = await api('media');
  const file = h('input', { type: 'file', accept: KINDS, 'aria-label': 'Choose a picture' });
  const send = async (f) => { const url = await upload(f); await copy(url, 'Uploaded. Link'); open('pictures'); };
  const add = card('Add a picture', h('p', { class: 'muted' }, 'Name the file with plain words before you upload, like resume-builder-screen.png: the name becomes its address, which helps it get found in image search. PNG, JPG, WebP or GIF, under 3 MB. You can also drop a picture on this card, or paste one. While writing a post or a newsletter, the Picture block does the same.'),
    h('div', { class: 'bar mt' }, file, button('Upload', 'pri', () => send(file.files[0]), 'plus')));
  add.classList.add('droppable'); add.tabIndex = -1;
  takesPictures(add, (f) => send(f).catch(fail));
  return [add,
    d.files.length ? h('div', { class: 'pics' }, d.files.map((x) => h('figure', null, h('img', { src: x.url, alt: '', loading: 'lazy' }), h('figcaption', { title: x.name }, x.name, h('small', null, size(x.bytes))),
      h('div', null, button('Copy link', 'sm', () => copy(x.url, 'Link'), 'copy'), button('Copy for a post', 'quiet sm', () => copy(`![describe the picture](${x.url})`, 'Picture line'))))))
      : empty('No pictures yet.', 'Upload the first one above.')];
} };
