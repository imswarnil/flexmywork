// Newsletter: write one on a page that looks like the email, choose who gets it, send yourself a test, then send it.
// What went out stays as the record: it can be copied to a new one or put in the archive, never changed or deleted.
// "Write to one person" uses the same page for one email to one person: letter({ email, name }), or #newsletter/to:<address>.
import { h, num, when, ago, card, stat, stats, pill, chip, bars, days, button, iconButton, field, tabs, empty, say, dataTable, rangePick, range, later, drawer, facts, modal, meter, sure, icon, fill, select, undo, tile, toggleRow, fail, input, seg } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions, crumb, full, leaving } from '../shell.js';
import { writer } from '../editor.js';
import { mailHead, themePanel } from '../mail.js';

const STATE = { draft: 'Draft', sending: 'Stopped part way', sent: 'Sent' };
const people = (n) => (n === 1 ? 'one person' : `${num(n)} people`);
const toChips = (c) => h('div', { class: 'chips' }, chip(c.topic || 'product', 'tag'), c.segment && chip('only ' + c.segment), c.without && chip('not ' + c.without), c.source && chip('from ' + c.source));
let lists = { topics: [], segments: [], sources: [], campaigns: [] };
const copyOf = (c) => ({ ...c, id: undefined, state: undefined, testedAt: undefined, archived: undefined });

// what is known about one that went out. Only what we counted ourselves, and what the email service says for that whole day.
function report(c) {
  const m = drawer('Report');
  m.show(m.head, h('div', { class: 'stack-y tight' }, h('h3', null, c.subject), h('div', { class: 'bar' }, pill(c.state, STATE[c.state] || c.state), h('span', { class: 'muted' }, when(c.sentAt)))),
    later(() => api('campaign-report', { id: c.id }), ({ report: r }) => {
      const meant = r.audience ?? r.sent + r.failed, day = r.day;
      return [
        h('div', { class: 'grid two-up' }, tile(num(r.sent), 'Handed over', 'check'), tile(num(r.failed), 'Refused at once', 'warn'), tile(num(r.left), 'Left the list after it', 'signout'), tile(r.audience == null ? 'not kept' : num(r.audience), 'Meant for', 'users')),
        meant ? h('div', { class: 'stack-y tight' }, meter(r.sent / Math.max(1, meant) * 100), h('p', { class: 'muted' }, `${num(r.sent)} of ${num(meant)} were handed to the email service.` + (r.state === 'sending' ? ' It stopped part way. Go on sending from the list.' : ''))) : null,
        facts([['To', toChips(c)], ['Test to yourself', r.testedAt ? when(r.testedAt) : 'None recorded'], ['Started', r.startedAt ? when(r.startedAt) : 'Not recorded'], ['Finished', r.sentAt ? when(r.sentAt) : '']]),
        h('h3', null, 'The email service that day'),
        day ? h('div', { class: 'stack-y tight' }, facts([['Sent', num(day.send)], ['Delivered', num(day.delivery)], ['Came back', num(day.bounce)], ['Marked as spam', num(day.complaint)]]),
          h('p', { class: 'muted' }, `For all email on ${r.sentDay}: this newsletter, welcome emails and answers together.`)) : h('p', { class: 'muted' }, 'The numbers for that day could not be read.'),
        h('p', { class: 'note-box' }, icon('shield', 16), h('span', null, 'We do not track who opened it or pressed a link.'))];
    }, 'Reading what was counted'),
    h('footer', null, h('span', { class: 'grow' }), button('Write a new one from this', '', () => { m.close(true); compose(lists, copyOf(c)); }, 'copy'), button('Done', 'pri', () => m.close(true))));
}

function table(d, rows, item) {
  const archive = async (c, on) => { await api('campaign-archive', { id: c.id, on }); undo(on ? 'Moved to the archive.' : 'Back on the list.', async () => { await api('campaign-archive', { id: c.id, on: !on }); open('newsletter'); }); open('newsletter'); };
  const go = (c) => (c.state === 'sent' ? report(c) : open('newsletter', c.id));
  return dataTable({ id: 'newsletters', rows, noun: 'newsletters', free: true, mark: item && ((c) => c.id === item), search: (c) => c.subject, searchLabel: 'Search a subject', onRow: go,
    filters: [{ kind: 'seg', label: 'State', options: [['', 'All'], ['draft', 'Drafts'], ['sending', 'Stopped'], ['sent', 'Sent'], ['archive', 'Archive']], test: (c, v) => (v === 'archive' ? c.archived === true : !c.archived && (c.state || 'draft') === v) }],
    none: ['Nothing here.', ''],
    columns: [
      { label: 'Subject', fixed: true, sort: (c) => c.subject, cell: (c) => h('div', { class: 'two-line' }, h('b', { class: 'clip wide', title: c.subject }, c.subject || 'No subject yet'), h('small', { class: 'clip wide' }, c.preheader || '')) },
      { label: 'State', sort: (c) => c.state, cell: (c) => h('div', { class: 'chips nowrap' }, pill(c.state, STATE[c.state] || c.state), c.archived && chip('Archived')) },
      { label: 'To', cell: toChips },
      { label: 'Sent', cls: 'num', sort: (c) => c.sent || 0, cell: (c) => c.state === 'draft' ? '' : num(c.sent) },
      { label: 'Refused', cls: 'num', off: true, sort: (c) => c.failed || 0, cell: (c) => c.state === 'draft' ? '' : num(c.failed) },
      { label: 'When', cls: 'nw', sort: (c) => c.sentAt || c.updatedAt || '', cell: (c) => h('span', { title: when(c.sentAt || c.updatedAt) }, (c.state === 'draft' ? 'saved ' : '') + ago(c.state === 'draft' ? c.updatedAt : c.sentAt)) },
    ],
    menu: (c) => [c.state === 'sent' ? { label: 'Report', icon: 'usage', run: () => report(c) } : { label: c.state === 'sending' ? 'Go on sending' : 'Edit', icon: 'edit', run: () => go(c) }, { label: 'Write a new one from this', icon: 'copy', run: () => compose(d, copyOf(c)) },
      { label: c.archived ? 'Take out of the archive' : 'Archive', icon: 'archive', run: () => archive(c, !c.archived) }, ...(c.state === 'draft' ? ['-', { label: 'Delete the draft', icon: 'trash', danger: true, run: async () => { if (!await sure({ title: 'Delete this draft?', text: 'It is gone for good.', go: 'Delete', kind: 'stop' })) return; await api('campaign-remove', { id: c.id }); open('newsletter'); } }] : [])] });
}

// Writing one. A draft saves itself a moment after the last change, once it has a subject.
function compose(d, c) {
  let id = c.id, count = null, tested = c.testedAt || '', dirtySinceTest = false, turn = 0, timer, theme = c.theme, w;
  const draft = !c.state || c.state === 'draft', a = { topic: c.topic || 'product', segment: c.segment || '', without: c.without || '', source: c.source || '' };
  const head = mailHead(c, () => { w.touch(); w.poke(); }, { headingHint: 'Big line at the top. The subject, when left empty.' });
  const values = (md = w.value()) => ({ ...head.get(), ...a, body: md, buttonLabel: '', buttonUrl: '', ...(theme ? { theme } : {}) });
  const n = h('b', { class: 'aud-n' }, '...'), of = h('span', { class: 'muted' }), bar = h('div');
  const tell = (x, active) => { count = x; n.textContent = num(x); of.textContent = active == null ? `${x === 1 ? 'person' : 'people'} would get this` : `of ${num(active)} active ${active === 1 ? 'person' : 'people'}`; fill(bar, active != null && meter(x / Math.max(1, active) * 100)); sendB.lastChild.textContent = draft ? `Send to ${num(x)}` : 'Go on sending'; };
  const recount = () => { const mine = ++turn; clearTimeout(timer); n.textContent = '...'; timer = setTimeout(async () => { try { const r = await api('campaign-audience', values('')); if (mine === turn) tell(r.audience, r.active); } catch (e) { if (mine === turn && e.message !== 'signed out') { n.textContent = '?'; of.textContent = 'could not be counted just now'; } } }, 250); };
  const choose = (k, options, label) => { const s = select(options, a[k], { label, wide: true, onPick: (v) => { a[k] = v; w.touch(); recount(); } }); if (!draft) s.querySelector('button').disabled = true; return s; };
  const who = () => [h('div', { class: 'aud-count', 'aria-live': 'polite' }, h('div', null, n, of), bar), field('People who chose', choose('topic', d.topics.map((t) => [t, t, 'tag']), 'Topic'), 'They picked this topic themselves.'),
    field('Only with the label', choose('segment', [['', 'Anyone'], ...d.segments.map((g) => [g, g])], 'Label')), field('Not with the label', choose('without', [['', 'Nobody left out'], ...d.segments.map((g) => [g, g])], 'Without')), field('Who joined from', choose('source', [['', 'Anywhere'], ...(d.sources || []).map((s) => [s, s])], 'Source')),
    h('p', { class: 'muted small' }, draft ? 'People who unsubscribed never get it.' : 'This one has started. Who gets it is fixed.')];
  const check = () => { const no = head.need(); if (no) { head.focus(); throw new Error(no); } const p = w.problems(); if (p.length) throw new Error(p[0]); if (!w.value().trim()) { w.focus(); throw new Error('Write something first.'); } };
  const store = async () => { const made = !id; id = (await api('campaign', { ...values(), id })).id; if (made && w.el.isConnected) history.replaceState(null, '', '#newsletter/' + encodeURIComponent(id)); };
  const saveNow = async () => { check(); await w.flush(); await store(); w.setState('saved', 'Saved as a draft.'); };
  const test = async () => { await saveNow(); tested = (await api('campaign-test', { id })).testedAt || new Date().toISOString(); dirtySinceTest = false; say('Test sent to your address.'); };

  // Sending: a dialog that says what will happen, asks for a test first, then for the words to be typed.
  const sendNow = async () => {
    if (draft) await saveNow();
    const fresh = await api('campaign-audience', values('')); tell(fresh.audience, fresh.active);
    if (draft && !count) { w.show('own0'); throw new Error('Nobody would get this. Change who gets it.'); }
    const m = modal(draft ? 'Send this newsletter' : 'Go on sending', 'small'), word = `send ${count}`;
    const box = input({ autocomplete: 'off', spellcheck: 'false', placeholder: word, 'aria-label': `Type ${word} to send` }), state = h('div', { class: 'stack-y tight', role: 'status' }), line = h('div');
    const go = button(draft ? `Send to ${people(count)}` : 'Go on sending', 'accent', async () => {
      box.disabled = true; cancel.disabled = true; let first = draft;
      for (;;) {
        const r = await api('campaign-send', { id, ...(first ? { expect: count } : {}) }); first = false;
        const total = r.sent + r.failed + r.left;
        fill(state, meter((r.sent + r.failed) / Math.max(1, total) * 100), h('p', { class: 'muted' }, r.done ? 'Done.' : `Sending. ${num(r.left)} left. Keep this page open.`));
        if (r.done) { m.close(true); w.stop(); leaving(null); say(`Sent to ${people(r.sent)}.` + (r.failed ? ` The email service refused ${num(r.failed)}.` : '')); open('newsletter'); return; }
      }
    }, 'send');
    const cancel = button('Cancel', 'quiet', () => m.close(null));
    const ready = () => { const ok = !draft || (tested && !dirtySinceTest);
      fill(line, h('div', { class: 'note-box' + (ok ? ' good' : '') }, icon(ok ? 'ok' : 'warn', 17), h('span', { class: 'grow' }, !draft ? 'Part of it has gone out. This sends it to the people who have not got it yet.' : !tested ? 'Send yourself a test first, and read it in your inbox.' : dirtySinceTest ? 'The words changed since your test. Send yourself a new one.' : `You sent yourself a test ${ago(tested)}.`),
        draft && button(ok ? 'Another test' : 'Send me a test', ok ? 'quiet sm' : 'sm pri', async () => { await test(); ready(); })));
      box.disabled = !ok; go.disabled = !ok || (draft && box.value.trim().toLowerCase() !== word); };
    box.addEventListener('input', ready); box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !go.disabled) { e.preventDefault(); go.click(); } }); ready();
    await m.show(m.head, facts([['Subject', h('b', null, head.get().subject)], ['To', `${people(count)}: active, and chose "${a.topic}"` + (a.segment ? `, with the label ${a.segment}` : '') + (a.without ? `, without the label ${a.without}` : '') + (a.source ? `, who joined from ${a.source}` : '')], ['From', 'admin@flexmywork.com']]),
      line, draft && field(`Type "${word}" to send`, box, 'It goes out now and cannot be called back.'), state, h('footer', null, h('span', { class: 'grow' }), cancel, go));
  };
  const sendB = button('Send', 'pri', sendNow, 'send');
  // one saved before buttons were blocks kept its one button beside the words: it becomes a block at the end
  const body = (c.body || '') + (c.buttonLabel && c.buttonUrl ? `\n\n[**${String(c.buttonLabel).replace(/[\[\]*]/g, '')}**](${c.buttonUrl})` : '');
  w = writer({ kind: 'email', full: true, stored: !!c.id, value: body, theme, top: head.top, head: head.head, placeholder: 'Write the email, or press / for blocks',
    preview: async (md) => (await api('campaign-preview', values(md))).html, onChange: () => { dirtySinceTest = true; },
    save: draft ? async () => { const no = head.need() || w.problems(true)[0] || (w.value().trim() ? '' : 'Write something and it saves by itself.'); if (no) return no; await store(); } : null,
    aside: [['Audience', 'users', who], ['Look', 'palette', () => themePanel(theme, (t) => { theme = t; w.setTheme(t); w.touch(); w.poke(); })]],
    bar: { left: [iconButton('Back to the newsletters', 'back', () => open('newsletter'))], right: [draft && button('Test to me', '', test, 'mail'), sendB] } });
  if (!draft) w.setState('saved', 'Some people have it already, so the words are not saved any more.');
  recount(); full(true); crumb(c.subject || 'New newsletter'); leaving(() => { const ok = !w.dirty(); if (ok) w.stop(); return ok; });
  paint([w.el]); w.show('own0'); if (!c.subject) head.focus();
}

/** One email to one person, on the same page. person: { email, name }. back: where Back goes. */
export async function letter({ email, name = '' }, { subject = '', body = '', template = '', back = () => open('newsletter') } = {}) {
  let tpl = template, personal = false, w, custom = [], look = 'letter';
  const head = mailHead({ subject }, () => { w.touch(); w.poke(); }, { heading: false, preheader: false, to: name ? `${name}, ${email}` : email });
  try { custom = (await api('templates')).custom?.filter((t) => !t.archived && ['one-to-one', 'newsletter'].includes(t.kind)) || []; } catch { /* without templates */ }
  const values = (md = w.value()) => ({ email, subject: head.get().subject, body: md, look, ...(tpl ? { template: tpl } : {}) }), warn = h('div', { class: 'warn-slot' });
  const check = () => { const no = head.need(); if (no) { head.focus(); throw new Error(no); } const p = w.problems(); if (p.length) throw new Error(p[0]); if (!w.value().trim()) { w.focus(); throw new Error('Write something first.'); } };
  const send = async () => { check(); if (!await sure({ title: `Send to ${name || email}?`, text: 'It goes out now, from admin@flexmywork.com. Their answer comes to that mailbox.', go: 'Send it' })) return; const r = await api('person-email', { ...values(), ...(personal ? { personal: true } : {}) }); w.stop(); w.setState('saved'); leaving(null); say(`Sent to ${name || email}. You can send ${num(r.left)} more today.`); back(); };
  const shown = async (md) => { const r = await api('person-email-preview', values(md)); fill(warn, r.warning && h('p', { class: 'alert' }, icon('warn', 16), h('span', null, r.warning))); return r.html; };
  w = writer({ kind: 'email', full: true, value: body, theme: custom.find((t) => t.id === tpl)?.theme, top: head.top, tokens: ['{first}', '{name}', '{me}'], preview: shown, placeholder: `Hello ${name.split(' ')[0] || 'there'},`, onChange: () => w?.setState('dirty', 'Kept only on this page until you send it.'),
    aside: [['Letter', 'mail', () => [warn, field('How it looks', seg([['letter', 'From you', 'edit'], ['designed', 'With our logo', 'palette']], look, (v) => { look = v; w.poke(); }, 'How it looks'), 'From you: a plain letter, signed with your name.'), custom.length ? field('Template', select([['', 'None: just the words', 'mail'], ...custom.map((t) => [t.id, t.name, 'templates'])], tpl, { label: 'Template', wide: true, onPick: (v) => { tpl = v; const t = custom.find((x) => x.id === v); if (t?.kind === 'newsletter') look = 'designed'; w.setTheme(t?.theme); if (t && !w.value().trim()) { w.set(t.body); if (!head.get().subject) head.set({ subject: t.subject }); } w.poke(); } }), 'Its look, and its words when the page is empty.') : null,
      toggleRow({ title: 'A real answer to them', text: 'Only then can it go to a person who unsubscribed.', on: false, run: (v) => { personal = v; } }), h('p', { class: 'muted small' }, 'You can send 50 of these a day. We keep the time and the subject on their page.')]]],
    bar: { left: [iconButton('Back', 'back', back)], right: [button('Test to me', '', async () => { check(); await api('person-email', { ...values(), test: true }); say('Test sent to your address.'); }, 'mail'), button('Send', 'pri', send, 'send')] } });
  full(true); crumb(`To ${name || email}`); leaving(() => { const ok = !w.dirty(); if (ok) w.stop(); return ok; }); paint([w.el]); w.show('own0'); shown('').catch(() => {}); if (!subject) head.focus();
}
/** Asks who, then opens the letter. */
async function pickPerson() {
  const m = modal('Write to one person', 'small'), q = h('input', { type: 'search', placeholder: 'A name or an address', 'aria-label': 'Who' }), list = h('div', { class: 'pick-people' });
  const { people: all } = await api('people');
  const draw = () => { const v = q.value.toLowerCase().trim(), hit = all.filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(v)).slice(0, 40); fill(list, hit.length ? hit.map((p) => h('button', { type: 'button', class: 'rl', onclick: () => m.close(p) }, h('div', { class: 'rl-main' }, h('b', null, p.name || p.email), h('small', null, p.name ? p.email : '')), p.status === 'unsubscribed' && pill('off', 'Unsubscribed'))) : h('p', { class: 'muted' }, 'Nobody by that name.')); };
  q.addEventListener('input', draw); draw();
  const p = await m.show(m.head, h('span', { class: 'search' }, icon('search', 15), q), list); if (p?.email) await letter(p);
}

export default { commands: [['Write a newsletter', 'Write one', 'edit'], ['Write to one person', 'Write to one person', 'user']], lede: 'Write to everyone who chose to hear from us, or to one person.', load: async ({ item } = {}) => {
  if (item?.startsWith('to:')) { setTimeout(() => letter({ email: item.slice(3) }).catch(fail)); return []; }
  const [d, c] = await Promise.all([api('newsletter'), api('campaigns')]);
  c.sources = Object.keys(d.bySource || {}).filter((s) => /^[a-z0-9-]{1,30}$/.test(s)).sort(); lists = c;
  if (item) { const one = c.campaigns.find((x) => x.id === item); if (one && one.state !== 'sent') { setTimeout(() => compose(c, one)); return []; } if (one) setTimeout(() => report(one)); }
  actions(button('Write to one person', '', () => pickPerson(), 'user'), button('Write one', 'pri', () => compose(c, {}), 'plus'));
  const numbers = () => {
    const box = h('div', { class: 'stack-y' });
    const show = (n) => { fill(box, later(() => (n === 30 ? Promise.resolve({ list: { days: d.days } }) : api('overview?days=' + n)), (o) => h('div', { class: 'two' }, card(`Joined, last ${n} days`, days(o.list.days, 'joined', 'joined')), card(`Left, last ${n} days`, days(o.list.days, 'left', 'left', true))))); };
    show(range.get());
    const top = (o) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]);
    return [h('div', { class: 'bar' }, h('span', { class: 'muted grow' }, 'Who joined and who left, day by day.'), rangePick(show)), box,
      h('div', { class: 'three' }, card('What people chose to get', bars(d.topics.map((t) => [t.name, t.people]))), card('Where they signed up', bars(top(d.bySource))), card('Labels we gave them', bars(top(d.bySegment))))];
  };
  return [stats([stat({ value: num(d.active), label: 'Active', icon: 'users' }), stat({ value: num(d.unsubscribed), label: 'Unsubscribed', icon: 'signout' }), stat({ value: num(d.welcomed), label: 'Got the welcome email', icon: 'mail' }), stat({ value: num(c.campaigns.filter((x) => x.state === 'sent').length), label: 'Newsletters sent', icon: 'send' })]),
    tabs([['Newsletters', () => (c.campaigns.length ? [table(c, c.campaigns, item)] : [empty('Nothing written yet.', 'The first one is a good place to say hello.', button('Write one', 'pri', () => compose(c, {}), 'plus'))]), 'newsletter'], ['The list in numbers', numbers, 'usage']], 'Newsletter')];
} };
