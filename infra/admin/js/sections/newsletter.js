// Newsletter: write one, choose who gets it, send yourself a test, then send it. What went out stays as
// the record: it can be copied to a new one or put in the archive, never changed or deleted.
import { h, num, when, card, tile, pill, chip, bars, days, button, confirm, input, pick, field, tabs, empty, say, dataTable, rangePick, range, later, drawer, facts, modal, meter, sure, icon, iconButton } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions } from '../shell.js';
import { writer } from '../editor.js';

const STATE = { draft: 'Draft', sending: 'Stopped part way', sent: 'Sent' };
const people = (n) => (n === 1 ? 'one person' : `${num(n)} people`);
const toChips = (c) => h('div', { class: 'chips' }, chip('gets: ' + c.topic), c.segment && chip('label: ' + c.segment), c.without && chip('not: ' + c.without), c.source && chip('from: ' + c.source));

// what is known about one that went out. Only what we counted ourselves, and what the email service says for that whole day.
function report(c) {
  const m = drawer('What we know about this newsletter');
  m.show(m.head, h('div', { class: 'who-head' }, h('b', { class: 'clip', title: c.subject }, c.subject), pill(c.state, STATE[c.state] || c.state)),
    later(() => api('campaign-report', { id: c.id }), ({ report: r }) => {
      const meant = r.audience ?? r.sent + r.failed, day = r.day;
      return [
        h('div', { class: 'grid two-up' }, tile(num(r.sent), 'Taken by the email service', 'check'), tile(num(r.failed), 'Refused at once', 'warn'), tile(num(r.left), 'Left the list after it', 'signout'), tile(r.audience == null ? 'not kept' : num(r.audience), 'Meant for', 'users')),
        meant ? [meter(r.sent / Math.max(1, meant) * 100), h('p', { class: 'muted' }, `${num(r.sent)} of ${num(meant)} were handed to the email service.` + (r.state === 'sending' ? ' It stopped part way: go on sending from the list.' : ''))] : null,
        facts([['To', toChips(c)], ['Test to yourself', r.testedAt ? when(r.testedAt) : 'None recorded'], ['Started', r.startedAt ? when(r.startedAt) : 'Not recorded for this one'], ['Finished', r.sentAt ? when(r.sentAt) : '']]),
        h('h3', null, 'The email service that day'),
        day ? [facts([['Sent', num(day.send)], ['Delivered', num(day.delivery)], ['Came back', num(day.bounce)], ['Marked as spam', num(day.complaint)]]),
          h('p', { class: 'muted' }, `These are for all email on ${r.sentDay}: this newsletter, welcome emails and answers together. The email service does not split them by newsletter.`)] : h('p', { class: 'muted' }, 'The numbers for that day could not be read.'),
        h('h3', null, 'What is not known'),
        h('p', { class: 'muted' }, 'Who opened it and who pressed a link. We do not track either. "Left the list after it" counts people who unsubscribed since, where this is still the last newsletter they got.')];
    }, 'Reading what was counted'),
    h('footer', null, h('span', { class: 'grow' }), button('Done', 'pri', () => m.close(true))));
}

function table(d, rows, item, archived) {
  const archive = (c, on) => async () => { await api('campaign-archive', { id: c.id, on }); say(on ? 'Archived. It is kept under Archive.' : 'Back on the list.', false, { label: 'Undo', run: async () => { await api('campaign-archive', { id: c.id, on: !on }); open('newsletter'); } }); open('newsletter'); };
  return dataTable({ rows, noun: archived ? 'archived' : 'newsletters', free: true, mark: item && ((c) => c.id === item), search: (c) => c.subject, searchLabel: 'Search a subject',
    filters: archived ? [] : [{ kind: 'seg', label: 'State', options: [['', 'All'], ['draft', 'Drafts'], ['sending', 'Stopped'], ['sent', 'Sent']], test: (c, v) => (c.state || 'draft') === v }],
    columns: [
      { label: 'Subject', sort: (c) => c.subject, cell: (c) => h('span', { class: 'clip wide', title: c.subject }, c.subject) },
      { label: 'State', sort: (c) => c.state, cell: (c) => pill(c.state, STATE[c.state] || c.state) },
      { label: 'To', cell: toChips },
      { label: 'Sent', cls: 'num', sort: (c) => c.sent || 0, cell: (c) => c.state === 'draft' ? '' : num(c.sent) },
      { label: 'Refused', cls: 'num', sort: (c) => c.failed || 0, cell: (c) => c.state === 'draft' ? '' : num(c.failed) },
      { label: 'When', cls: 'nw', sort: (c) => c.sentAt || c.updatedAt || '', cell: (c) => c.state === 'draft' ? 'saved ' + when(c.updatedAt) : when(c.sentAt) },
      { label: '', cls: 'acts', cell: (c) => [
        c.state === 'sent' ? button('Report', '', () => report(c), 'usage') : button(c.state === 'sending' ? 'Go on sending' : 'Edit', c.state === 'sending' ? 'pri' : '', () => compose(d, c), 'edit'),
        c.state === 'sending' && button('Report', 'quiet', () => report(c)),
        iconButton('Duplicate', 'copy', () => compose(d, { ...c, id: undefined, state: undefined, testedAt: undefined })),
        iconButton(archived ? 'Take out of the archive' : 'Archive', 'archive', archive(c, !archived))] },
    ] });
}
function campaigns(d, item) {
  const live = d.campaigns.filter((c) => c.archived !== true), old = d.campaigns.filter((c) => c.archived === true);
  if (!d.campaigns.length) return [empty('Nothing sent from here yet.', 'Write the first one with the button at the top.', button('Write a newsletter', 'pri', () => compose(d, {}), 'plus'))];
  const box = h('details', { class: 'card meta', ...(old.some((c) => c.id === item) ? { open: '' } : {}) }, h('summary', null, h('b', null, 'Archive'), h('span', { class: 'muted' }, `${num(old.length)} kept out of the way. They are still the record of what went out.`)));
  if (old.length) box.append(h('div', { class: 'meta-in' }, table(d, old, item, true)));
  return [live.length ? table(d, live, item, false) : empty('Everything is in the archive.', 'Write a new one, or take one out of the archive below.'), old.length ? box : null];
}

// Writing one: three lines for the inbox, then the body in the block editor, then who gets it.
// A draft saves itself a moment after you stop typing, once it has a subject.
function compose(lists, c) {
  let id = c.id, auto, saving = false, again = false, count = null, tested = c.testedAt || '', dirtySinceTest = false, turn = 0, timer;
  const draft = !c.state || c.state === 'draft';
  const f = { subject: input({ value: c.subject || '', maxlength: 150, placeholder: 'What the email is about' }), preheader: input({ value: c.preheader || '', maxlength: 200, placeholder: 'One line that makes them open it' }), heading: input({ value: c.heading || '', maxlength: 120, placeholder: 'Same as the subject when left empty' }),
    topic: pick(lists.topics.map((t) => [t, t]), c.topic || 'product'), segment: pick([['', 'Anyone'], ...lists.segments.map((g) => [g, g])], c.segment || ''),
    without: pick([['', 'Nobody left out'], ...lists.segments.map((g) => [g, g])], c.without || ''), source: pick([['', 'Anywhere'], ...(lists.sources || []).map((s) => [s, s])], c.source || '') };
  const values = (md = w.value()) => ({ ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])), body: md, buttonLabel: '', buttonUrl: '' });
  // the audience: counted again a moment after any of the four choices changes
  const big = h('b', { class: 'aud-n' }, '...'), of = h('span', { class: 'muted' }), bar = h('div');
  const tell = (a, active) => { count = a; big.textContent = num(a); of.textContent = active == null ? (a === 1 ? 'person would get this' : 'people would get this') : `of ${num(active)} active ${active === 1 ? 'person' : 'people'} would get this`; bar.textContent = ''; if (active != null) bar.append(meter(a / Math.max(1, active) * 100)); sendBtn.lastChild.textContent = draft ? `Send to ${people(a)}` : `Go on sending`; };
  const recount = () => { const mine = ++turn; clearTimeout(timer); big.textContent = '...'; timer = setTimeout(async () => { try { const r = await api('campaign-audience', values('')); if (mine === turn) tell(r.audience, r.active); } catch (e) { if (mine === turn && e.message !== 'signed out') { big.textContent = '?'; of.textContent = 'could not be counted just now'; } } }, 250); };
  const look = async (md) => (await api('campaign-preview', values(md))).html;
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
  function touch() { dirtySinceTest = true; w.setState('dirty', draft ? 'Saving by itself in a moment.' : 'This one is being sent. It is not changed any more.'); clearTimeout(auto); if (draft) auto = setTimeout(autosave, 2500); }
  const test = async () => { await saveDraft(); tested = (await api('campaign-test', { id })).testedAt || new Date().toISOString(); dirtySinceTest = false; say('Test sent to your address.'); };

  // Sending: a dialog that says what will happen, asks for a test first, then for the words to be typed.
  const sendNow = async () => {
    if (draft) await saveDraft();
    const fresh = await api('campaign-audience', values('')); tell(fresh.audience, fresh.active);
    if (draft && !count) throw new Error('Nobody would get this. Change who gets it.');
    const m = modal(draft ? 'Send this newsletter' : 'Go on sending', 'small'), word = `send ${count}`;
    const box = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: word, 'aria-label': `Type ${word} to send` }), state = h('div', { class: 'send-state', role: 'status' });
    const testLine = h('div', { class: 'test-line' });
    const go = button(draft ? `Send to ${people(count)}` : 'Go on sending', 'stop', async () => {
      box.disabled = true; cancel.disabled = true; let first = draft;
      for (;;) {
        const r = await api('campaign-send', { id, ...(first ? { expect: count } : {}) }); first = false;
        const total = r.sent + r.failed + r.left;
        state.textContent = ''; state.append(meter((r.sent + r.failed) / Math.max(1, total) * 100), h('p', { class: 'muted' }, r.done ? 'Done.' : `Sending. ${num(r.left)} left. Keep this page open.`));
        if (r.done) { m.close(true); say(`Sent to ${people(r.sent)}.` + (r.failed ? ` The email service refused ${num(r.failed)}.` : '')); open('newsletter'); return; }
      }
    }, 'send');
    const cancel = button('Cancel', 'quiet', () => m.close(null));
    const ready = () => { const ok = !draft || (tested && !dirtySinceTest); testLine.textContent = '';
      testLine.append(icon(ok ? 'check' : 'warn', 16), h('span', null, !draft ? 'Part of it has gone out already. This sends it to the people who have not got it yet.' : !tested ? 'Send yourself a test first, and read it in your inbox.' : dirtySinceTest ? 'The words changed since your test. Send yourself a new one.' : `You sent yourself a test ${when(tested)}.`),
        draft && button(tested && !dirtySinceTest ? 'Send another test' : 'Send a test to me', ok ? 'quiet sm' : 'sm pri', async () => { await test(); ready(); }));
      testLine.className = 'test-line' + (ok ? ' ok' : '');
      box.disabled = !ok; go.disabled = !ok || (draft && box.value.trim().toLowerCase() !== word); };
    box.addEventListener('input', ready);
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !go.disabled) { e.preventDefault(); go.click(); } });
    ready();
    await m.show(m.head,
      facts([['Subject', f.subject.value.trim()], ['To', `${people(count)}: everyone active who gets "${f.topic.value}"` + (f.segment.value ? `, with the label ${f.segment.value}` : '') + (f.without.value ? `, without the label ${f.without.value}` : '') + (f.source.value ? `, who joined from ${f.source.value}` : '')], ['From', 'admin@flexmywork.com']]),
      h('p', { class: 'muted' }, 'It goes out now and cannot be called back. Each person gets it once, with a link to unsubscribe.'),
      testLine,
      draft && field(['Type ', h('b', null, word), ' to send'], box),
      state, h('footer', null, h('span', { class: 'grow' }), cancel, go));
  };
  const sendBtn = button('Send', 'pri', sendNow, 'send');
  const remove = confirm('Delete draft', 'Delete it?', async () => { clearTimeout(auto); await api('campaign-remove', { id }); open('newsletter'); }, 'quiet', 'trash');
  remove.hidden = !(id && draft);
  ['subject', 'preheader', 'heading'].forEach((k) => f[k].addEventListener('input', () => { touch(); w.poke(); }));
  ['topic', 'segment', 'without', 'source'].forEach((k) => { f[k].disabled = !draft; f[k].addEventListener('change', () => { if (k === 'segment' && f.without.value === f.segment.value) f.without.value = ''; touch(); recount(); }); });
  recount();
  w.setState(id ? 'saved' : 'dirty', id ? 'Nothing has changed since it was opened.' : 'Give it a subject and it saves by itself.');
  actions(button('Back to the list', '', () => { clearTimeout(auto); open('newsletter'); }, 'back'));
  paint([h('div', { class: 'doc' },
    h('form', { class: 'card inbox', onsubmit: (e) => e.preventDefault() }, h('h2', null, c.state === 'sending' ? 'Go on sending' : id ? 'Edit the newsletter' : 'Write a newsletter', pill(draft ? 'draft' : 'sending', draft ? 'Draft' : 'Stopped part way')),
      h('div', { class: 'three' }, field('Subject', f.subject, 'What they see in the inbox.'), field('Preview line', f.preheader, 'Shown beside the subject in the inbox.'), field('Big line at the top', f.heading, 'The heading inside the email.'))),
    h('section', { class: 'card aud' }, h('h2', null, 'Who gets it'),
      h('div', { class: 'aud-grid' },
        h('div', { class: 'aud-pick' }, field('People who chose to get', f.topic, 'They picked this topic themselves.'), field('Only with the label', f.segment), field('Not with the label', f.without), field('Who joined from', f.source)),
        h('div', { class: 'aud-count', 'aria-live': 'polite' }, big, of, bar, h('small', { class: 'muted' }, draft ? 'Unsubscribed people never get it. Counted again each time you change a choice.' : 'This one has started. Who gets it is fixed.')))),
    w.el,
    h('div', { class: 'savebar' }, h('span', { class: 'muted grow' }, draft ? 'A test first, then the real one.' : 'Some people have it already. Go on to reach the rest.'),
      remove, draft && button('Send a test to me', '', test), draft && button('Save draft', '', async () => { await saveDraft(); say('Draft saved.'); }), sendBtn))]);
}

export default { id: 'newsletter', title: 'Newsletter', icon: 'newsletter', key: 'n', commands: [['Write a newsletter', 'Write a new one']], lede: 'Write one, send it, and see the list as numbers.', load: async ({ item } = {}) => {
  const [d, c] = await Promise.all([api('newsletter'), api('campaigns')]);
  c.sources = Object.keys(d.bySource || {}).filter((s) => /^[a-z0-9-]{1,30}$/.test(s)).sort();
  actions(button('Write a new one', 'pri', () => compose(c, {}), 'plus'));
  const numbers = () => {
    const box = h('div', { class: 'stack-y' });
    const show = (n) => { box.textContent = ''; box.append(later(() => (n === 30 ? Promise.resolve({ list: { days: d.days } }) : api('overview?days=' + n)), (o) => h('div', { class: 'two' }, card(`Joined per day, last ${n} days`, days(o.list.days, 'joined', 'joined')), card(`Left per day, last ${n} days`, days(o.list.days, 'left', 'left', true))))); };
    show(range.get());
    return [h('div', { class: 'bar' }, h('span', { class: 'muted grow' }, 'Who joined and who left, day by day.'), rangePick(show)), box,
      h('div', { class: 'two' },
        card('What people chose to get', bars(d.topics.map((t) => [t.name, t.people]))),
        card('Where they signed up', bars(Object.entries(d.bySource).sort((a, b) => b[1] - a[1]))),
        card('Labels we put on users', bars(Object.entries(d.bySegment).sort((a, b) => b[1] - a[1]))))];
  };
  return [
    h('div', { class: 'grid' }, tile(num(d.active), 'Active', 'users'), tile(num(d.unsubscribed), 'Unsubscribed'), tile(num(d.welcomed), 'Got the welcome email', 'send'), tile(num(d.notes), 'Notes in the guestbook', 'guestbook')),
    tabs([['Newsletters', () => campaigns(c, item)], ['The list in numbers', numbers]], 'Newsletter'),
  ];
} };
