import { h, num, when, card, tile, pill, chip, bars, days, button, confirm, input, area, pick, field, tabs, empty, say, dataTable, ranged, last } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions } from '../shell.js';
import { markdownTools } from './pictures.js';

const STATE = { draft: 'Draft', sending: 'Sending', sent: 'Sent' };

function campaigns(d) {
  if (!d.campaigns.length) return [empty('Nothing sent from here yet.', 'Write the first one with the button at the top.')];
  return [dataTable({ rows: d.campaigns, noun: 'newsletters', free: true, search: (c) => c.subject, searchLabel: 'Search a subject',
    filters: [{ kind: 'seg', label: 'State', options: [['', 'All'], ['draft', 'Drafts'], ['sent', 'Sent']], test: (c, v) => c.state === v }],
    columns: [
      { label: 'Subject', sort: (c) => c.subject, cell: (c) => h('span', { class: 'clip wide', title: c.subject }, c.subject) },
      { label: 'State', sort: (c) => c.state, cell: (c) => pill(c.state, STATE[c.state] || c.state) },
      { label: 'To', cell: (c) => h('div', { class: 'chips' }, chip('gets: ' + c.topic), c.segment && chip('label: ' + c.segment)) },
      { label: 'Sent', cls: 'num', sort: (c) => c.sent || 0, cell: (c) => c.state === 'draft' ? '' : num(c.sent) },
      { label: 'Failed', cls: 'num', sort: (c) => c.failed || 0, cell: (c) => c.state === 'draft' ? '' : num(c.failed) },
      { label: 'When', cls: 'nw', sort: (c) => c.sentAt || c.updatedAt || '', cell: (c) => c.state === 'draft' ? 'saved ' + when(c.updatedAt) : when(c.sentAt) },
      { label: '', cls: 'acts', cell: (c) => c.state === 'sent' ? button('Copy to a new one', 'quiet', () => compose(d, { ...c, id: undefined }), 'copy') : button(c.state === 'draft' ? 'Edit' : 'Go on sending', '', () => compose(d, c), 'edit') },
    ] })];
}

function compose(lists, c) {
  let id = c.id, timer;
  const f = { subject: input({ value: c.subject || '', maxlength: 150 }), preheader: input({ value: c.preheader || '', maxlength: 200 }), heading: input({ value: c.heading || '', maxlength: 120 }),
    body: area({ rows: 14 }, c.body || ''), buttonLabel: input({ value: c.buttonLabel || '', maxlength: 40 }), buttonUrl: h('input', { type: 'url', value: c.buttonUrl || '', placeholder: 'https://flexmywork.com' }),
    topic: pick(lists.topics.map((t) => [t, 'People who get: ' + t]), c.topic || 'product'), segment: pick([['', 'Any label'], ...lists.segments.map((g) => [g, 'Only label: ' + g])], c.segment || '') };
  const values = () => Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value]));
  const frame = h('iframe', { class: 'mail', title: 'Preview of the email', sandbox: '' }), who = h('p', { class: 'muted' });
  const saveDraft = async () => { const r = await api('campaign', { ...values(), id }); id = r.id; return r; };
  const send = confirm('Send', 'Really send it?', async (b, text) => {
    await saveDraft();
    for (;;) { const r = await api('campaign-send', { id }); text.textContent = r.done ? 'Sent' : `Sending, ${num(r.left)} left`; if (r.done) { say(`Sent to ${num(r.sent)} people. ${num(r.failed)} failed.`); break; } }
    open('newsletter');
  }, 'stop', 'send');
  const preview = () => { clearTimeout(timer); timer = setTimeout(async () => { try { const p = await api('campaign-preview', values()); frame.srcdoc = p.html; who.textContent = `${num(p.audience)} people would get this.`; send.setLabel(`Send to ${num(p.audience)} people`); } catch { /* keeps the last preview */ } }, 500); };
  Object.values(f).forEach((el) => el.addEventListener('input', preview));
  preview();
  actions(button('Back to the list', '', () => { open('newsletter'); }, 'back'));
  paint([h('div', { class: 'compose' },
    h('form', { class: 'card', onsubmit: (e) => e.preventDefault() }, h('h2', null, c.state === 'sending' ? 'Go on sending' : 'Write a newsletter'),
      field('Subject', f.subject), field('Preview line, shown beside the subject in the inbox', f.preheader), field('Big line at the top', f.heading),
      h('div', { class: 'f' }, 'Body', markdownTools(f.body, preview), f.body),
      h('div', { class: 'line' }, field('Button text (optional)', f.buttonLabel), field('Button link', f.buttonUrl)),
      h('div', { class: 'line' }, field('Who gets it', f.topic), field('Narrow it', f.segment)), who,
      h('div', { class: 'bar' }, button('Save draft', 'pri', async () => { await saveDraft(); say('Draft saved.'); }), button('Send a test to me', '', async () => { await saveDraft(); await api('campaign-test', { id }); say('Test sent to your address.'); }), send,
        h('span', { class: 'grow' }), id && c.state === 'draft' ? confirm('Delete draft', 'Delete it?', async () => { await api('campaign-remove', { id }); open('newsletter'); }, 'quiet', 'trash') : null)),
    h('div', { class: 'card view' }, h('h2', null, 'Preview'), frame))]);
}

export default { id: 'newsletter', title: 'Newsletter', icon: 'newsletter', lede: 'Write one, send it, and see the list as numbers.', load: async () => {
  const [d, c] = await Promise.all([api('newsletter'), api('campaigns')]);
  actions(button('Write a new one', 'pri', () => compose(c, {}), 'plus'));
  const joined = ranged((n) => h('div', { class: 'two' }, card(`Joined per day, last ${n} days`, days(last(d.days, n), 'joined', 'joined')), card(`Left per day, last ${n} days`, days(last(d.days, n), 'left', 'left'))));
  return [
    h('div', { class: 'grid' }, tile(num(d.active), 'Active', 'users'), tile(num(d.unsubscribed), 'Unsubscribed'), tile(num(d.welcomed), 'Got the welcome email', 'send'), tile(num(d.notes), 'Notes in the guestbook', 'guestbook')),
    tabs([['Newsletters', () => campaigns(c)],
      ['The list in numbers', () => [h('div', { class: 'bar' }, h('span', { class: 'muted grow' }, 'Who joined and who left, day by day.'), joined.toggle), joined.box,
        h('div', { class: 'two' },
          card('What people chose to get', bars(d.topics.map((t) => [t.name, t.people]))),
          card('Where they signed up', bars(Object.entries(d.bySource).sort((a, b) => b[1] - a[1]))),
          card('Labels we put on users', bars(Object.entries(d.bySegment).sort((a, b) => b[1] - a[1]))))]]], 'Newsletter'),
  ];
} };
