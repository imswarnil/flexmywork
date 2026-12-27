// Projects: what people want on flexmywork.com/leaderboard. Every card and every change waits here for a yes. Below it,
// what was paid to stand higher this week and last. The words on a card were written by strangers: text only.
import { h, icon, num, fill, when, ago, stat, stats, card, chips, seg, input, pill, button, link, empty, ask, say, dataTable, section, spot } from '../ui.js';
import { api } from '../api.js';
import { actions, badge } from '../shell.js';
import { goUser } from './people/bits.js';

const STATE = { waiting: ['waiting', 'Waits for you'], live: ['on', 'On the board'], refused: ['off', 'Refused'], hidden: ['off', 'Taken down'] };
const money = (cents) => '$' + (cents / 100).toFixed(cents % 100 ? 2 : 0);
const host = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
const FIELDS = [['name', 'Name'], ['line', 'Line'], ['link', 'Link'], ['icon', 'Picture'], ['tech', 'Technologies'], ['handle', 'Their page']];

async function load({ item } = {}) {
  const d = await api('projects');
  actions(link('Open the leaderboard', 'https://flexmywork.com/leaderboard', 'quiet'));
  if (!d.ready) return [empty('The project board is not switched on yet.', 'infra/create-projects.sh makes its table. Until then nobody can send a project in.', null, 'trophy')];
  let list = d.projects, kind = list.some((p) => p.state === 'waiting') ? 'waiting' : '', q = '';
  const top = h('div'), box = h('div', { class: 'pj' }), left = h('span', { class: 'muted' }), picks = h('span');
  const waiting = () => list.filter((p) => p.state === 'waiting').length;
  const why = (title, go) => ask({ title, label: 'Why', placeholder: 'The link does not open', hint: 'The person reads this in the app.', go, kind: 'stop', check: (v) => (v ? '' : 'Say why.') });
  const change = (p, next) => { list = list.map((x) => (x === p ? { ...p, ...next } : x)); drawTop(); draw(); };

  const yes = async (p) => { await api('project-decide', { id: p.id, sentAt: p.sentAt, do: 'approve' }); change(p, { state: 'live', shown: true, card: p.next || p.card, next: undefined, reason: '' }); say('It is on the board. The site shows it within two minutes.'); };
  const refuse = async (p) => { const reason = await why(`Refuse ${p.next.name}`, 'Refuse'); if (!reason) return; await api('project-decide', { id: p.id, sentAt: p.sentAt, do: 'refuse', reason }); change(p, { state: 'refused', next: undefined, reason }); say(p.shown ? 'Refused. The card you approved before stays up.' : 'Refused.'); };
  const hide = async (p) => {
    const reason = await why(`Take down ${p.card?.name || p.next?.name}`, 'Take it down'); if (!reason) return;
    await api('project-decide', { id: p.id, sentAt: p.sentAt, do: 'hide', reason }); change(p, { state: 'hidden', shown: false, next: undefined, reason });
    say(p.cents ? `Taken down. It was boosted with ${money(p.cents)} this week: pay that back in the Dodo dashboard.` : 'Taken down.');
  };

  const see = (c) => [h('p', null, c.line), /^https:\/\//.test(c.link) && h('a', { class: 'pj-link', href: c.link, target: '_blank', rel: 'noopener noreferrer nofollow' }, icon('out', 13), h('span', { class: 'cut' }, host(c.link))), c.tech.length > 0 && chips(c.tech), c.handle && h('small', { class: 'muted' }, `Links to flexmywork.com/${c.handle}`)];
  // a change is shown beside what stands there now, so nothing slips in unseen
  const diff = (p) => h('dl', { class: 'facts' }, FIELDS.map(([k, label]) => [label, String(p.card[k] ?? ''), String(p.next[k] ?? '')]).filter(([, a, b]) => a !== b).flatMap(([label, a, b]) => [h('dt', null, label), h('dd', null, h('del', { class: 'muted' }, a || 'nothing'), ' ', h('b', null, b || 'nothing'))]));
  const cardOf = (p) => { const c = p.next || p.card || { name: 'Nothing left to show', line: '', link: '', tech: [] }, [tone, word] = STATE[p.state] || ['plain', p.state];
    return h('article', { class: 'card pj-card', 'data-id': p.id },
      h('header', null, h('b', { class: 'cut' }, c.name), pill(tone, p.shown && p.state === 'waiting' ? 'Change waits' : word), p.cents > 0 && pill('new', `${money(p.cents)} this week`)),
      p.shown && p.next && p.card ? [h('p', { class: 'muted' }, 'It is on the board. This would change:'), diff(p)] : see(c), p.reason && h('p', { class: 'muted' }, `You said: ${p.reason}`),
      h('footer', null, p.email ? h('button', { type: 'button', class: 'link cut', onclick: () => goUser(p.email) }, p.name || p.email) : h('span', { class: 'muted' }, 'Maker not known'), h('time', { title: when(p.sentAt) }, ago(p.sentAt)), h('span', { class: 'grow' }),
        p.next && /^https:\/\//.test(p.next.link) && link('Open', p.next.link, 'quiet sm'), p.state === 'waiting' && button('Refuse', 'sm', () => refuse(p)), p.state === 'waiting' && button('Approve', 'pri sm', () => yes(p), 'check'), p.shown && button('Take down', 'quiet sm', () => hide(p))));
  };
  const drawTop = () => { badge('projects', waiting()); const now = d.boosts.filter((b) => b.week === d.week && !b.test);
    fill(top, stats([stat({ value: num(waiting()), label: 'Wait for you', icon: 'inbox' }), stat({ value: num(list.filter((p) => p.shown).length), label: 'On the board', icon: 'trophy' }), stat({ value: money(now.reduce((a, b) => a + b.cents, 0)), label: 'Boosts this week', icon: 'money', hint: 'after money given back' })]));
    fill(picks, seg([['', 'All'], ['waiting', `Waiting ${num(waiting())}`], ['shown', 'On the board'], ['no', 'Refused or down']], kind, (v) => { kind = v; draw(); }, 'Which projects')); };
  const draw = () => {
    const rows = list.filter((p) => (!kind || (kind === 'shown' ? p.shown : kind === 'no' ? ['refused', 'hidden'].includes(p.state) : p.state === kind)) && (!q || `${p.card?.name || ''} ${p.next?.name || ''} ${p.card?.link || ''} ${p.next?.link || ''} ${p.email} ${p.name}`.toLowerCase().includes(q)));
    left.textContent = `${num(rows.length)} of ${num(list.length)}`;
    fill(box, rows.length ? rows.map(cardOf) : h('div', { class: 'gb-none' }, empty(list.length ? 'No project fits.' : 'Nobody has sent a project in yet.', list.length ? 'Pick another state or search.' : 'When somebody lists a project in the app, it waits here for you.', null, 'trophy')));
  };
  const search = input({ type: 'search', placeholder: 'Search names, links or people', 'aria-label': 'Search the projects' }); search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); draw(); });
  drawTop(); draw();
  if (item) spot([...box.children].find((el) => el.dataset.id === item));
  const boosts = d.boosts.length ? dataTable({ rows: d.boosts, noun: 'boosts', columns: [
    { label: 'When', cls: 'nw', sort: (b) => b.at, cell: (b) => h('span', { title: when(b.at) }, ago(b.at)) },
    { label: 'Project', sort: (b) => b.name, cell: (b) => [b.name || h('span', { class: 'muted' }, 'Not on the board any more'), b.test && ' ', b.test && pill('draft', 'Test card')] },
    { label: 'Counts for', cls: 'num', sort: (b) => b.cents, cell: (b) => (b.cents ? money(b.cents) : h('span', { class: 'muted' }, 'Paid back')) },
    { label: 'Week', sort: (b) => b.week, cell: (b) => (b.week === d.week ? 'This week' : 'Last week') },
    { label: 'Boost', cell: (b) => h('code', null, b.id) } ] }) : card(null, h('p', { class: 'muted' }, 'Nobody boosted a project this week or last.'));
  return [top, h('div', { class: 'bar' }, h('span', { class: 'search' }, icon('search'), search), picks, h('span', { class: 'grow' }), left), box,
    section('Boosts', 'This week and last'), h('p', { class: 'muted' }, `A boost is one payment at Dodo, and its metadata there holds the number in the last column. Money is given back in the Dodo dashboard, and the board follows by itself. ₹${d.rate} count as $1.`), boosts];
}
export default { id: 'projects', title: 'Projects', lede: 'Projects people want on the board. Nothing shows before you say yes.', load };
