// Blog: a list of posts, and a full page to write one on. A draft saves itself as you write. A published post changes only
// when you press the button, and shows on the site by itself a little later: the API says when, and whether it is there yet.
// Some posts were on the site before this console: they can be brought in to be edited here (post-import in services/admin/API.md).
import { h, icon, num, when, ago, day, today, datePick, pill, chip, button, iconButton, link, sure, modal, copy, input, area, field, counter, say, dataTable, tagInput, fill, stats, stat, facts } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions, crumb, full, leaving } from '../shell.js';
import { choosePicture, takesPictures } from '../picture.js';
import { writer } from '../editor.js';

const STATE = { draft: 'Draft', published: 'Published' }, slugify = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), cutTo = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const OLDER = 'The site has its own older copy of this post and shows that one. Until that copy is taken away, changes made here do not show.';
// The site is only built when each post fits: the title 7 to 57 characters, the description 80 to 165 (scripts/check-site.mjs).
// Some signs take more room in the page than one letter, so they are counted as the site counts them.
const FIT = { title: [7, 57], about: [80, 165] }, onSitePage = (t) => t.replace(/[&'"]/g, '12345').replace(/[<>]/g, '1234').length;
// What was typed and not saved to the server yet is kept on this computer, one copy per post.
const key = (slug) => 'fmw-admin-post:' + (slug || 'new');
const kept = {
  read: (slug) => { try { return JSON.parse(localStorage.getItem(key(slug)) || 'null'); } catch { return null; } },
  write: (slug, v) => { try { localStorage.setItem(key(slug), JSON.stringify(v)); } catch { /* storage is full or off: the server copy is what counts */ } },
  drop: (slug) => { try { localStorage.removeItem(key(slug)); } catch { /* nothing to drop */ } },
};

// Is a published post on the live site yet? Asked now, and again every minute while the page is open.
function liveLine(slug, rebuild) {
  const box = h('div', { class: 'live-line', role: 'status' }); let tries = 0;
  const read = async (fresh) => {
    let r; try { r = await api('post-live', { slug, ...(fresh ? { fresh: true } : {}) }); } catch (e) { if (e.message !== 'signed out') fill(box, h('span', null, e.message)); return; }
    const again = button('Look again', 'sm quiet', () => read(true), 'refresh');
    if (!r.known) fill(box, icon('warn', 16), h('span', null, 'The site did not answer just now.'), again);
    else if (r.live && r.from === 'file') fill(box, icon('warn', 16), h('span', null, OLDER), again);
    else if (r.live) fill(box, icon('ok', 17), h('span', null, h('b', null, 'On the site. '), h('a', { href: r.url, target: '_blank', rel: 'noopener' }, 'Open it')), iconButton('Copy the link', 'copy', () => copy(r.url, 'Link'), 'sm quiet'));
    else { fill(box, icon('clock', 16), h('span', null, h('b', null, 'On its way. '), rebuild?.expectedBy ? `We expect it on the site by ${clock(rebuild.expectedBy)}.` : 'It shows on the site by itself, within the hour.'), again); if (tries++ < 60) setTimeout(() => box.isConnected && read(true), 60000); }
    box.dataset.s = r.known && r.live && r.from !== 'file' ? 'live' : r.known && !r.live ? 'way' : 'odd';
  };
  fill(box, h('span', { class: 'muted' }, 'Asking the site')); read(false); return box;
}

function list(d, item) {
  const mine = new Set(d.posts.map((p) => p.slug)), older = (d.sitePosts || []).filter((p) => p.from === 'file'), has = new Set(older.map((p) => p.slug)), onSite = d.sitePosts && new Set(d.sitePosts.filter((p) => p.from !== 'file').map((p) => p.slug)), r = d.rebuild || {};
  const rows = [...d.posts.map((p) => ({ ...p, here: true, older: has.has(p.slug), live: onSite ? onSite.has(p.slug) : null })), ...older.filter((p) => !mine.has(p.slug)).map((p) => ({ ...p, status: 'published', here: false }))].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const openPost = (p) => (p.here ? open('blog', p.slug) : bring(p));
  const bring = async (p) => { if (!await sure({ title: 'Edit this post here?', go: 'Bring it in', text: [`"${p.title}" was on the site before this console. We copy its words and its pictures in, with the same address and date.`, 'Nothing changes for readers now.'] })) return; const x = await api('post-import', { slug: p.slug }); say(['It is here now.', ...x.notes].join(' ')); open('blog', x.post.slug); };
  const remove = async (p) => { if (!await sure({ title: `Delete "${p.title}"?`, text: p.status === 'published' ? 'It leaves the site a little later, and its words are gone for good.' : 'Its words are gone for good.', go: 'Delete', kind: 'stop' })) return; await api('post-remove', { slug: p.slug }); kept.drop(p.slug); say('Post deleted.'); open('blog'); };
  const waiting = rows.filter((p) => p.here && p.status === 'published' && p.live === false && !p.older).length;
  actions(r.ready && button('Update the site now', '', async () => { const x = await api('site-rebuild', {}); say(x.asked ? 'The site is being made again. It takes a few minutes.' : x.rebuild.note); }, 'globe'), button('Write a post', 'pri', () => editor(d, { status: 'draft', date: today(), title: '', body: '' }, { fresh: true }), 'plus'));
  const table = dataTable({ id: 'posts', rows, noun: 'posts', free: true, onRow: openPost, search: (p) => p.title + ' ' + (p.tag || '') + ' ' + p.slug, searchLabel: 'Search a title or a tag', none: ['No posts yet.', 'Write the first one with the button at the top.'], mark: item && ((p) => p.slug === item),
    filters: [{ kind: 'seg', label: 'Which posts', options: [['', 'All'], ['published', 'Published'], ['draft', 'Drafts']], test: (p, v) => p.status === v }, { kind: 'pick', label: 'Tag', options: [['', 'Every tag'], ...[...new Set(rows.map((p) => p.tag).filter(Boolean))].map((t) => [t, t])], test: (p, v) => p.tag === v }],
    columns: [
      { label: 'Post', fixed: true, sort: (p) => p.title, cell: (p) => h('div', { class: 'post' }, p.cover && /^(https:|data:image)/.test(p.cover) ? h('img', { src: p.cover, alt: '', loading: 'lazy' }) : h('i', null, icon('blog', 17)), h('div', { class: 'two-line' }, h('b', { class: 'clip wide', title: p.title }, p.title), h('small', { class: 'clip wide' }, p.description || '/blog/' + p.slug))) },
      { label: 'State', sort: (p) => p.status, cell: (p) => h('div', { class: 'chips nowrap' }, pill(p.status, STATE[p.status] || p.status), p.older ? h('span', { class: 'chip warn', 'data-tip': OLDER }, 'Older copy on the site') : p.here && p.status === 'published' && p.live === false ? h('span', { class: 'chip', 'data-tip': 'It shows on the site by itself a little later.' }, icon('clock', 12), 'On its way') : null) },
      { label: 'Tag', sort: (p) => p.tag || '', cell: (p) => (p.tag ? chip(p.tag, 'tag') : '') }, { label: 'Date', cls: 'nw', sort: (p) => p.date || '', cell: (p) => day(p.date) }, { label: 'Changed', cls: 'nw', sort: (p) => p.updatedAt || '', cell: (p) => (p.updatedAt ? h('span', { title: when(p.updatedAt) }, ago(p.updatedAt)) : '') }],
    menu: (p) => [p.here ? { label: 'Edit', icon: 'edit', run: () => openPost(p) } : { label: 'Bring it in to edit', icon: 'movein', run: () => bring(p) }, p.status === 'published' && { label: 'See it on the site', icon: 'external', run: () => window.open('https://flexmywork.com/blog/' + p.slug, '_blank', 'noopener') }, p.status === 'published' && { label: 'Copy the link', icon: 'copy', run: () => copy('https://flexmywork.com/blog/' + p.slug, 'Link') }, ...(p.here ? ['-', { label: 'Delete', icon: 'trash', danger: true, run: () => remove(p) }] : [])].filter(Boolean) });
  return [stats([stat({ value: num(rows.filter((p) => p.status === 'published').length), label: 'Published', icon: 'globe' }), stat({ value: num(rows.filter((p) => p.status === 'draft').length), label: 'Drafts', icon: 'edit' }), stat({ value: num(waiting), label: 'On their way to the site', icon: 'clock', hint: waiting && r.expectedBy ? `expected by ${clock(r.expectedBy)}` : '' })]),
    r.note && h('p', { class: 'note-box' }, icon('globe', 16), h('span', { class: 'grow' }, r.note), r.nextAt && h('span', { class: 'muted' }, `Next look at ${clock(r.nextAt)}`)), d.sitePosts === null && h('p', { class: 'alert' }, icon('warn', 16), h('span', null, 'The site did not answer just now, so we cannot say which posts are on it.')), table];
}

// ---- writing one ----
function editor(d, post, { stored = false, fresh = false } = {}) {
  const live = post.status === 'published'; let savedSlug = stored ? post.slug : '', slugTyped = !!post.slug, stash, w; const where = stored ? post.slug : '';
  const v = { cover: post.cover || '', coverAlt: post.coverAlt || '', tag: post.tag || '' };
  const title = h('div', { class: 'post-title', contenteditable: 'plaintext-only', role: 'textbox', 'aria-label': 'Title', 'data-ph': 'Title', spellcheck: 'true' }); title.textContent = post.title || '';
  const titleOf = () => title.textContent.replace(/\s+/g, ' ').trim();
  const slug = input({ value: post.slug || slugify(post.title || ''), maxlength: 80, placeholder: 'made-from-the-title', ...(live ? { readonly: '' } : {}) }), about = area({ rows: 4, maxlength: 400, placeholder: 'One or two sentences. Search results show them under the title.' }, post.description || ''), date = datePick({ value: post.date || today(), label: 'Date of the post' });
  const mine = (status) => ({ slug: slugify(slug.value), title: titleOf(), description: about.value.trim(), tag: v.tag.trim(), date: date.value, cover: v.cover, coverAlt: v.coverAlt.trim(), body: w.value(), status });
  // what stops a save: [sentence, the box to go to], or null
  const wrong = (status = 'draft') => { const m = mine('draft'), n = m.description.length, out = status === 'published', least = out ? FIT.about[0] : 60;
    if (m.title.length < 3) return ['Give the post a title.', title]; if (m.title.length > 90) return ['The title is too long: 90 characters at most.', title]; if (out && m.title.length < FIT.title[0]) return ['The title is too short for the site. Say a little more.', title]; if (out && onSitePage(m.title) > FIT.title[1]) return [`The title is too long for the site. Take out about ${onSitePage(m.title) - FIT.title[1]} characters.`, title];
    if (m.slug.length < 3) return ['Give the post an address.', slug];
    if (!savedSlug && d.posts.some((p) => p.slug === m.slug)) return ['Another post already has that address.', slug]; if (n < least || n > 165) return [`The description needs ${least} to 165 characters. It has ${n}.`, about]; if (out && onSitePage(m.description) > FIT.about[1]) return ['The description is a little too long for the site. Take out a few characters.', about]; if (m.cover && m.coverAlt.length < 5) return ['Write what the cover shows.', alt]; return null; };
  const send = async (status) => { const m = mine(status), r = await api('post', { ...m, ...(savedSlug && savedSlug !== m.slug ? { from: savedSlug } : {}) }), row = { ...m, ...r.post, updatedAt: new Date().toISOString() }; if (r.rebuild) d.rebuild = r.rebuild; d.posts = [row, ...d.posts.filter((p) => p.slug !== savedSlug && p.slug !== row.slug)]; if (savedSlug !== row.slug && w.el.isConnected) history.replaceState(null, '', '#blog/' + row.slug); savedSlug = row.slug; kept.drop(where); kept.drop(row.slug); clearTimeout(stash); return row; };
  const put = async (status, word) => { const no = wrong(status); if (no) { if (no[1] !== title) w.show('own0'); no[1]?.focus(); throw new Error(no[0]); } const p = w.problems(); if (p.length) throw new Error(p[0]); if (status === 'published' && w.value().trim().length < 20) { w.focus(); throw new Error(w.value().trim() ? 'Write a little more before publishing it.' : 'Write the post before publishing it.'); } await w.flush(); const row = await send(status); w.stop(); leaving(null); if (word) say(word); editor(d, row, { stored: true }); return row; };
  const touch = () => { w.touch(); };

  // the cover, on the paper: press, drop or paste
  const cover = h('div', { class: 'post-cover' }), alt = input({ value: v.coverAlt, maxlength: 160, placeholder: 'A desk in the morning, with a notebook' }), altField = field('What the cover shows', alt, 'Needed with a cover. It is read aloud to people who cannot see it.');
  const pick = async (file) => { const p = await choosePicture('The cover', { file, alt: v.coverAlt, url: v.cover }); if (!p) return; v.cover = p.url; v.coverAlt = alt.value = p.alt; drawCover(); touch(); };
  const drawCover = () => { fill(cover, v.cover ? [h('img', { src: v.cover, alt: v.coverAlt }), h('div', { class: 'cover-do' }, button('Change', 'sm', () => pick(), 'picture'), button('Take off', 'sm', () => { v.cover = v.coverAlt = alt.value = ''; drawCover(); touch(); }, 'close'))] : h('button', { type: 'button', class: 'cover-add', onclick: () => pick() }, icon('picture', 17), 'Add a cover')); altField.hidden = !v.cover; };
  takesPictures(cover, pick); alt.addEventListener('input', () => { v.coverAlt = alt.value; touch(); });

  // the side: about the post, and how it looks in a search and when shared
  const line = h('span'), tag = tagInput(v.tag ? [v.tag] : [], { suggest: [...new Set(d.posts.map((p) => p.tag).filter(Boolean))], max: 1, placeholder: 'Notes', onChange: (l) => { v.tag = l.at(-1) || ''; touch(); } });
  const showSlug = () => { line.textContent = 'flexmywork.com/blog/' + (slugify(slug.value) || '...'); };
  slug.addEventListener('input', () => { slugTyped = true; showSlug(); touch(); }); slug.addEventListener('blur', () => { slug.value = slugify(slug.value); showSlug(); }); about.addEventListener('input', touch); date.addEventListener('input', touch);
  title.addEventListener('input', () => { if (!titleOf()) title.textContent = ''; if (!slugTyped && !live) { slug.value = slugify(titleOf()); showSlug(); } touch(); w.poke(); }); title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); w.focus(); } });
  const old = !fresh && kept.read(where), differs = old && ['title', 'description', 'body', 'tag', 'cover'].some((k) => (old[k] || '') !== (post[k] || ''));
  const offer = (o, text) => { const b = h('div', { class: 'note-box offer' }, icon('history', 17), h('div', { class: 'stack-y tight' }, h('span', null, h('b', null, text), ` Typed on this computer ${ago(new Date(o.at).toISOString())}.`), h('div', { class: 'bar' }, button('Use them', 'sm pri', () => { w.stop(); leaving(null); editor(d, { ...post, ...o, slug: post.slug || o.slug, status: post.status }, { stored, fresh }); w = null; }), button('Throw them away', 'sm quiet', () => { kept.drop(where); b.remove(); })))); return b; };
  const aboutTab = () => [live && stored && liveLine(post.slug, d.rebuild), differs && offer(old, 'There are words here that were never saved.'), fresh && !post.title && kept.read('')?.title && offer(kept.read(''), `You started "${cutTo(kept.read('').title, 40)}" and did not save it.`),
    field('Description', about, counter(about, { min: 80, max: 165 }, 'Between 80 and 165 characters to publish. About 150 is best.')), field('Address', slug, { icon: 'link', hint: [line, h('span', null, live ? 'Fixed, so links to it keep working.' : 'Fixed once published.')] }), field('Tag', tag), field('Date', date), altField, !live && savedSlug && button('Delete this draft', 'quiet stop', async () => { if (!await sure({ title: 'Delete this draft?', text: 'Its words are gone for good.', go: 'Delete', kind: 'stop' })) return; w.stop(); leaving(null); await api('post-remove', { slug: savedSlug }); kept.drop(savedSlug); open('blog'); }, 'trash')];
  const checks = h('ul', { class: 'seo-checks' }), search = h('div', { class: 'seo-search' }), share = h('div', { class: 'seo-share' });
  const seo = () => { const m = mine('draft'), t = m.title.length, n = m.description.length, s = m.slug.length;
    const all = [[t >= 20 && t <= 57, t < 3 ? 'The title is missing.' : t > 57 ? `The title has ${t} characters. 57 is the most the site takes.` : t < 20 ? 'The title is short. Say what the post is about.' : 'The title fits.'], [n >= 110 && n <= 165, n < 80 ? `The description needs at least 80 characters. It has ${n}.` : n > 165 ? 'The description is too long. 165 characters is the most.' : n < 110 ? `The description is short (${n}). About 150 fills the space.` : 'The description fits.'],
      [s >= 3 && s <= 60, s < 3 ? 'The address is missing.' : s > 60 ? 'The address is long. A few plain words read better.' : 'The address is short and plain.'], [!!m.cover, m.cover ? 'It is shared with its cover.' : 'No cover. It is shared with the site\'s own picture.'], [w.value().includes('## ') || w.value().length < 1500, w.value().includes('## ') ? 'It has headings.' : w.value().length < 1500 ? 'Short enough to go without headings.' : 'A long post reads better with headings.']];
    fill(checks, all.map(([ok, text]) => h('li', { class: ok ? 'ok' : 'todo' }, icon(ok ? 'check' : 'warn', 14), text)));
    fill(search, h('small', null, 'flexmywork.com › blog › ' + (m.slug || '...')), h('b', null, cutTo(m.title || 'Title of the post', 60)), h('p', null, h('span', null, day(m.date) + ' · '), cutTo(m.description || 'The description shows here.', 160)));
    fill(share, m.cover ? h('img', { src: m.cover, alt: '' }) : h('i', null, icon('picture', 22)), h('div', null, h('small', null, 'flexmywork.com'), h('b', null, cutTo(m.title || 'Title of the post', 70)), h('p', null, cutTo(m.description || '', 110)))); };
  const seoTab = () => { seo(); return [h('h3', null, 'Checks'), checks, h('h3', null, 'In a search'), search, h('h3', null, 'When shared'), share, h('p', { class: 'muted small' }, 'A sketch. Each search engine and app draws its own.')]; };
  const publish = async () => { const no = wrong('published'); if (no) return put('published'); const m = modal('Publish this post', 'small'), r = d.rebuild || {}; const go = await m.show(m.head, facts([['Title', h('b', null, titleOf())], ['Address', 'flexmywork.com/blog/' + slugify(slug.value)], ['Date', day(date.value)]]), h('p', { class: 'note-box' }, icon('clock', 16), h('span', null, r.expectedBy ? `It shows on the site by itself. We expect it by ${clock(r.expectedBy)}.` : 'It shows on the site by itself, within the hour.')), date.value > today() && h('p', { class: 'alert' }, icon('warn', 16), h('span', null, 'Its date is ahead of today. The site does not wait for it.')), h('footer', null, h('span', { class: 'grow' }), button('Not yet', 'quiet', () => m.close(null)), button('Publish', 'pri', () => m.close('go'), 'globe'))); if (go === 'go') await put('published', 'Published. It is on its way to the site.'); };
  w = writer({ kind: 'blog', full: true, stored, value: post.body || '', head: [cover, title], placeholder: 'Write, or press / for blocks', preview: async (md) => (await api('post-preview', { title: titleOf(), body: md, cover: v.cover, coverAlt: v.coverAlt })).html,
    onChange: () => { if (!w) return; seo(); clearTimeout(stash); stash = setTimeout(() => w && kept.write(where, { ...mine(post.status || 'draft'), at: Date.now() }), 400); if (live) w.setState('dirty', 'A published post changes when you press Save changes. Until then your words are kept on this computer.'); },
    save: live ? null : async () => { const no = wrong()?.[0] || w.problems(true)[0]; if (no) return 'Kept on this computer. To save it: ' + no; await send('draft'); },
    aside: [['Post', 'blog', aboutTab], ['Search', 'search', seoTab]],
    bar: { left: [iconButton('Back to the posts', 'back', () => open('blog')), pill(live ? 'published' : 'draft', live ? 'Published' : 'Draft')], right: live ? [button('Take it off the site', 'quiet', async () => { if (await sure({ title: 'Take it off the site?', text: 'It becomes a draft, and leaves the site a little later.', go: 'Take it off', kind: 'stop' })) await put('draft', 'It is a draft again. It leaves the site a little later.'); }), button('Save changes', 'pri', () => put('published', 'Saved. The site shows it a little later.'), 'check')] : [button('Publish', 'pri', publish, 'globe')] } });
  drawCover(); showSlug(); full(true); crumb(post.title || 'New post'); leaving(() => { const ok = !w || !w.dirty() || (!titleOf() && !w.value().trim()); if (ok) w?.stop(); return ok; });
  paint([w.el]); w.show('own0'); if (fresh && !post.title) title.focus();
}

export default { lede: 'Write, publish and change the posts on flexmywork.com/blog.', commands: [['Write a post', 'Write a post', 'edit']], load: async ({ item } = {}) => {
  const d = await api('posts'); if (item && d.posts.some((p) => p.slug === item)) { const { post } = await api('post-read', { slug: item }); setTimeout(() => editor(d, post, { stored: true })); return []; }
  return list(d, item);
} };
