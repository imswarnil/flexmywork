// The changelog is a list of releases. You make a release first and plan it; then roadmap cards and fixes go in it.
// Press Release and the site shows it, with what is done. A video or a demo belongs to one thing in it, never to the release.
import { h, icon, num, fill, day, shortDay, plural, pill, chip, button, iconButton, menuButton, seg, link, modal, say, undo, sure, today, empty, input, area, field, grows, choice, select, datePick, panel, detail, meter } from '../../ui.js';
import { api } from '../../api.js';
import { open, actions, crumb, leaving } from '../../shell.js';
import { store, firstTime, coverPick, videoField, typeOf, statusOf } from './board.js';
import { letter } from './bits.js';

const TAGS = [['new', 'New', 'feature'], ['improved', 'Improved', 'improvement'], ['fixed', 'Fixed', 'bug']];
const tagName = (t) => (TAGS.find((x) => x[0] === t) || [t, t])[1];
const tagOf = (c) => ({ bug: 'fixed', improvement: 'improved' })[typeOf(c)[0]] || 'new';
const wordsOf = (x) => x.body || (x.points || []).map((p) => '- ' + p).join('\n');
const sorted = (list) => [...list].sort((a, b) => String(b.date).localeCompare(String(a.date)));
const itemsOf = (x) => x.items || [];
const cardOf = (s, i) => i.card && s.board.roadmap.find((c) => c.id === i.card);
const isDone = (s, i) => !i.card || cardOf(s, i)?.status === 'done';
const fromCard = (c) => ({ card: c.id, title: c.title, note: c.note || '', tag: tagOf(c), cover: c.cover || '', video: c.video || '' });
const planned = (x) => x.status === 'draft';
/** Finished cards that are in no release. Nobody hears of them until they are put in one. */
const loose = (s) => s.board.roadmap.filter((c) => c.status === 'done' && !s.board.changelog.some((x) => itemsOf(x).some((i) => i.card === c.id)));

function preview(s, entries) {
  const m = modal('The changelog, as people see it', 'wide'), out = sorted(entries).filter((x) => !planned(x)), rest = entries.length - out.length;
  m.show(m.head, h('p', { class: 'muted' }, `Releases that are out, newest first.${rest ? ` ${plural(rest, 'planned release')} left out.` : ''} The site draws them in its own style.`),
    h('div', { class: 'lp' }, out.length ? out.map((x) => h('article', null, h('time', null, day(x.date)), h('div', null, h('h3', null, x.title, x.version && h('small', null, x.version)), x.cover && h('img', { src: x.cover, alt: '' }), (x.points || []).length ? h('ul', null, x.points.map((p) => h('li', null, p))) : null,
      itemsOf(x).filter((i) => isDone(s, i)).map((i) => h('div', { class: 'lp-item' }, h('h4', null, chip(tagName(i.tag)), i.title), i.note && h('p', null, i.note), i.cover && h('img', { src: i.cover, alt: '' }), i.video && h('p', { class: 'pp-ic muted' }, icon('play', 14), 'A video, played when pressed')))))) : h('p', { class: 'muted' }, 'Nothing is out yet.')),
    h('footer', null, link('Open the live changelog', 'https://flexmywork.com/changelog', 'quiet'), h('span', { class: 'grow' }), button('Done', 'pri', () => m.close(true))));
}

/** One thing in a release, open to write. Resolves to the changed item, or null. */
function itemForm(i, card) {
  const m = modal(card ? 'What the release says about this card' : i.title ? 'Change this' : 'Add a fix or a change', 'lg-form');
  const title = input({ value: i.title || '', maxlength: 100, placeholder: 'What changed, in a few words' }), tf = field('Title', title), note = grows(area({ rows: 3, maxlength: 400, placeholder: 'One or two sentences, for the people who use it' }, i.note || ''));
  const tag = choice(TAGS, i.tag || 'fixed', { label: 'Kind of change', wide: true }), cover = coverPick(i.cover, () => {}, 'Add a picture'), video = videoField(i.video, () => {});
  const go = button(i.title ? 'Keep these words' : 'Add it', 'pri', () => { if (title.value.trim().length < 3) { tf.error('Give it a title.'); return; } m.close({ ...i, title: title.value.trim(), note: note.value.trim().replace(/\s*\n\s*/g, ' '), tag: tag.value, cover: cover.value, video: video.read(), ...(card ? { own: true } : {}) }); }, 'check');
  return m.show(m.head, card && h('p', { class: 'muted' }, i.own ? 'You wrote your own words here, so changes on the card do not show in the release.' : 'These words come from the card and follow it. Change them here, and the release keeps yours.'),
    tf, field('What it does for people', note), field('Kind of change', tag), cover, video,
    h('footer', null, card && i.own && button('Follow the card again', 'quiet', () => m.close({ ...fromCard(card), id: i.id }), 'undo'), h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), go));
}

/** Choose roadmap cards to put in a release. Resolves to a list of cards, or null. */
function pickCards(s, x, mine) {
  const m = modal('Add from the roadmap', 'lg-pick'), q = input({ type: 'search', placeholder: 'Find a card', 'aria-label': 'Find a card' }), list = h('div', { class: 'lg-cards' }), chosen = new Set();
  const free = s.board.roadmap.filter((c) => !mine.has(c.id)), home = (c) => s.board.changelog.find((y) => y.id !== x.id && itemsOf(y).some((i) => i.card === c.id));
  const add = button('Add', 'pri', () => m.close(free.filter((c) => chosen.has(c.id))), 'plus'); add.disabled = true;
  const count = () => { add.disabled = !chosen.size; add.querySelector('span').textContent = chosen.size ? `Add ${plural(chosen.size, 'card')}` : 'Add'; };
  const line = (c) => { const at = home(c), box = h('input', { type: 'checkbox', checked: chosen.has(c.id) ? '' : null, onchange: () => { box.checked ? chosen.add(c.id) : chosen.delete(c.id); count(); } }); box.checked = chosen.has(c.id);
    return h('label', { class: 'lg-card' }, box, icon(typeOf(c)[2], 16), h('span', { class: 'grow' }, h('b', null, c.title), at && h('small', { class: 'muted' }, `In ${at.title}. It moves here.`)), pill(c.status === 'done' ? 'done' : 'plain', statusOf(c)[1])); };
  const draw = () => { const v = q.value.trim().toLowerCase(), hit = free.filter((c) => c.title.toLowerCase().includes(v)), groups = [['Finished, in no release', (c) => c.status === 'done' && !home(c)], ['On the roadmap', (c) => c.status !== 'done' && !home(c)], ['In another release', home]];
    fill(list, hit.length ? groups.map(([name, fits]) => { const some = hit.filter(fits); return some.length ? h('section', null, h('h3', null, name), some.map(line)) : null; }) : h('p', { class: 'muted' }, free.length ? 'No card by that name.' : 'Every card is in this release already.')); };
  q.addEventListener('input', draw); draw();
  return m.show(m.head, q, list, h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), add));
}

function releasePage(s, x, isNew) {
  let dirty = false, status = planned(x) ? 'draft' : 'published', items = itemsOf(x).map((i) => ({ ...i }));
  crumb(isNew ? 'New release' : x.title, { lede: isNew ? 'Name it, plan it, and put roadmap cards and fixes in it.' : planned(x) ? `Planned for ${day(x.date)}. Only you see it.` : `Out since ${day(x.date)}. You can still add to it.` });
  leaving(() => !dirty);
  const touch = () => { dirty = true; state.textContent = 'Not saved yet.'; };
  const title = input({ class: 'cf-title', value: x.title || '', maxlength: 100, placeholder: 'For example: January release', 'aria-label': 'Name of the release' }), date = datePick({ value: x.date || today(), label: 'Date' }), version = input({ value: x.version || '', maxlength: 20, placeholder: 'For example: 1.2' });
  const words = letter({ value: wordsOf(x), onChange: touch }), cover = coverPick(x.cover, touch), state = h('span', { class: 'muted' }, isNew ? 'Nothing is saved until you press Save.' : 'As it was saved.');
  [title, version].forEach((el) => el.addEventListener('input', touch)); date.addEventListener('change', touch);

  const box = h('div', { class: 'lg-items' }), progress = h('div', { class: 'lg-prog' });
  const change = (next) => { items = next; touch(); drawItems(); };
  const swap = (at, to) => { const next = [...items]; [next[at], next[to]] = [next[to], next[at]]; change(next); };
  const edit = async (i, at) => { const r = await itemForm(i, cardOf(s, i)); if (r) change(at == null ? [...items, r] : items.map((y, n) => (n === at ? r : y))); };
  const addCards = async () => { const got = await pickCards(s, x, new Set(items.map((i) => i.card).filter(Boolean))); if (got?.length) change([...items, ...got.map(fromCard)]); };
  const itemRow = (i, at) => { const card = cardOf(s, i), done = isDone(s, i);
    return h('div', { class: 'lg-item' + (done ? '' : ' wait') }, i.cover ? h('img', { src: i.cover, alt: '', loading: 'lazy' }) : h('span', { class: 'rl-ic' }, icon((TAGS.find((t) => t[0] === i.tag) || TAGS[0])[2], 17)),
      h('div', { class: 'grow' }, h('b', null, i.title), i.note && h('p', { class: 'muted' }, i.note), h('div', { class: 'rc-foot' }, chip(tagName(i.tag)), i.video && h('span', { class: 'pp-ic' }, icon('play', 13), 'Video'), card ? h('button', { type: 'button', class: 'pp-ic lg-from', onclick: () => open('roadmap', card.id) }, icon('roadmap', 13), 'Roadmap card') : h('span', { class: 'pp-ic' }, icon('edit', 13), 'Written here'), i.own && h('span', { class: 'pp-ic' }, 'Your words'))),
      card && pill(done ? 'done' : 'plain', statusOf(card)[1]),
      menuButton('More', () => [{ label: 'Edit', icon: 'edit', run: () => edit(i, at) }, at > 0 && { label: 'Move up', icon: 'up', run: () => swap(at, at - 1) }, at < items.length - 1 && { label: 'Move down', icon: 'down', run: () => swap(at, at + 1) }, '-', { label: 'Take it out of the release', icon: 'close', danger: true, run: () => change(items.filter((_, n) => n !== at)) }].filter(Boolean), { icon: 'more', only: true, kind: 'quiet sm', side: 'end' })); };
  function drawItems() {
    const done = items.filter((i) => isDone(s, i)).length;
    fill(box, items.length ? items.map(itemRow) : h('p', { class: 'muted' }, 'Nothing is in it yet. Add cards from the roadmap, or write a fix here.'));
    fill(progress, items.length ? [meter(done / items.length * 100), h('small', { class: 'muted' }, `${num(done)} of ${num(items.length)} done${done < items.length ? '. The rest join the changelog when their cards are done.' : ''}`)] : null);
  }
  drawItems();

  const read = () => ({ ...x, title: title.value.trim(), date: date.value || today(), version: version.value.trim(), status, body: words.value(), cover: cover.value, items });
  const store_ = async (to = status) => {
    if (title.value.trim().length < 3) { title.focus(); throw new Error('Give the release a name.'); } words.check();
    const mine = { ...read(), status: to }, was = s.board.changelog, cards = new Set(items.map((i) => i.card).filter(Boolean));
    const others = was.filter((y) => y.id !== x.id).map((y) => (itemsOf(y).some((i) => cards.has(i.card)) ? { ...y, items: itemsOf(y).filter((i) => !cards.has(i.card)) } : y)), ids = new Set(was.map((y) => y.id));
    const r = await s.all({ changelog: [mine, ...others] }); dirty = false;
    return isNew ? r.board.changelog.find((y) => !ids.has(y.id))?.id : x.id;
  };
  const save = async () => { const id = await store_(); say(status === 'draft' ? 'Saved. Only you see it.' : 'Saved. The site shows it within a minute.'); open('changelog', id); };
  const release = async () => {
    const done = items.filter((i) => isDone(s, i)).length, left = items.length - done;
    if (!(await sure({ title: `Release "${title.value.trim() || 'this'}"?`, go: 'Release it', text: [`The changelog shows it within a minute, with ${done ? plural(done, 'thing') : 'your words only'}.`, left && `${plural(left, 'card')} ${left === 1 ? 'is' : 'are'} not done. ${left === 1 ? 'It stays' : 'They stay'} hidden, and ${left === 1 ? 'joins' : 'join'} by ${left === 1 ? 'itself' : 'themselves'} when done.`] }))) return;
    const id = await store_('published'); say('It is out.'); open('changelog', id);
  };
  const takeBack = async () => { if (!(await sure({ title: 'Take it off the site?', go: 'Take it off', text: 'It goes back to planned, and only you see it. Nothing in it is lost.' }))) return; const id = await store_('draft'); say('It is planned again, and off the site.'); open('changelog', id); };
  if (isNew) setTimeout(() => title.focus(), 50);
  const out = status === 'published';
  return [detail({ main: [h('div', { class: 'card lg-write' }, title, h('div', { class: 'f' }, h('span', { class: 'f-label' }, h('span', null, 'In short')), words.el, h('small', { class: 'f-hint' }, 'What this release is about. Leave it empty if the list says it all.')), cover),
    panel({ title: 'What is in it', icon: 'layers', text: 'Cards from the roadmap, and fixes you write here', actions: [button('Add from the roadmap', 'sm', addCards, 'roadmap'), button('Add a fix', 'sm', () => edit({ tag: 'fixed' }), 'plus')] }, progress, box)], side: [
    panel({ title: out ? 'It is out' : 'Planned', icon: out ? 'globe' : 'calendar', text: out ? 'People see it on the site' : 'Only you see it' }, field(out ? 'Date' : 'Planned for', date), field('Version', version, { optional: true }), h('div', { class: 'bar' }, button('Save', out ? 'pri' : '', save, 'check'), !out && button('Release', 'pri', release, 'rocket'), out && button('Take it off the site', 'quiet', takeBack, 'eyeoff')), h('div', { class: 'bar' }, button('Preview', 'quiet sm', () => preview(s, [{ ...read(), status: 'published', points: [] }]), 'eye'), state)),
  ] })];
}

export async function changelog({ item } = {}) {
  const s = store(await api('content')), add = () => open('changelog', 'new');
  if (item === 'new') return releasePage(s, { date: today(), title: '', status: 'draft', items: [], body: '' }, true);
  const hit = item && s.board.changelog.find((x) => x.id === item); if (hit) return releasePage(s, hit, false);
  const box = h('div', { class: 'lg' }); let show = '';
  const put = async (next, words) => { const was = s.board.changelog; await s.all({ changelog: next }); draw(); undo(words, async () => { await s.all({ changelog: was }); draw(); }); };
  const row = (x) => {
    const items = itemsOf(x), done = items.filter((i) => isDone(s, i)).length, late = planned(x) && x.date < today();
    return h('article', { class: 'card lg-row', 'data-id': x.id }, h('time', { datetime: x.date }, h('b', null, shortDay(x.date)), h('small', null, String(x.date).slice(0, 4))),
      x.cover ? h('img', { src: x.cover, alt: '', loading: 'lazy' }) : h('span', { class: 'lg-none', 'aria-hidden': 'true' }, icon('changelog', 20)),
      h('div', { class: 'lg-main' }, h('h3', null, h('button', { type: 'button', class: 'rc-title', onclick: () => open('changelog', x.id) }, x.title), x.version && chip(x.version), planned(x) ? pill(late ? 'changed' : 'draft', late ? 'Planned, date passed' : 'Planned') : pill('published', 'Out')), h('p', { class: 'muted' }, items.length ? items.slice(0, 3).map((i) => i.title).join(', ') + (items.length > 3 ? ` and ${num(items.length - 3)} more` : '') : (x.points || []).slice(0, 2).join(' ') || 'Nothing is in it yet.'),
        items.length ? h('div', { class: 'lg-prog' }, meter(done / items.length * 100), h('small', { class: 'muted' }, `${num(done)} of ${num(items.length)} done`)) : null),
      h('div', { class: 'lg-acts' }, iconButton('Open', 'edit', () => open('changelog', x.id), 'quiet sm'), menuButton('More', () => [{ label: planned(x) ? 'Release' : 'Take it off the site', icon: planned(x) ? 'rocket' : 'eyeoff', run: () => put(s.board.changelog.map((y) => (y.id === x.id ? { ...y, status: planned(x) ? 'published' : 'draft' } : y)), planned(x) ? 'It is out. The site shows it within a minute.' : 'It is planned again, and off the site.') }, '-', { label: 'Delete', icon: 'trash', danger: true, run: () => put(s.board.changelog.filter((y) => y.id !== x.id), 'Release deleted. Its cards stay on the roadmap.') }], { icon: 'more', only: true, kind: 'quiet sm', side: 'end' })));
  };
  const looseCard = (list) => h('section', { class: 'card lg-loose' }, h('div', { class: 'grow' }, h('b', null, `${plural(list.length, 'finished card')} in no release`), h('p', { class: 'muted' }, list.slice(0, 4).map((c) => c.title).join(', ') + (list.length > 4 ? ` and ${num(list.length - 4)} more` : ''))),
    s.board.changelog.length ? select(sorted(s.board.changelog).map((x) => [x.id, x.title, planned(x) ? 'calendar' : 'globe']), '', { label: 'Put them in a release', icon: 'plus', placeholder: 'Put them in a release', onPick: (id) => put(s.board.changelog.map((y) => (y.id === id ? { ...y, items: [...itemsOf(y), ...list.map(fromCard)] } : y)), `${plural(list.length, 'card')} added.`).catch((e) => say(e.message, true)) }) : button('Make a release', '', add, 'plus'));
  function draw() {
    const all = sorted(s.board.changelog), plans = all.filter(planned).length, list = all.filter((x) => !show || (show === 'draft') === planned(x)), free = loose(s);
    fill(box, free.length ? looseCard(free) : null, all.length ? [h('div', { class: 'bar' }, seg([['', `All ${num(all.length)}`], ['draft', `Planned ${num(plans)}`], ['published', `Out ${num(all.length - plans)}`]], show, (v) => { show = v; draw(); }, 'Which releases')), ...(list.length ? list.map(row) : [empty('Nothing here.', show === 'draft' ? 'No release is planned.' : 'Nothing is out yet.')])] : empty('No releases yet.', 'Make one, then put roadmap cards and fixes in it.', button('New release', 'pri', add, 'plus'), 'changelog'));
  }
  draw(); actions(button('Preview', 'quiet', () => preview(s, s.board.changelog), 'eye'), link('Open the changelog', 'https://flexmywork.com/changelog', 'quiet'), button('New release', 'pri', add, 'plus'));
  if (item) say('That release is not there any more.');
  return [s.never && firstTime(), box];
}
