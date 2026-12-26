// Blog: start a post, write it in the block editor, save it as a draft, publish it. A published post shows
// on flexmywork.com/blog after the site rebuilds, which the button on the list page starts. The list also
// shows the posts that are files in the repository: one press moves such a post into the console, with its
// pictures. Until its file is deleted from the repository the file wins on the site, and the list says so.
import { h, icon, when, day, today, datePick, pill, chip, card, button, link, confirm, sure, modal, copy, input, area, field, counter, say, dataTable, later } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions } from '../shell.js';
import { choosePicture, takesPictures } from '../picture.js';
import { writer } from '../editor.js';

const STATE = { draft: 'Draft', published: 'Published' };
const MEDIA = /^https:\/\/flexmywork\.com\/media\//;
const fileOf = (slug) => `apps/web/src/content/blog/${slug}.md`;
const WINS = 'While the file is in the repository, the site shows the file and not what you change here.';
const slugify = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
// What was typed and not saved to the server yet is kept on this computer, one copy per post.
const key = (slug) => 'fmw-admin-post:' + (slug || 'new');
const kept = {
  read: (slug) => { try { return JSON.parse(localStorage.getItem(key(slug)) || 'null'); } catch { return null; } },
  write: (slug, v) => { try { localStorage.setItem(key(slug), JSON.stringify(v)); } catch { /* storage is full or off: the server copy is what counts */ } },
  drop: (slug) => { try { localStorage.removeItem(key(slug)); } catch { /* nothing to drop */ } },
};

// The cover of a post: one control, used in the first step and in the details. A press opens the picture
// dialog; a picture dropped or pasted on it goes to the same dialog, already uploaded.
function coverControl(start, changed) {
  const v = { url: start.cover || '', alt: start.coverAlt || '' };
  const thumb = h('button', { class: 'cover', type: 'button', 'aria-label': 'Choose the cover picture. A picture can also be dropped or pasted here.' });
  const alt = input({ value: v.alt, maxlength: 160, placeholder: 'What the cover picture shows' });
  const words = field('What the cover picture shows', alt, 'Needed when there is a cover. It is read aloud to people who cannot see the picture.');
  const set = (url, text) => { v.url = url; v.alt = text; alt.value = text; show(); changed(); };
  const pick = async (file) => { const p = await choosePicture('Choose the cover picture', { file, alt: v.alt, url: v.url }); if (p) set(p.url, p.alt); };
  const off = button('Take it off', 'quiet sm', () => set('', ''));
  const show = () => { thumb.textContent = ''; thumb.append(v.url ? h('img', { src: v.url, alt: '' }) : h('span', null, icon('pictures', 18), 'Click, drop or paste')); off.hidden = !v.url; words.hidden = !v.url; };
  thumb.addEventListener('click', () => pick());
  alt.addEventListener('input', () => { v.alt = alt.value; changed(); });
  show();
  const el = h('div', { class: 'f' }, 'Cover picture', h('div', { class: 'coverrow' }, thumb, h('div', { class: 'stack-y tight' }, h('div', { class: 'bar' }, button('Choose a picture', 'sm', () => pick(), 'pictures'), off), words)));
  takesPictures(el, pick);
  return { el, get: () => v, focus: () => alt.focus() };
}
// How the post reads to a search engine and when it is shared: the checks, and a sketch of both.
// get() gives { title, description, slug, cover, coverAlt, date }. draw() is called when any of them changes.
const cut = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
function seoPanel(get) {
  const list = h('ul', { class: 'seo-checks' }), search = h('div', { class: 'seo-search' }), share = h('div', { class: 'seo-share' });
  const draw = () => {
    const m = get(), t = m.title.length, n = m.description.length, s = m.slug.length;
    const checks = [
      [t >= 20 && t <= 60, t < 3 ? 'The title is missing.' : t > 60 ? `The title has ${t} characters. Search results cut it at about 60.` : t < 20 ? `The title is short (${t} characters). Say what the post is about.` : `The title fits: ${t} characters.`],
      [n >= 110 && n <= 165, n < 60 ? `The description needs at least 60 characters. It has ${n}.` : n > 165 ? `The description has ${n} characters. 165 is the most.` : n < 110 ? `The description is allowed, but short (${n}). Around 150 fills the space search results give it.` : `The description fits: ${n} characters.`],
      [s >= 3 && s <= 60 && m.slug.split('-').length <= 8, s < 3 ? 'The address is missing.' : s > 60 || m.slug.split('-').length > 8 ? 'The address is long. A few plain words read better and survive being shared.' : 'The address is short and plain.'],
      [!!m.cover, m.cover ? 'It has a cover, so it is shared with a picture.' : 'No cover. When shared it shows the site\'s own picture.'],
      [!m.cover || m.coverAlt.length >= 5, !m.cover ? 'No cover, so no words for it are needed.' : m.coverAlt.length >= 5 ? 'The cover has words for people who cannot see it.' : 'The cover needs a few words saying what it shows.'],
    ];
    list.textContent = ''; list.append(...checks.map(([ok, text]) => h('li', { class: ok ? 'ok' : 'todo' }, icon(ok ? 'check' : 'warn', 14), text)));
    search.textContent = ''; search.append(h('small', null, 'flexmywork.com › blog › ' + (m.slug || '...')), h('b', null, cut(m.title || 'Title of the post', 60)), h('p', null, h('span', null, day(m.date) + ' · '), cut(m.description || 'The description shows here, under the title.', 160)));
    share.textContent = ''; share.append(m.cover ? h('img', { src: m.cover, alt: '' }) : h('i', null, icon('pictures', 22), 'The site\'s own picture'), h('div', null, h('small', null, 'flexmywork.com'), h('b', null, cut(m.title || 'Title of the post', 70)), h('p', null, cut(m.description || '', 110))));
    return checks.filter((c) => !c[0]).length;
  };
  const el = h('div', { class: 'seo' }, h('div', null, h('h3', null, 'Checks'), list), h('div', null, h('h3', null, 'In search results'), search, h('h3', null, 'When shared'), share,
    h('p', { class: 'muted' }, 'A sketch from these words. Each search engine and app draws its own, and may choose other words from the post.')));
  return { el, draw };
}
// Is a published post on the live site yet? Read from the site's own list of posts.
function liveLine(slug) {
  const box = h('div', { class: 'card note live-line' });
  const read = (fresh) => { box.textContent = ''; box.append(later(() => api('post-live', { slug, ...(fresh ? { fresh: true } : {}) }), (r) => {
    const url = r.url, again = button('Check again', 'quiet sm', () => read(true), 'refresh');
    if (!r.known) return h('div', { class: 'bar' }, icon('warn', 16), h('span', { class: 'grow' }, 'The live site did not answer just now, so we cannot say whether it shows this post.'), again);
    if (r.live && r.from === 'file') return h('div', { class: 'bar' }, icon('warn', 16), h('span', { class: 'grow' }, 'The site shows this address from a file in the repository, not from here. ', WINS), link('Open it', url, 'quiet sm'));
    return r.live ? h('div', { class: 'bar' }, icon('check', 16), h('span', { class: 'grow' }, 'On the site: ', h('a', { href: url, target: '_blank', rel: 'noopener' }, url.replace('https://', ''))), button('Copy the link', 'quiet sm', () => copy(url, 'Link'), 'copy'), link('Open it', url, 'sm'))
      : h('div', { class: 'bar' }, icon('clock', 16), h('span', { class: 'grow' }, `Published here, not on the site yet. It appears at ${url.replace('https://', '')} after the site rebuilds, which takes a few minutes.`), again);
  }, 'Asking the live site')); };
  read(false);
  return box;
}
const tagList = (d) => h('datalist', { id: 'tags' }, [...new Set([...d.posts, ...(d.sitePosts || [])].map((p) => p.tag).filter(Boolean))].map((t) => h('option', { value: t })));

function list(d, item) {
  const r = d.rebuild || {}, mine = new Set(d.posts.map((p) => p.slug));
  const files = (d.sitePosts || []).filter((p) => p.from === 'file'), inFiles = new Set(files.map((p) => p.slug));
  // one table: the console's posts, then the file posts the console has no copy of
  const onSite = d.sitePosts && new Set(d.sitePosts.filter((p) => p.from !== 'file').map((p) => p.slug));
  const rows = [...d.posts.map((p) => ({ ...p, from: 'console', shadowed: inFiles.has(p.slug), live: onSite ? onSite.has(p.slug) : null })), ...files.filter((p) => !mine.has(p.slug)).map((p) => ({ ...p, status: 'published' }))]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  actions(button('Write a post', 'pri', () => setup(d), 'plus'));
  const publish = button('Publish changes to the site', '', async () => { await api('site-rebuild', {}); say('The site is rebuilding. Changes show in a few minutes.'); open('blog'); }, 'globe');
  publish.disabled = r.ready === false;
  // posts that are in the console and still have their file: the file wins until it is deleted
  const doubled = d.posts.filter((p) => inFiles.has(p.slug)), waiting = files.filter((p) => !mine.has(p.slug));
  const openPost = async (slug, note) => editor(d, (await api('post-read', { slug })).post, { stored: true, note });
  const moved = (r) => [r.post.status === 'published' ? 'It is published from the console now, with the same address.' : 'It is kept as a draft, because something in it needs a look first.',
    r.copied ? `${r.copied} ${r.copied === 1 ? 'picture was' : 'pictures were'} copied into the picture library.` : '', ...r.notes, `Now delete ${r.file} from the repository. ${WINS}`].filter(Boolean).join(' ');
  const moveIn = async (p) => {
    const ok = await sure({ title: 'Move this post into the console', go: 'Move it in', text: [
      `"${p.title}" is a file in the repository: ${fileOf(p.slug)}. Moving it keeps its words, title, description, tag, date, cover and address, and copies its pictures into the picture library.`,
      'It is published from the console at once, so nothing changes for readers. Afterwards, delete the file from the repository: as long as the file is there it wins when the site is built.'] });
    if (!ok) return;
    const r = await api('post-import', { slug: p.slug });
    d.posts = [{ ...r.post, updatedAt: new Date().toISOString() }, ...d.posts];
    editor(d, r.post, { stored: true, note: 'Moved into the console. ' + moved(r) });
  };
  const moveAll = async (b) => {
    const ok = await sure({ title: `Move ${waiting.length} ${waiting.length === 1 ? 'post' : 'posts'} into the console`, go: 'Move all', text: [
      'Every post that is a file in the repository is moved in, one after another, with its pictures. Each keeps its address and is published from the console, so nothing changes for readers.',
      'At the end you get the list of files to delete from the repository.'] });
    if (!ok) return;
    const done = [], failed = [], text = b.lastChild;
    for (const [i, p] of waiting.entries()) {
      text.textContent = `Moving ${i + 1} of ${waiting.length}`;
      try { done.push({ ...(await api('post-import', { slug: p.slug })), title: p.title }); } catch (e) { if (e.message === 'signed out') return; failed.push(`${p.title}: ${e.message}`); }
    }
    const m = modal('Moved into the console', 'small'), names = done.map((r) => r.file).join('\n');
    await m.show(m.head, h('p', null, `${done.length} of ${waiting.length} moved.`),
      done.length ? h('div', { class: 'stack-y tight' }, h('b', null, 'Delete these files from the repository'), h('p', { class: 'muted' }, WINS), h('pre', { class: 'files' }, names),
        done.filter((r) => r.notes.length).map((r) => h('p', { class: 'muted' }, `${r.title}: ${r.notes.join(' ')}`))) : null,
      failed.length ? h('div', { class: 'alert' }, failed.map((f) => h('p', null, f))) : null,
      h('footer', null, done.length ? button('Copy the list of files', '', () => copy(names, 'List of files'), 'copy') : null, h('span', { class: 'grow' }), button('Done', 'pri', () => m.close(true))));
    open('blog');
  };
  return [
    h('div', { class: 'card note' }, h('div', null, h('b', null, 'Published posts appear on flexmywork.com/blog after the site rebuilds, which takes a few minutes.'),
      h('p', { class: 'muted' }, r.ready === false ? 'Publishing from here is not set up yet, so the button is off.' : r.lastAt ? 'Last rebuilt ' + when(r.lastAt) + '.' : 'Not rebuilt from here yet.')), publish),
    waiting.length ? h('div', { class: 'card note' }, h('div', null, h('b', null, waiting.length === 1 ? 'One post is a Markdown file in the repository.' : `${waiting.length} posts are Markdown files in the repository.`),
      h('p', { class: 'muted' }, 'Move them into the console to write and change them here. Words, pictures, date and address are kept.')), button(waiting.length === 1 ? 'Move it into the console' : 'Move all into the console', 'pri', moveAll, 'movein')) : null,
    doubled.length ? h('div', { class: 'card filewins', role: 'status' }, h('div', null, h('b', null, doubled.length === 1 ? 'One post is here and still has its file. The file wins on the site.' : `${doubled.length} posts are here and still have their files. The files win on the site.`),
      h('p', { class: 'muted' }, 'Delete these from the repository and publish the site. Then the site shows what is written here.')),
      h('ul', { class: 'files' }, doubled.map((p) => h('li', null, h('code', null, fileOf(p.slug)), button('Copy', 'quiet sm', () => copy(fileOf(p.slug), 'File name'), 'copy'))))) : null,
    d.sitePosts === null && h('p', { class: 'alert' }, 'The live site could not be read just now, so posts that are files in the repository are not listed. The posts written here are all below.'),
    dataTable({ rows, noun: 'posts', search: (p) => p.title + ' ' + (p.tag || '') + ' ' + p.slug, searchLabel: 'Search a title, tag or address', none: ['No posts yet.', 'Write the first one with the button at the top.'], mark: item && ((p) => p.slug === item),
      filters: [{ kind: 'seg', label: 'Which posts', options: [['', 'All'], ['published', 'Published'], ['draft', 'Drafts'], ['file', 'In the repository']], test: (p, v) => (v === 'file' ? p.from === 'file' : p.from !== 'file' && p.status === v) }],
      columns: [
        { label: 'Post', sort: (p) => p.title, cell: (p) => h('div', { class: 'post' }, MEDIA.test(p.cover || '') || /^data:image\//.test(p.cover || '') ? h('img', { src: p.cover, alt: '', loading: 'lazy' }) : h('i'), h('div', null, h('span', { class: 'clip wide', title: p.title }, p.title), h('small', { class: 'clip wide' }, (p.tag ? p.tag + ' · ' : '') + '/blog/' + p.slug))) },
        { label: 'State', sort: (p) => p.from + p.status, cell: (p) => h('div', { class: 'chips nowrap' }, pill(p.status, STATE[p.status] || p.status), p.from === 'file' && chip('In the repository'),
          p.from !== 'file' && p.status === 'published' && !p.shadowed && p.live === true && h('span', { class: 'chip good', title: 'The live site shows this post.' }, 'On the site'),
          p.from !== 'file' && p.status === 'published' && !p.shadowed && p.live === false && h('span', { class: 'chip warn', title: 'Published here. The site shows it after it rebuilds: use the button above.' }, 'Waiting for the rebuild'), p.shadowed && h('span', { class: 'chip warn', title: `${fileOf(p.slug)} is still in the repository. ${WINS}` }, 'The file still wins')) },
        { label: 'Date', cls: 'nw', sort: (p) => p.date || '', cell: (p) => [day(p.date), String(p.date) > today() && h('span', { class: 'chip', title: 'The date is ahead of today. The site does not wait for it: a published post shows at once, with this date on it.' }, 'Dated ahead'), h('small', null, p.from === 'file' ? 'Changes with the code' : 'Changed ' + when(p.updatedAt))] },
        { label: '', cls: 'acts', cell: (p) => p.from === 'file'
          ? [button('Move into the console', '', () => moveIn(p), 'movein'), link('View', 'https://flexmywork.com/blog/' + p.slug, 'quiet')]
          : [button('Edit', '', () => openPost(p.slug, p.shadowed ? `This post still has its file, ${fileOf(p.slug)}. ${WINS} Delete the file from the repository to show this one.` : ''), 'edit'),
            p.status === 'published' && link('View', 'https://flexmywork.com/blog/' + p.slug, 'quiet'),
            confirm('Delete', 'Delete for good?', async () => { await api('post-remove', { slug: p.slug }); kept.drop(p.slug); open('blog'); }, 'stop')] },
      ] }),
    waiting.length ? h('p', { class: 'muted' }, 'Posts marked "In the repository" are Markdown files that ship with the site\'s code. They are read-only here until they are moved in.') : null];
}

// The first step of a new post: what it is, before the words. Only the title is needed to go on.
function setup(d) {
  const draft = kept.read('');
  const f = { title: input({ maxlength: 120, placeholder: 'For example: Why a work log beats your memory', autofocus: '' }), description: area({ rows: 3, maxlength: 400, placeholder: 'One or two sentences. Search results show this line under the title.' }),
    tag: input({ maxlength: 30, list: 'tags', placeholder: 'For example: Notes' }) };
  const cover = coverControl({}, () => {});
  const go = () => { if (f.title.value.trim().length < 3) { f.title.focus(); throw new Error('Give the post a title first. You can change it later.'); }
    editor(d, { status: 'draft', date: today(), title: f.title.value.trim(), description: f.description.value.trim(), tag: f.tag.value.trim(), cover: cover.get().url, coverAlt: cover.get().alt.trim(), body: '' }, { write: true, fresh: true }); };
  f.title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); f.description.focus(); } });
  actions(button('Back to the posts', '', () => { open('blog'); }, 'back'));
  paint([h('div', { class: 'setup' },
    h('ol', { class: 'steps', 'aria-label': 'Steps' }, h('li', { 'aria-current': 'step' }, h('b', null, '1'), 'About the post'), h('li', null, h('b', null, '2'), 'Write it'), h('li', null, h('b', null, '3'), 'Publish')),
    draft && h('div', { class: 'card note' }, h('div', null, h('b', null, 'You started a post and did not save it.'), h('p', { class: 'muted' }, `"${draft.title || 'No title'}", kept on this computer ${when(draft.at)}.`)),
      h('div', { class: 'bar' }, button('Go on with it', 'pri', () => editor(d, { date: today(), ...draft, status: 'draft' }, { write: true, fresh: true })), confirm('Throw it away', 'Really throw it away?', (b) => { kept.drop(''); b.closest('.card').remove(); }, 'quiet'))),
    h('form', { class: 'card', onsubmit: (e) => e.preventDefault() }, h('h2', null, 'Start a post'),
      h('p', { class: 'muted' }, 'Four things about the post before the words. Only the title is needed now; the rest can wait until you publish.'),
      field('Title', f.title, counter(f.title, { aim: 60 }, 'Aim for 60 characters or fewer, so search results show all of it.')),
      field('What it is about', f.description, counter(f.description, { min: 60, max: 165 }, 'One or two sentences, 60 to 165 characters. Needed before it can be saved to the server.')),
      field('Tag', f.tag, 'One word or two that group it with other posts. Leave empty for Notes.'), tagList(d),
      cover.el,
      h('div', { class: 'bar' }, button('Start writing', 'pri', go, 'edit'), h('span', { class: 'muted' }, 'Nothing is published until you say so.'))))]);
  f.title.focus();
}

function editor(d, post, { stored = false, note = '', write = false, fresh = false } = {}) {
  const live = post.status === 'published', where = stored ? post.slug : fresh ? '' : post.slug || '';
  let savedSlug = stored ? post.slug : '', slugTyped = !!post.slug, auto, stash, saving = false, again = false;
  const f = { title: h('input', { type: 'text', class: 'doc-title', value: post.title || '', maxlength: 120, placeholder: 'Title', 'aria-label': 'Title' }),
    slug: input({ value: post.slug || slugify(post.title || ''), maxlength: 80, placeholder: 'made-from-the-title', ...(live ? { readonly: '' } : {}) }),
    description: area({ rows: 3, maxlength: 400, placeholder: 'One or two sentences. This is the line shown under the title in search results.' }, post.description || ''),
    tag: input({ value: post.tag || '', maxlength: 30, list: 'tags', placeholder: 'For example: Notes' }), date: datePick({ value: post.date || today(), label: 'Date of the post' }) };
  const cover = coverControl(post, () => { touch(); w.poke(); });
  const mine = (status) => ({ slug: slugify(f.slug.value), title: f.title.value.trim(), description: f.description.value.trim(), tag: f.tag.value.trim(), date: f.date.value, cover: cover.get().url, coverAlt: cover.get().alt.trim(), body: w.value(), status });
  // what stops a save, as [sentence, the box to go to], or null
  const wrong = () => {
    const m = mine('draft'), n = m.description.length;
    if (m.title.length < 3) return ['Give the post a title.', f.title];
    if (m.title.length > 90) return ['The title is too long: 90 characters at most.', f.title];
    if (!m.slug || m.slug.length < 3) return ['Give the post an address.', f.slug];
    if (!savedSlug && d.posts.some((p) => p.slug === m.slug)) return ['Another post already has that address. Change it under Post details.', f.slug];
    if (n < 60 || n > 165) return [`The description needs 60 to 165 characters. It has ${n}.`, f.description];
    if (m.cover && m.coverAlt.length < 5) return ['Write what the cover picture shows.', null];
    return null;
  };
  const w = writer({ kind: 'blog', value: post.body || '', onChange: () => touch(),
    preview: async (md) => (await api('post-preview', { title: f.title.value, body: md, cover: cover.get().url, coverAlt: cover.get().alt })).html });
  const at = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const forget = () => { kept.drop(where); if (savedSlug) kept.drop(savedSlug); };
  const send = async (status) => {
    const m = mine(status), r = await api('post', { ...m, ...(savedSlug && savedSlug !== m.slug ? { from: savedSlug } : {}) });
    const row = { ...m, ...r.post, updatedAt: new Date().toISOString() };
    d.posts = [row, ...d.posts.filter((p) => p.slug !== savedSlug && p.slug !== row.slug)]; savedSlug = row.slug;
    return row;
  };
  // A draft saves itself a moment after you stop typing, once it has what the server asks for. A published
  // post never does: what is live changes only when you press Save changes.
  const autosave = async () => {
    if (saving) { again = true; return; }
    const why = wrong() || (w.problems().length ? [w.problems()[0]] : null);
    if (why) return w.setState('dirty', 'Kept on this computer for now. To save it to the server: ' + why[0]);
    saving = true; again = false; w.setState('saving');
    try { await send('draft'); forget(); if (!again) w.setState('saved', 'Saved as a draft at ' + at() + '.'); drawBar(); }
    catch (e) { if (e.message !== 'signed out') w.setState('dirty', 'Kept on this computer. The server said: ' + e.message); }
    saving = false; if (again) touch();
  };
  function touch() {
    w.setState('dirty', live ? 'A published post is saved when you press Save changes. Until then it is kept on this computer.' : 'Saving by itself in a moment.');
    sum();
    clearTimeout(stash); stash = setTimeout(() => kept.write(where, { ...mine(post.status || 'draft'), at: Date.now() }), 400);
    clearTimeout(auto); if (!live) auto = setTimeout(autosave, 2500);
  }
  const save = async (status, word) => {
    clearTimeout(auto);
    const why = wrong() || (w.problems().length ? [w.problems()[0]] : null);
    if (why) { if (why[1] && why[1] !== f.title) meta.open = true; why[1]?.focus(); throw new Error(why[0]); }
    const row = await send(status);
    clearTimeout(stash); forget(); say(word);
    editor(d, row, { stored: true });
  };
  // the folded line of details says what is set, and what is still missing
  const line = h('span', { class: 'muted' }), miss = pill('draft', '');
  const seo = seoPanel(() => mine('draft')), seoPill = pill('draft', '');
  function sum() {
    const todo = seo.draw(); seoPill.textContent = todo === 1 ? 'One thing to look at for search' : `${todo} things to look at for search`; seoPill.hidden = !todo;
    const m = mine('draft'), n = m.description.length, need = n < 60 || n > 165 ? 'Needs a description' : m.cover && m.coverAlt.length < 5 ? 'Needs words for the cover' : '';
    line.textContent = ['flexmywork.com/blog/' + (m.slug || '...'), m.tag || 'Notes', day(m.date), m.cover ? 'with a cover' : 'no cover'].join(' · ');
    miss.textContent = need; miss.hidden = !need;
  }
  const where2 = h('span');
  const showSlug = () => { where2.textContent = 'flexmywork.com/blog/' + (slugify(f.slug.value) || '...'); };
  f.title.addEventListener('input', () => { if (!slugTyped && !live) { f.slug.value = slugify(f.title.value); showSlug(); } touch(); w.poke(); });
  f.title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); w.focus(); } });
  f.slug.addEventListener('input', () => { slugTyped = true; showSlug(); touch(); });
  f.slug.addEventListener('blur', () => { f.slug.value = slugify(f.slug.value); showSlug(); });
  [f.description, f.tag, f.date].forEach((el) => el.addEventListener('input', touch));
  f.date.addEventListener('input', () => { ahead.hidden = !(f.date.value > today()); });
  const ahead = h('small', { class: 'muted' }, 'This date is ahead of today. The site does not wait for it: a published post shows at once.'); ahead.hidden = !((post.date || '') > today());
  const meta = h('details', { class: 'card meta' }, h('summary', null, h('b', null, 'Post details and search'), line, miss, seoPill),
    h('div', { class: 'meta-body' },
      h('div', { class: 'stack-y tight' },
        field('Description', f.description, counter(f.description, { min: 60, max: 165 }, 'Between 60 and 165 characters. Search results show it under the title.')),
        field('Address', f.slug, [where2, h('span', null, live ? 'Fixed once published, so links to it keep working.' : 'Made from the title. Fixed once published.')]),
        h('div', { class: 'line' }, field('Tag', f.tag), h('div', { class: 'f' }, 'Date', f.date, ahead)), tagList(d)),
      cover.el, seo.el));
  const barBox = h('div', { class: 'savebar' });
  function drawBar() {
    const isStored = !!savedSlug, remove = isStored && confirm('Delete', 'Delete for good?', async () => { clearTimeout(auto); clearTimeout(stash); await api('post-remove', { slug: savedSlug }); forget(); open('blog'); }, 'quiet', 'trash');
    barBox.textContent = '';
    barBox.append(pill(live ? 'published' : 'draft', live ? 'Published' : 'Draft'),
      h('span', { class: 'muted grow' }, live ? 'This post is live. Changes show after you save and the site rebuilds.' : isStored ? 'A draft. It saves by itself as you write. Only you can see it.' : 'Not on the server yet. It saves by itself once it has a title and a description.'),
      ...[remove, ...(live ? [button('Unpublish', '', () => save('draft', 'Unpublished. It leaves the site after the next rebuild.')), button('Save changes', 'pri', () => save('published', 'Saved. The site shows it after the next rebuild.'), 'check')]
        : [button('Save draft', '', () => save('draft', 'Draft saved.')), button('Publish', 'pri', () => save('published', 'Published. It shows on the site after the next rebuild.'), 'globe')])].filter(Boolean));
  }
  // words typed earlier and never saved: offered back, never put in silently
  const old = !fresh && !write && kept.read(where), differs = old && ['title', 'description', 'body', 'tag', 'cover'].some((k) => (old[k] || '') !== (post[k] || ''));
  const offer = differs && h('div', { class: 'card note' }, h('div', null, h('b', null, 'There are words here that were never saved.'), h('p', { class: 'muted' }, `Typed on this computer ${when(old.at)}. The post below is the saved one.`)),
    h('div', { class: 'bar' }, button('Use those words', 'pri', () => editor(d, { ...post, ...old, slug: post.slug || old.slug, status: post.status }, { stored, write: true })), confirm('Throw them away', 'Really throw them away?', () => { kept.drop(where); offer.remove(); }, 'quiet')));
  showSlug(); sum(); drawBar();
  w.setState(stored && !write ? 'saved' : 'dirty', stored && !write ? 'Nothing has changed since it was opened.' : 'Not on the server yet.');
  if (write) touch();
  if (!fresh && (post.description || '').length < 60) meta.open = true;
  actions(button('Back to the posts', '', () => { open('blog'); }, 'back'));
  paint([note && h('p', { class: 'alert' }, note), offer, h('div', { class: 'doc' }, f.title, live && stored && liveLine(post.slug), meta, w.el, barBox)]);
  if (fresh) w.focus();
}

export default { id: 'blog', title: 'Blog', icon: 'blog', key: 'b', commands: [['Write a post', 'Write a post']], lede: 'Write, publish and take down blog posts.', load: async ({ item } = {}) => list(await api('posts'), item) };
