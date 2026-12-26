// Pictures: the one library of pictures for blog posts and emails. The dialog that picks one while
// writing is in ../picture.js; this page is the library itself: find a picture, see where it is used,
// keep the words that say what it shows, copy its link, and delete one nothing uses.
import { h, num, size, when, card, empty, button, copy, fail, say, seg, input, drawer, facts, sure, icon, pill } from '../ui.js';
import { api } from '../api.js';
import { open, actions } from '../shell.js';
import { KINDS, upload, takesPictures, pictureIn } from '../picture.js';

const WHERE = { post: 'Post', newsletter: 'Newsletter', changelog: 'Changelog entry', email: 'Email' };
const uses = (x) => (x.usedIn == null ? 'Use not known' : !x.usedIn.length ? 'Not used' : x.usedIn.length === 1 ? 'Used in 1 place' : `Used in ${x.usedIn.length} places`);

export default { id: 'pictures', title: 'Pictures', icon: 'pictures', key: 'p', commands: [['Upload a picture', 'Upload', 'up']], lede: 'The pictures used in blog posts and emails. They are served from flexmywork.com/media/.', load: async ({ item } = {}) => {
  const d = await api('media');
  let files = d.files, which = '', sort = 'new';

  // ---- adding: many at once, each with its own bar ----
  const file = h('input', { type: 'file', accept: KINDS, multiple: '', hidden: '', 'aria-label': 'Choose pictures' });
  const queue = h('div', { class: 'ups', role: 'status' });
  const send = async (list) => {
    const jobs = [...list].filter(Boolean);
    if (!jobs.length) return;
    let ok = 0, lastUrl = '';
    for (const f of jobs) {
      const bar = h('i'), note = h('small', null, 'Waiting'), row = h('div', { class: 'up' }, h('span', { class: 'clip', title: f.name }, f.name || 'Pasted picture'), h('div', { class: 'meter' }, bar), note);
      queue.append(row);
      try { note.textContent = 'Going up'; lastUrl = await upload(f, (p) => { bar.style.width = Math.round(p * 100) + '%'; }); bar.style.width = '100%'; note.textContent = 'Done'; row.classList.add('done'); ok++; }
      catch (e) { if (e.message === 'signed out') return; note.textContent = e.message; row.classList.add('bad'); }
    }
    if (ok === 1 && jobs.length === 1) await copy(lastUrl, 'Uploaded. Link').catch(() => {}); else if (ok) say(`${num(ok)} of ${num(jobs.length)} pictures uploaded.`);
    if (ok) { files = (await api('media')).files; draw(); }
    setTimeout(() => { [...queue.querySelectorAll('.done')].forEach((x) => x.remove()); }, 2500);
  };
  file.addEventListener('change', async () => { await send(file.files).catch(fail); file.value = ''; });
  const add = h('div', { class: 'card dropzone', tabindex: '0', role: 'button', 'aria-label': 'Add pictures. Press to choose files, or drop or paste them here.' },
    icon('up', 22), h('b', null, 'Drop pictures here, paste one, or press to choose'),
    h('span', { class: 'muted' }, 'PNG, JPG, WebP or GIF, under 3 MB each. Name the file with plain words first, like resume-builder-screen.png: the name becomes its address, which helps it get found.'), file, queue);
  add.addEventListener('click', (e) => { if (!e.target.closest('.ups')) file.click(); });
  add.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  takesPictures(add, (f) => send([f]).catch(fail));
  add.addEventListener('drop', (e) => { const more = [...(e.dataTransfer?.files || [])].filter((f) => f !== pictureIn(e.dataTransfer) && KINDS.includes(f.type)); if (more.length) send(more).catch(fail); });   // the first is taken above; these are the rest
  actions(button('Upload', 'pri', () => file.click(), 'up'));

  // ---- one picture, in a drawer ----
  const show = (x) => {
    const m = drawer('A picture');
    const alt = input({ value: x.alt || '', maxlength: 160, placeholder: 'For example: the work log open on a phone' });
    const used = x.usedIn || [];
    const remove = async () => {
      const inboxes = used.filter((u) => u.sent).length;
      const ok = await sure({ title: 'Delete this picture', go: 'Delete for good', kind: 'stop', ...(used.length ? { type: 'delete' } : {}), text: [
        used.length ? `${x.name} is used in ${used.length} ${used.length === 1 ? 'place' : 'places'}. Each will show a gap where it was.` : `${x.name} is not used anywhere we can see. It is deleted for good.`,
        used.length ? h('ul', { class: 'where' }, used.map((u) => h('li', null, `${WHERE[u.kind] || u.kind}: ${u.title}` + (u.sent ? ' (sent: it is in people\'s inboxes)' : '')))) : null,
        inboxes ? 'A newsletter that was sent cannot be changed. People who open it again will see a gap.' : null,
        'Browsers and the network keep a copy for a while, so it can still show for some people for up to a year.'] });
      if (!ok) return;
      await api('media-remove', { url: x.url, ...(used.length ? { force: true } : {}) });
      m.close(true); say('Picture deleted.'); files = files.filter((y) => y.url !== x.url); draw();
    };
    m.show(m.head, h('div', { class: 'pic-big' }, h('img', { src: x.url, alt: x.alt || '' })),
      facts([['Name', x.name], ['Size', size(x.bytes)], ['Added', when(x.at)], ['Address', h('span', { class: 'clip wide', title: x.url }, x.url.replace('https://', ''))]]),
      h('div', { class: 'bar' }, button('Copy link', 'sm', () => copy(x.url, 'Link'), 'copy'), button('Copy for a post', 'quiet sm', () => copy(`![${alt.value.trim() || 'describe the picture'}](${x.url})`, 'Picture line')), h('a', { class: 'btn quiet sm', href: x.url, target: '_blank', rel: 'noopener' }, h('span', null, 'Open'), icon('out', 13))),
      h('h3', null, 'What it shows'),
      h('label', { class: 'f' }, 'Words for people who cannot see it', alt, h('small', null, 'Kept with the picture, and offered each time it is put in a post or an email. Changing them here does not change places that already use it.')),
      h('div', { class: 'bar' }, button('Save the words', '', async () => { const r = await api('media-alt', { url: x.url, alt: alt.value }); x.alt = r.alt; say(r.alt ? 'Words saved.' : 'Words taken off.'); draw(); }, 'check')),
      h('h3', null, 'Where it is used'),
      x.usedIn == null ? h('p', { class: 'muted' }, 'This could not be read just now.') : used.length ? h('ul', { class: 'where' }, used.map((u) => h('li', null, h('span', null, `${WHERE[u.kind] || u.kind}: ${u.title}`, u.sent && h('small', null, ' sent')), h('button', { class: 'link', type: 'button', onclick: () => { m.close(null); open(u.section, u.id); } }, 'Open'))))
        : h('p', { class: 'muted' }, 'Nowhere: no post, newsletter, changelog entry or email holds its address. A picture used only as a cover of a post on the site that is still a file is not seen here.'),
      h('footer', null, button('Delete', 'stop', remove, 'trash'), h('span', { class: 'grow' }), button('Done', 'pri', () => m.close(true))));
  };

  // ---- the grid ----
  const q = h('input', { type: 'search', placeholder: 'Search a name or the words', 'aria-label': 'Search the pictures' });
  const grid = h('div', { class: 'pics lib' }), count = h('span', { class: 'muted', role: 'status' });
  function draw() {
    const term = q.value.trim().toLowerCase();
    let list = files.filter((x) => (!term || (x.name + ' ' + (x.alt || '')).toLowerCase().includes(term)) && (!which || (which === 'unused' ? x.usedIn && !x.usedIn.length : which === 'used' ? x.usedIn && x.usedIn.length : !x.alt)));
    list = [...list].sort(sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : sort === 'big' ? (a, b) => b.bytes - a.bytes : (a, b) => new Date(b.at) - new Date(a.at));
    count.textContent = list.length === files.length ? `${num(files.length)} pictures, ${size(files.reduce((a, x) => a + (x.bytes || 0), 0))}` : `${num(list.length)} of ${num(files.length)} pictures`;
    grid.textContent = '';
    grid.append(...(list.length ? list.map((x) => h('figure', null,
      h('button', { type: 'button', class: 'pic-open', 'aria-label': `Open ${x.name}`, onclick: () => show(x) }, h('img', { src: x.url, alt: x.alt || '', loading: 'lazy' })),
      h('figcaption', { title: x.name }, x.name, h('small', null, size(x.bytes) + ' · ' + uses(x))),
      h('div', { class: 'pic-flags' }, x.usedIn && !x.usedIn.length ? pill('plain', 'Not used') : null, !x.alt ? pill('draft', 'No words') : null),
      h('div', null, button('Copy link', 'sm', () => copy(x.url, 'Link'), 'copy'), button('Details', 'quiet sm', () => show(x)))))
      : [h('div', { class: 'card empty' }, h('b', null, files.length ? 'No picture matches.' : 'No pictures yet.'), h('span', null, files.length ? 'Try another word, or another filter.' : 'Drop the first one on the box above.'))]));
  }
  q.addEventListener('input', draw);
  draw();
  if (item) { const hit = files.find((x) => x.url === item || x.name === item); if (hit) show(hit); }
  return [add,
    d.more && h('p', { class: 'alert' }, 'There are more than 500 pictures. The first 500 that the storage lists are shown.'),
    files.length ? h('div', { class: 'bar' }, h('span', { class: 'search' }, icon('search'), q),
      seg([['', 'All'], ['used', 'Used'], ['unused', 'Not used'], ['noalt', 'No words']], '', (v) => { which = v; draw(); }, 'Which pictures'),
      seg([['new', 'Newest'], ['name', 'By name'], ['big', 'Biggest']], 'new', (v) => { sort = v; draw(); }, 'Order'), h('span', { class: 'grow' }), count) : null,
    files.length ? grid : empty('No pictures yet.', 'Drop the first one on the box above. While writing a post or a newsletter, the Picture block does the same.')];
} };
