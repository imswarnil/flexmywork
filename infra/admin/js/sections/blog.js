// Blog: write a post, save it as a draft, publish it. A published post shows on flexmywork.com/blog
// after the site rebuilds, which the button on the list page starts.
import { h, when, day, today, pill, chip, card, button, link, confirm, input, area, field, counter, seg, say, dataTable } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions } from '../shell.js';
import { choosePicture, markdownTools } from './pictures.js';

const STATE = { draft: 'Draft', published: 'Published' };
const slugify = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

function list(d) {
  const r = d.rebuild || {};
  actions(button('Write a post', 'pri', () => editor(d, { status: 'draft', date: today() }), 'plus'));
  const publish = button('Publish changes to the site', '', async () => { await api('site-rebuild', {}); say('The site is rebuilding. Changes show in a few minutes.'); open('blog'); }, 'globe');
  publish.disabled = r.ready === false;
  return [
    h('div', { class: 'card note' }, h('div', null, h('b', null, 'Published posts appear on flexmywork.com/blog after the site rebuilds, which takes a few minutes.'),
      h('p', { class: 'muted' }, r.ready === false ? 'Publishing from here is not set up yet, so the button is off.' : r.lastAt ? 'Last rebuilt ' + when(r.lastAt) + '.' : 'Not rebuilt from here yet.')), publish),
    dataTable({ rows: d.posts, noun: 'posts', search: (p) => p.title + ' ' + (p.tag || ''), searchLabel: 'Search a title or tag', none: ['No posts yet.', 'Write the first one with the button at the top.'],
      filters: [{ kind: 'seg', label: 'State', options: [['', 'All'], ['published', 'Published'], ['draft', 'Drafts']], test: (p, v) => p.status === v }],
      columns: [
        { label: 'Post', sort: (p) => p.title, cell: (p) => h('div', { class: 'post' }, p.cover ? h('img', { src: p.cover, alt: '', loading: 'lazy' }) : h('i'), h('div', null, h('span', { class: 'clip wide', title: p.title }, p.title), h('small', { class: 'clip wide' }, '/blog/' + p.slug))) },
        { label: 'State', sort: (p) => p.status, cell: (p) => pill(p.status, STATE[p.status] || p.status) },
        { label: 'Tag', sort: (p) => p.tag || '', cell: (p) => p.tag ? chip(p.tag) : h('span', { class: 'muted' }, 'none') },
        { label: 'Date', cls: 'nw', sort: (p) => p.date || '', cell: (p) => day(p.date) },
        { label: 'Changed', cls: 'nw', sort: (p) => p.updatedAt || '', cell: (p) => when(p.updatedAt) },
        { label: '', cls: 'acts', cell: (p) => [button('Edit', '', async () => editor(d, (await api('post-read', { slug: p.slug })).post), 'edit'),
          p.status === 'published' && link('View', 'https://flexmywork.com/blog/' + p.slug, 'quiet'),
          confirm('Delete', 'Delete for good?', async () => { await api('post-remove', { slug: p.slug }); open('blog'); }, 'stop')] },
      ] })];
}

function editor(d, post) {
  const saved = !!post.slug, live = post.status === 'published';
  let slugTyped = saved, timer;
  const f = { title: input({ value: post.title || '', maxlength: 120, placeholder: 'What the post is about, in a few words' }), slug: input({ value: post.slug || '', maxlength: 80, placeholder: 'made-from-the-title', ...(live ? { readonly: '' } : {}) }),
    description: area({ rows: 3, maxlength: 400, placeholder: 'One or two sentences. This is the line shown under the title in search results.' }, post.description || ''),
    tag: input({ value: post.tag || '', maxlength: 30, list: 'tags', placeholder: 'For example: guides' }), date: h('input', { type: 'date', value: post.date || today() }),
    cover: h('input', { type: 'url', value: post.cover || '', placeholder: 'No cover picture', readonly: '' }), coverAlt: input({ value: post.coverAlt || '', maxlength: 160, placeholder: 'What the cover picture shows' }),
    body: area({ rows: 20, placeholder: 'Write the post here. Leave an empty line between paragraphs.' }, post.body || '') };
  const frame = h('iframe', { class: 'mail', title: 'Preview of the post', sandbox: '' }), thumb = h('div', { class: 'cover' }), where = h('span');
  const preview = () => { clearTimeout(timer); timer = setTimeout(async () => { try { frame.srcdoc = (await api('post-preview', { title: f.title.value, body: f.body.value, cover: f.cover.value, coverAlt: f.coverAlt.value })).html; } catch { /* keeps the last preview */ } }, 500); };
  const showCover = () => { thumb.textContent = ''; if (f.cover.value) thumb.append(h('img', { src: f.cover.value, alt: '' })); };
  const showSlug = () => { where.textContent = 'flexmywork.com/blog/' + (f.slug.value || '...'); };
  f.title.addEventListener('input', () => { if (!slugTyped) { f.slug.value = slugify(f.title.value); showSlug(); } });
  f.slug.addEventListener('input', () => { slugTyped = true; showSlug(); });
  f.slug.addEventListener('blur', () => { f.slug.value = slugify(f.slug.value); showSlug(); });
  [f.title, f.body, f.coverAlt].forEach((el) => el.addEventListener('input', preview));
  const save = async (status, word) => {
    const n = f.description.value.trim().length;
    if (!f.title.value.trim()) { f.title.focus(); throw new Error('Give the post a title.'); }
    if (!slugify(f.slug.value)) { f.slug.focus(); throw new Error('Give the post an address.'); }
    if (n < 60 || n > 165) { f.description.focus(); throw new Error(`The description must be 60 to 165 characters. It is ${n}.`); }
    if (f.cover.value && !f.coverAlt.value.trim()) { f.coverAlt.focus(); throw new Error('Write what the cover picture shows.'); }
    const mine = { slug: slugify(f.slug.value), title: f.title.value.trim(), description: f.description.value.trim(), tag: f.tag.value.trim(), date: f.date.value, cover: f.cover.value, coverAlt: f.coverAlt.value.trim(), body: f.body.value, status };
    const r = await api('post', mine);
    say(word); editor(d, { ...mine, ...r.post });
  };
  showCover(); showSlug(); preview();
  actions(button('Back to the posts', '', () => { open('blog'); }, 'back'));
  paint([h('div', { class: 'compose' },
    h('form', { class: 'card', onsubmit: (e) => e.preventDefault() }, h('h2', null, saved ? 'Edit the post' : 'Write a post', pill(post.status || 'draft', STATE[post.status] || 'Draft')),
      field('Title', f.title, counter(f.title, { aim: 60 }, 'Aim for 60 characters or fewer, so search results show all of it.')),
      field('Address', f.slug, [where, h('span', null, live ? 'Fixed once published, so links to it keep working.' : 'Made from the title. Fixed once published.')]),
      field('Description', f.description, counter(f.description, { min: 60, max: 165 }, 'Between 60 and 165 characters.')),
      h('div', { class: 'line' }, field('Tag', f.tag), h('label', { class: 'f date' }, 'Date', f.date)),
      h('datalist', { id: 'tags' }, [...new Set(d.posts.map((p) => p.tag).filter(Boolean))].map((t) => h('option', { value: t }))),
      h('div', { class: 'f' }, 'Cover picture', h('div', { class: 'coverrow' }, thumb, h('div', { class: 'stack-y tight' }, f.cover,
        h('div', { class: 'bar' }, button('Choose a picture', 'sm', async () => { const p = await choosePicture('Choose the cover picture'); if (p) { f.cover.value = p.url; f.coverAlt.value = p.alt; showCover(); preview(); } }, 'pictures'),
          button('Take it off', 'quiet sm', () => { f.cover.value = ''; f.coverAlt.value = ''; showCover(); preview(); }))))),
      field('What the cover picture shows', f.coverAlt, 'Needed when there is a cover. It is read aloud to people who cannot see the picture.'),
      h('div', { class: 'f' }, 'Body', markdownTools(f.body, preview), f.body, h('small', null, 'Markdown. A picture put in from the Picture button always carries its words.')),
      h('div', { class: 'bar' },
        live ? [button('Save changes', 'pri', () => save('published', 'Saved. The site shows it after the next rebuild.'), 'check'), button('Unpublish', '', () => save('draft', 'Unpublished. It leaves the site after the next rebuild.'))]
          : [button('Publish', 'pri', () => save('published', 'Published. It shows on the site after the next rebuild.'), 'globe'), button('Save draft', '', () => save('draft', 'Draft saved.'))],
        h('span', { class: 'grow' }), saved && confirm('Delete', 'Delete for good?', async () => { await api('post-remove', { slug: post.slug }); open('blog'); }, 'quiet', 'trash'))),
    h('div', { class: 'card view' }, h('h2', null, 'Preview', seg([['', 'Wide'], ['phone', 'Phone']], '', (v) => { frame.className = 'mail ' + v; }, 'Width of the preview')), frame))]);
}

export default { id: 'blog', title: 'Blog', icon: 'blog', lede: 'Write, publish and take down blog posts.', load: async () => list(await api('posts')) };
