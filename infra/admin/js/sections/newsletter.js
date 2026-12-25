import { h, num, when, card, tile, pill, chip, bars, days, button, confirm, input, pick, field, tabs, empty, say, dataTable, ranged, last } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions } from '../shell.js';
import { writer } from '../editor.js';

const STATE = { draft: 'Draft', sending: 'Sending', sent: 'Sent' };

function campaigns(d, item) {
  if (!d.campaigns.length) return [empty('Nothing sent from here yet.', 'Write the first one with the button at the top.')];
  return [dataTable({ rows: d.campaigns, noun: 'newsletters', free: true, mark: item && ((c) => c.id === item), search: (c) => c.subject, searchLabel: 'Search a subject',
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

// Writing one: three lines for the inbox, then the body in the block editor, then who gets it.
// A draft saves itself a moment after you stop typing, once it has a subject.
function compose(lists, c) {
  let id = c.id, auto, saving = false, again = false;
  const draft = !c.state || c.state === 'draft';
  const f = { subject: input({ value: c.subject || '', maxlength: 150, placeholder: 'What the email is about' }), preheader: input({ value: c.preheader || '', maxlength: 200, placeholder: 'One line that makes them open it' }), heading: input({ value: c.heading || '', maxlength: 120, placeholder: 'Same as the subject when left empty' }),
    topic: pick(lists.topics.map((t) => [t, 'People who get: ' + t]), c.topic || 'product'), segment: pick([['', 'Any label'], ...lists.segments.map((g) => [g, 'Only label: ' + g])], c.segment || '') };
  const who = h('span', { class: 'muted grow' });
  const values = (md = w.value()) => ({ ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])), body: md, buttonLabel: '', buttonUrl: '' });
  const look = async (md) => { const p = await api('campaign-preview', values(md)); who.textContent = `${num(p.audience)} people would get this.`; send.setLabel(`Send to ${num(p.audience)} people`); return p.html; };
  // a newsletter saved before buttons were blocks kept its one button beside the words: it becomes a block at the end
  const w = writer({ kind: 'email', value: (c.body || '') + (c.buttonLabel && c.buttonUrl ? `\n\n[**${String(c.buttonLabel).replace(/[\[\]*]/g, '')}**](${c.buttonUrl})` : ''), preview: look, onChange: () => touch() });
  const check = () => { const p = w.problems(); if (p.length) throw new Error(p[0]); if (f.subject.value.trim().length < 3) { f.subject.focus(); throw new Error('Give the email a subject.'); } };
  const saveDraft = async () => { clearTimeout(auto); check(); const r = await api('campaign', { ...values(), id }); id = r.id; w.setState('saved', 'Saved as a draft.'); remove.hidden = false; return r; };
  const autosave = async () => {
    if (saving) { again = true; return; }
    if (f.subject.value.trim().length < 3) return w.setState('dirty', 'Give it a subject and it saves by itself.');
    if (w.problems().length) return w.setState('dirty', w.problems()[0]);
    saving = true; again = false; w.setState('saving');
    try { id = (await api('campaign', { ...values(), id })).id; remove.hidden = false; if (!again) w.setState('saved', 'Saved as a draft at ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '.'); }
    catch (e) { if (e.message !== 'signed out') w.setState('dirty', e.message); }
    saving = false; if (again) touch();
  };
  function touch() { w.setState('dirty', draft ? 'Saving by itself in a moment.' : 'This one is being sent. It is not changed any more.'); clearTimeout(auto); if (draft) auto = setTimeout(autosave, 2500); }
  const send = confirm('Send', 'Really send it?', async (b, text) => {
    if (draft) await saveDraft();
    for (;;) { const r = await api('campaign-send', { id }); text.textContent = r.done ? 'Sent' : `Sending, ${num(r.left)} left`; if (r.done) { say(`Sent to ${num(r.sent)} people. ${num(r.failed)} failed.`); break; } }
    open('newsletter');
  }, 'stop', 'send');
  const remove = confirm('Delete draft', 'Delete it?', async () => { clearTimeout(auto); await api('campaign-remove', { id }); open('newsletter'); }, 'quiet', 'trash');
  remove.hidden = !(id && draft);
  Object.values(f).forEach((el) => el.addEventListener('input', () => { touch(); w.poke(); }));
  [f.topic, f.segment].forEach((el) => el.addEventListener('change', () => look().catch(() => {})));
  look().catch(() => {});
  w.setState(id ? 'saved' : 'dirty', id ? 'Nothing has changed since it was opened.' : 'Give it a subject and it saves by itself.');
  actions(button('Back to the list', '', () => { clearTimeout(auto); open('newsletter'); }, 'back'));
  paint([h('div', { class: 'doc' },
    h('form', { class: 'card inbox', onsubmit: (e) => e.preventDefault() }, h('h2', null, c.state === 'sending' ? 'Go on sending' : id ? 'Edit the newsletter' : 'Write a newsletter', pill(draft ? 'draft' : 'sending', draft ? 'Draft' : 'Sending')),
      h('div', { class: 'three' }, field('Subject', f.subject, 'What they see in the inbox.'), field('Preview line', f.preheader, 'Shown beside the subject in the inbox.'), field('Big line at the top', f.heading, 'The heading inside the email.'))),
    w.el,
    h('div', { class: 'savebar' }, h('div', { class: 'line' }, pick2('Who gets it', f.topic), pick2('Narrow it', f.segment)), who,
      remove, button('Send a test to me', '', async () => { await saveDraft(); await api('campaign-test', { id }); say('Test sent to your address.'); }), draft && button('Save draft', '', async () => { await saveDraft(); say('Draft saved.'); }), send))]);
}
const pick2 = (label, el) => { el.setAttribute('aria-label', label); el.title = label; return el; };

export default { id: 'newsletter', title: 'Newsletter', icon: 'newsletter', commands: [['Write a newsletter', 'Write a new one']], lede: 'Write one, send it, and see the list as numbers.', load: async ({ item } = {}) => {
  const [d, c] = await Promise.all([api('newsletter'), api('campaigns')]);
  actions(button('Write a new one', 'pri', () => compose(c, {}), 'plus'));
  const joined = ranged((n) => h('div', { class: 'two' }, card(`Joined per day, last ${n} days`, days(last(d.days, n), 'joined', 'joined')), card(`Left per day, last ${n} days`, days(last(d.days, n), 'left', 'left'))));
  return [
    h('div', { class: 'grid' }, tile(num(d.active), 'Active', 'users'), tile(num(d.unsubscribed), 'Unsubscribed'), tile(num(d.welcomed), 'Got the welcome email', 'send'), tile(num(d.notes), 'Notes in the guestbook', 'guestbook')),
    tabs([['Newsletters', () => campaigns(c, item)],
      ['The list in numbers', () => [h('div', { class: 'bar' }, h('span', { class: 'muted grow' }, 'Who joined and who left, day by day.'), joined.toggle), joined.box,
        h('div', { class: 'two' },
          card('What people chose to get', bars(d.topics.map((t) => [t.name, t.people]))),
          card('Where they signed up', bars(Object.entries(d.bySource).sort((a, b) => b[1] - a[1]))),
          card('Labels we put on users', bars(Object.entries(d.bySegment).sort((a, b) => b[1] - a[1]))))]]], 'Newsletter'),
  ];
} };
