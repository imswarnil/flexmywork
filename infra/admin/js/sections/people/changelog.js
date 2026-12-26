// The changelog: what shipped, newest first. An entry comes from a roadmap card that was marked done, or is written here.
import { h, icon, num, fill, day, shortDay, plural, pill, chip, button, iconButton, menuButton, seg, link, modal, say, undo, today, empty, input, field, datePick, panel, detail } from '../../ui.js';
import { api } from '../../api.js';
import { open, actions, crumb, leaving } from '../../shell.js';
import { store, firstTime, coverPick, videoField } from './board.js';
import { letter } from './bits.js';

const TAGS = [['new', 'New'], ['improved', 'Improved'], ['fixed', 'Fixed']];
const tagName = (t) => (TAGS.find((x) => x[0] === t) || [t, t])[1];
const wordsOf = (x) => x.body || (x.points || []).map((p) => '- ' + p).join('\n');
const picturesIn = (md) => (String(md || '').match(/!\[[^\]]*\]\(/g) || []).length;
const sorted = (list) => [...list].sort((a, b) => String(b.date).localeCompare(String(a.date)));

function preview(entries) {
  const m = modal('The changelog, as people see it', 'wide'), out = sorted(entries).filter((x) => x.status !== 'draft'), drafts = entries.length - out.length;
  m.show(m.head, h('p', { class: 'muted' }, `Published entries, newest first.${drafts ? ` ${plural(drafts, 'draft')} left out.` : ''} The site draws them in its own style.`),
    h('div', { class: 'lp' }, out.length ? out.map((x) => h('article', null, h('time', null, day(x.date)), h('div', null, h('h3', null, x.title, x.version && h('small', null, x.version), (x.tags || []).map((t) => chip(tagName(t)))), x.cover && h('img', { src: x.cover, alt: '' }), h('ul', null, (x.points || []).map((p) => h('li', null, p))), (x.pictures || []).map((p) => h('img', { src: p.url, alt: p.alt || '' })), x.video && h('p', { class: 'pp-ic muted' }, icon('play', 14), 'A video, played when pressed')))) : h('p', { class: 'muted' }, 'Nothing is published yet.')),
    h('footer', null, link('Open the live changelog', 'https://flexmywork.com/changelog', 'quiet'), h('span', { class: 'grow' }), button('Done', 'pri', () => m.close(true))));
}

function entryPage(s, x, isNew) {
  const card = x.fromCard && s.board.roadmap.find((c) => c.id === x.fromCard); let dirty = false, status = x.status === 'draft' ? 'draft' : 'published';
  crumb(isNew ? 'New entry' : x.title, { lede: isNew ? 'Say what changed for people, in their words.' : `${status === 'draft' ? 'Draft' : 'Published'}, ${day(x.date)}` });
  leaving(() => !dirty);
  const touch = () => { dirty = true; state.textContent = 'Not saved yet.'; };
  const title = h('input', { class: 'cf-title', type: 'text', value: x.title || '', maxlength: 100, placeholder: 'What this release is', 'aria-label': 'Title' }), date = datePick({ value: x.date || today(), label: 'Date' }), tags = new Set(x.tags || []);
  const kinds = h('div', { class: 'chips', role: 'group', 'aria-label': 'Kind of change' }, TAGS.map(([k, name]) => { const b = h('button', { type: 'button', class: 'view', 'aria-pressed': String(tags.has(k)), onclick: () => { tags.has(k) ? tags.delete(k) : tags.add(k); b.setAttribute('aria-pressed', String(tags.has(k))); touch(); } }, name); return b; }));
  const words = letter({ value: wordsOf(x), onChange: touch }), cover = coverPick(x.cover, touch), video = videoField(x.video, touch), state = h('span', { class: 'muted grow' }, isNew ? 'Nothing is saved until you press Save.' : 'As it was saved.');
  title.addEventListener('input', touch); date.addEventListener('change', touch);
  const read = () => ({ ...x, title: title.value.trim(), date: date.value || today(), status, tags: [...tags], body: words.value(), cover: cover.value, video: video.read() });
  const save = async () => {
    if (title.value.trim().length < 3) { title.focus(); throw new Error('Give the entry a title.'); } words.check();
    const mine = read(), was = s.board.changelog, next = isNew ? [mine, ...was] : was.map((y) => (y.id === x.id ? mine : y));
    await s.all({ changelog: next }); dirty = false; say(status === 'draft' ? 'Saved as a draft. Only you see it.' : 'Saved. The site shows it within a minute.'); open('changelog');
  };
  const see = () => { const r = read(); preview([{ ...r, status: 'published', points: r.body.split('\n').map((l) => l.replace(/^\s*(#{1,4}|[-*]|\d+\.|>)\s+/, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '').trim()).filter((l) => l && !/^:::/.test(l)) }]); };
  if (isNew) setTimeout(() => title.focus(), 50);
  return [detail({ main: [h('div', { class: 'card lg-write' }, cover, title, words.el, video)], side: [
    panel({ title: 'Publish', icon: 'globe' }, field('Who sees it', seg([['draft', 'Only me'], ['published', 'Everyone']], status, (v) => { status = v; touch(); }, 'Who sees it')), field('Date', date), x.version && field('Version', h('b', null, x.version)), field('Kind of change', kinds), h('div', { class: 'bar' }, button('Save', 'pri', save, 'check'), button('Preview', '', see, 'eye')), state),
    card ? panel({ title: 'Came from the roadmap', icon: 'roadmap' }, h('p', null, h('b', null, card.title)), card.note && h('p', { class: 'muted' }, card.note), h('p', { class: 'muted' }, plural(s.votes[card.id] || 0, 'vote')), button('Open the card', '', () => open('roadmap', card.id), 'roadmap')) : null].filter(Boolean) })];
}

export async function changelog({ item } = {}) {
  const s = store(await api('content')), add = () => open('changelog', 'new');
  if (item === 'new') return entryPage(s, { date: today(), title: '', status: 'draft', tags: [], body: '' }, true);
  const hit = item && s.board.changelog.find((x) => x.id === item); if (hit) return entryPage(s, hit, false);
  const box = h('div', { class: 'lg' }); let show = '';
  const put = async (next, words, back) => { const was = s.board.changelog; await s.all({ changelog: next }); draw(); back === false ? say(words) : undo(words, async () => { await s.all({ changelog: was }); draw(); }); };
  const row = (x) => {
    const card = x.fromCard && s.board.roadmap.find((c) => c.id === x.fromCard), pics = picturesIn(x.body) + (x.cover ? 1 : 0), draft = x.status === 'draft';
    return h('article', { class: 'card lg-row', 'data-id': x.id }, h('time', { datetime: x.date }, h('b', null, shortDay(x.date)), h('small', null, String(x.date).slice(0, 4))),
      x.cover ? h('img', { src: x.cover, alt: '', loading: 'lazy' }) : h('span', { class: 'lg-none', 'aria-hidden': 'true' }, icon('changelog', 20)),
      h('div', { class: 'lg-main' }, h('h3', null, h('button', { type: 'button', class: 'rc-title', onclick: () => open('changelog', x.id) }, x.title), x.version && chip(x.version), draft && pill('draft', 'Draft'), (x.tags || []).map((t) => chip(tagName(t)))), h('p', { class: 'muted' }, (x.points || []).slice(0, 2).join(' ') || 'No words yet.'),
        h('div', { class: 'rc-foot' }, pics > 0 && h('span', { class: 'pp-ic' }, icon('picture', 13), num(pics)), x.video && h('span', { class: 'pp-ic' }, icon('play', 13), 'Video'), card && h('button', { type: 'button', class: 'pp-ic lg-from', onclick: () => open('roadmap', card.id) }, icon('roadmap', 13), 'From the roadmap'))),
      h('div', { class: 'lg-acts' }, iconButton('Edit', 'edit', () => open('changelog', x.id), 'quiet sm'), menuButton('More', () => [{ label: draft ? 'Publish' : 'Make it a draft', icon: draft ? 'globe' : 'eyeoff', run: () => put(s.board.changelog.map((y) => (y === x ? { ...y, status: draft ? 'published' : 'draft' } : y)), draft ? 'Published. The site shows it within a minute.' : 'It is a draft now, and off the site.') }, card && { label: 'Put the card back on the roadmap', icon: 'undo', run: async () => { await s.undone(card.id); draw(); say('The card is back on the roadmap.'); } }, '-', { label: 'Delete', icon: 'trash', danger: true, run: () => put(s.board.changelog.filter((y) => y !== x), 'Entry deleted.') }], { icon: 'more', only: true, kind: 'quiet sm', side: 'end' })));
  };
  function draw() {
    const all = sorted(s.board.changelog), drafts = all.filter((x) => x.status === 'draft').length, list = all.filter((x) => !show || (show === 'draft') === (x.status === 'draft'));
    fill(box, all.length ? [h('div', { class: 'bar' }, seg([['', `All ${num(all.length)}`], ['published', `Published ${num(all.length - drafts)}`], ['draft', `Drafts ${num(drafts)}`]], show, (v) => { show = v; draw(); }, 'Which entries')), ...(list.length ? list.map(row) : [empty('Nothing here.', show === 'draft' ? 'There are no drafts.' : 'Nothing is published yet.')])] : empty('No entries yet.', 'Mark a roadmap card done, or write the first entry.', button('New entry', 'pri', add, 'plus'), 'changelog'));
  }
  draw(); actions(button('Preview', 'quiet', () => preview(s.board.changelog), 'eye'), link('Open the changelog', 'https://flexmywork.com/changelog', 'quiet'), button('New entry', 'pri', add, 'plus'));
  if (item) say('That entry is not there any more.');
  return [s.never && firstTime(), box];
}
