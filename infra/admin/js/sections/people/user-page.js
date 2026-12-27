// One user as a whole page: who they are, how they came to us, what we sent, what they asked, their account,
// everything that happened, and the forms to change it. Reads one call, `person-read`.
import { h, icon, num, fill, when, day, ago, pill, chips, button, iconButton, menuButton, select, multi, stat, stats, panel, detail, facts, tabs, timeline, empty, sure, say, field, input, area, grows, tagInput, toggleRow, seg, rowList, copy, oops, plural } from '../../ui.js';
import { api } from '../../api.js';
import { open, crumb, leaving } from '../../shell.js';
import { STAGES, ACCOUNT, stagePill, planPill, place, deviceLine, face, nameOf, sourceName, pageName, titleCase, visitCard, letter, showEmail, invited, row, learnActions } from './bits.js';
import { actionsFor, disable, enable, removeAccount } from './user-actions.js';

const TABS = ['overview', 'journey', 'emails', 'cases', 'account', 'timeline', 'edit'];
let startTab = '';
/** The tab the next opened user starts on; empty means the first. */
export const goTab = (tab) => { startTab = tab || ''; };
let lists = null;   // topics, labels, tags in use, and the saved one-to-one templates: read once
const readLists = async () => (lists ||= Promise.all([api('people').then((d) => ({ topics: d.topics || [], segments: d.segments || [], tags: d.tags || [] })), api('templates').then((d) => (d.custom || []).filter((t) => t.kind === 'one-to-one' && !t.archived), () => [])]).then(([a, templates]) => ({ ...a, templates })).catch((e) => { lists = null; throw e; }));

const KIND = { joined: 'plus', account: 'accounts', seen: 'app', email: 'mail', case: 'cases', caseClosed: 'ok', note: 'guestbook', score: 'trophy', journey: 'journeys', left: 'signout', visit: 'visit' };
const TONE = { joined: 'good', account: 'good', case: 'warm', left: 'bad' };
const events = (list, go) => timeline(list.map((x) => ({ at: x.at, icon: KIND[x.kind] || 'activity', title: x.text, text: x.detail, tone: TONE[x.kind], go: x.id && (x.kind === 'case' || x.kind === 'caseClosed') ? () => open('cases', x.id) : x.kind === 'journey' && x.id ? () => open('journeys', x.id) : x.kind === 'visit' ? () => go('journey') : null })));

export async function userPage(email, order = []) {
  const d = await api('person-read', { email }), p = d.person, name = nameOf(p);
  const tab = startTab; startTab = '';
  crumb(name, { lede: p.name ? p.email : STAGES[p.stage]?.[3] || '' });
  const again = (t) => { goTab(typeof t === 'string' ? t : TABS[at]); return open('users', email); }, gone = () => open('users');
  const i = order.indexOf(email), to = (n) => { goTab(TABS[at]); return open('users', order[n]); };
  let at = Math.max(0, TABS.indexOf(tab)), dirty = '';
  leaving(() => !dirty);
  const keep = (text) => { dirty = text; };
  const visits = d.visits || [], cases = d.cases || [], openCases = cases.filter((c) => c.status === 'new').length, line = d.timeline || [];

  // ---- the head ----
  const go = (id) => { box.show(TABS.indexOf(id || 'overview')); };
  const head = h('header', { class: 'up-head' },
    h('div', { class: 'up-nav' }, button('All users', 'quiet sm', () => open('users'), 'back'), h('span', { class: 'grow' }), order.length > 1 && i >= 0 && h('span', { class: 'muted' }, `${num(i + 1)} of ${num(order.length)}`),
      i > 0 && iconButton('The user before', 'left', () => to(i - 1), 'quiet sm'), i >= 0 && i < order.length - 1 && iconButton('The next user', 'right', () => to(i + 1), 'quiet sm')),
    h('div', { class: 'up-who' }, face(p, 60), h('div', { class: 'up-name' }, h('h1', null, name), h('p', null, h('span', { class: 'cut' }, p.email), iconButton('Copy the address', 'copy', () => copy(p.email, 'Address'), 'quiet sm')),
      h('div', { class: 'chips' }, stagePill(p.stage), p.plan !== 'free' && planPill(p.plan), p.group && pill('plain', titleCase(p.group)), p.you && pill('plain', 'You'), p.power && pill('info', 'Most active'), openCases > 0 && pill('high', plural(openCases, 'open case')), p.account === 'disabled' && pill('off', 'Account disabled'))),
    h('div', { class: 'up-acts' }, button('Write an email', 'pri', () => go('emails'), 'mail'), !p.account ? button('Invite', '', async () => { if (await invited(p.email)) again(); }, 'send') : p.account === 'invited' && button('Invite again', '', () => invited(p.email, true), 'send'),
      menuButton('More actions', () => actionsFor(p, { go, again: () => again(), gone }).filter((x) => x === '-' || !['Open', 'Write an email', 'Invite to the app', 'Send the invitation again'].includes(x.label)), { icon: 'more', only: true, kind: '', side: 'end' }))));

  // ---- overview ----
  const overview = () => {
    const used = new Set(p.seenDays || []), cells = Array.from({ length: 60 }, (_, n) => new Date(Date.now() - (59 - n) * 86400000).toISOString().slice(0, 10));
    const note = grows(area({ rows: 4, maxlength: 2000, placeholder: 'Only you see this. For example: met at the meetup, wants a team plan.', 'aria-label': 'Your note' }, p.note_owner || '')), noteState = h('span', { class: 'muted' });
    const saveNote = button('Save note', 'sm', async () => { await api('person', { email, note_owner: note.value }); p.note_owner = note.value; saveNote.hidden = true; keep(''); noteState.textContent = 'Saved.'; }, 'check'); saveNote.hidden = true;
    note.addEventListener('input', () => { saveNote.hidden = note.value === (p.note_owner || ''); noteState.textContent = ''; keep(saveNote.hidden ? '' : 'Your note about this person is not saved yet.'); });
    let was = [...(p.tags || [])];
    const tags = tagInput(was, { suggest: [], label: 'Tags', onChange: async (next) => { const before = was; was = next; try { await api('person', { email, tags: next }); p.tags = next; } catch (e) { was = before; tags.value = before; say(e.message, true); } } });
    return detail({ main: [
      stats([stat({ value: num(p.opens), label: 'Days in the app', icon: 'app', hint: p.lastSeenAt ? `last ${ago(p.lastSeenAt)}` : 'never opened' }), stat({ value: num(p.entries), label: 'Entries saved', icon: 'edit', hint: 'a number only' }), stat({ value: num(p.sent), label: 'Emails sent', icon: 'mail', go: () => go('emails'), hint: p.lastSentAt ? `last ${ago(p.lastSentAt)}` : 'none yet' }), stat({ value: cases.length, label: 'Cases', icon: 'cases', go: () => go('cases'), hint: openCases ? `${num(openCases)} open` : 'none open' })]),
      p.account && panel({ title: 'Days they used the app', text: used.size ? `${plural(used.size, 'day')} of the last 60` : 'Not in the last 60 days', icon: 'calendar' }, h('div', { class: 'up-days', role: 'img', 'aria-label': `${used.size} of the last 60 days` }, cells.map((c) => h('i', { class: used.has(c) ? 'on' : '', 'data-tip': day(c) + (used.has(c) ? ': opened' : '') }))), h('div', { class: 'chart-x', 'aria-hidden': 'true' }, h('span', null, day(cells[0])), h('span', null, 'Today'))),
      panel({ title: 'About them', icon: 'person' }, facts([['Stage', h('span', null, stagePill(p.stage), h('small', { class: 'sub-line' }, STAGES[p.stage]?.[3]))], ['What they do', p.headline], ['They say they live in', p.place], ['Last known place', p.country && place(p)], ['Device', p.device && deviceLine(p.device)],
        ['First came from', p.firstFrom && `${sourceName(p.firstFrom)}${p.firstPage ? `, to the page ${pageName(p.firstPage)}` : ''}`], ['Joined', p.joined ? `${day(p.joined)}, from ${sourceName(p.source)}` : sourceName(p.source)], ['Agreed to email', p.agreedAt && when(p.agreedAt)], ['Left', p.leftAt && when(p.leftAt)],
        ['Guestbook note', p.note && h('div', { class: 'up-note' }, h('p', { class: 'quote' }, p.note.message), p.note.gif && h('img', { src: p.note.gif, alt: 'The GIF with their note', loading: 'lazy' }), h('button', { type: 'button', class: 'link', onclick: () => open('guestbook') }, 'Open the guestbook'))],
        ['Typing game', p.score && `${num(p.score.score)} points${p.score.wpm ? `, ${num(p.score.wpm)} words a minute` : ''}`]])),
      panel({ title: 'Latest', icon: 'history', actions: line.length > 6 ? button('Everything', 'quiet sm', () => go('timeline')) : [] }, events(line.slice(0, 6), go)),
    ], side: [
      panel({ title: 'My note', icon: 'note' }, note, h('div', { class: 'bar' }, saveNote, noteState)),
      panel({ title: 'Tags', icon: 'tag', text: 'Press Enter to add one. Saved at once.' }, tags),
      panel({ title: 'What they get', icon: 'newsletter', actions: button('Change', 'quiet sm', () => go('edit')) }, p.status === 'active' ? chips((p.topics || []).map(titleCase)) : h('p', { class: 'muted' }, p.status === 'unsubscribed' ? 'Nothing. They unsubscribed.' : 'Nothing. They never joined the list.'), (p.segments || []).length ? h('div', null, h('p', { class: 'muted pp-gap' }, 'Labels'), chips(p.segments.map(titleCase))) : null),
      (d.journeys || []).length ? panel({ title: 'Email journeys', icon: 'journeys' }, d.journeys.map((j) => h('div', { class: 'up-jr' }, h('button', { type: 'button', class: 'link', onclick: () => open('journeys', j.id) }, j.name), pill(j.state === 'going' ? 'building' : 'plain', j.state === 'going' ? 'Going on' : titleCase(j.state)), h('small', { class: 'muted' }, j.state === 'going' && j.dueAt ? `Next step ${when(j.dueAt)}` : `Last step ${ago(j.at)}`)))) : null,
      p.chat && panel({ title: 'Chat in the app', icon: 'chat' }, h('p', { class: 'muted' }, `${plural(p.chat.count, 'message')}, last ${ago(p.chat.lastAt)}. ${p.chat.unread ? 'You have not read the last one.' : ''}`), button('Open the chat', '', () => open('support', p.accountId), 'chat')),
    ].filter(Boolean) });
  };

  // ---- journey ----
  const journey = () => (visits.length ? [h('p', { class: 'note-box' }, icon('shield', 17), 'We only have these visits because this person pressed Allow. They are kept for 90 days.'), h('div', { class: 'card jr-list' }, visits.map((v) => visitCard(v)))]
    : [empty('No visits to show.', p.hasVisits ? 'They allowed it once, and those visits are older than 90 days, so they are gone.' : 'This person never pressed Allow, or did it in another browser. Without that we count visits as numbers and never know who it was.', null, 'route')]);

  // ---- emails ----
  const emails = () => {
    const sent = line.filter((x) => x.kind === 'email'), left = h('span', { class: 'muted' });
    const subject = input({ maxlength: 150, placeholder: 'What the email is about' }), sf = field('Subject', subject), body = letter({ tokens: ['{first}', '{name}', '{me}'], onChange: () => keep('The email you are writing is not sent yet.') });
    const personal = p.status !== 'active' && toggleRow({ title: 'This is a personal answer', icon: 'lock', on: p.status !== 'unsubscribed', text: p.status === 'unsubscribed' ? 'They unsubscribed. Only a real one-to-one answer may go out, never news or an offer.' : 'They never joined the list. Write only to answer them or about their account.' });
    let template = '', look = 'letter';
    const looks = seg([['letter', 'A letter from you', 'edit'], ['designed', 'With our logo', 'palette']], look, (v) => { look = v; }, 'How it looks');
    const pickBox = h('span'), args = () => ({ email, subject: subject.value.trim(), body: body.value(), look, ...(template ? { template } : {}) });
    const ready = () => { if (!subject.value.trim()) { sf.error('Give the email a subject.'); throw new Error('Give the email a subject.'); } body.check(); };
    readLists().then(({ templates }) => { if (!templates.length) return; fill(pickBox, select([['', 'No template', 'mail'], ...templates.map((t) => [t.id, t.name, 'templates', t.subject])], '', { label: 'Template', icon: 'templates', onPick: async (id) => {
      const t = templates.find((x) => x.id === id), had = body.value().trim() || subject.value.trim(); template = id; if (!t) return;
      if (had && !(await sure({ title: 'Use this template', go: 'Replace my words', text: ['The template\'s words take the place of what you wrote here.'] }))) return;
      subject.value = t.subject || ''; body.put(t.body || ''); body.focus();
    } })); }, () => {});
    const send = async (test) => {
      ready();
      if (!test && !(await sure({ title: `Send to ${name}`, go: 'Send now', text: [`"${subject.value.trim()}" goes to ${p.email} from admin@flexmywork.com${look === 'letter' ? ', with your name as the sender' : ''}.`, 'What they answer comes to that mailbox.'] }))) return;
      const r = await api('person-email', { ...args(), ...(test ? { test: true } : {}), ...(personal && personal.toggle.value ? { personal: true } : {}) });
      if (test) return say('Sent to you only. Look in your mailbox.');
      keep(''); say(`Sent to ${name}.` + (r.left != null ? ` You can send ${num(r.left)} more today.` : '')); again('emails');
    };
    return [detail({ main: [panel({ title: 'Write an email', text: `To ${p.name ? `${p.name}, ` : ''}${p.email}`, icon: 'mail', actions: pickBox }, h('div', { class: 'up-look' }, looks, h('small', { class: 'muted' }, 'A letter is plain, and signed with the name under Email settings.')), sf, body.el, personal,
      h('div', { class: 'bar' }, button('Send', 'pri', () => send(false), 'send'), button('Preview', '', async () => { ready(); await showEmail(() => api('person-email-preview', args())); }, 'eye'), button('Send a test to me', 'quiet', () => send(true)), left))],
    side: [panel({ title: 'What we sent', icon: 'history', text: p.sent ? plural(p.sent, 'email') : 'Nothing yet' }, p.welcomeAt && h('p', { class: 'muted' }, `Welcome email: ${when(p.welcomeAt)}`), sent.length ? events(sent, go) : h('p', { class: 'muted' }, 'No email is on record for this person.')),
      h('p', { class: 'muted pp-note' }, 'Newsletters are kept as a count and the name of the last one. Emails written here are kept with their time and subject.')] })];
  };

  // ---- cases ----
  const caseList = () => (cases.length ? [rowList(cases.map((c) => ({ icon: c.status === 'new' ? 'inbox' : 'ok', title: `${c.ref} ${titleCase(c.category)}`, text: String(c.message || '').replace(/\s+/g, ' ').slice(0, 130), end: [c.priority === 'high' && c.status === 'new' && pill('high', 'High'), pill(c.status === 'new' ? 'new' : 'closed', c.status === 'new' ? 'Open' : 'Closed'), h('small', { class: 'muted' }, ago(c.createdAt))], go: () => open('cases', c.id) })))]
    : [empty('No cases.', 'They have not written to us through the contact form.', null, 'cases')]);

  // ---- account ----
  const account = () => (!p.account ? [empty('No account yet.', 'Invite them and they get a temporary password by email.', button('Invite to the app', 'pri', async () => { if (await invited(p.email)) again('account'); }, 'send'), 'accounts')]
    : [row(panel({ title: 'Sign-in', icon: 'lock', text: ACCOUNT[p.account] || p.account }, facts([['State', pill({ confirmed: 'on', invited: 'waiting', disabled: 'off' }[p.account], ACCOUNT[p.account])], ['Can open', p.group ? `This console and the app (${titleCase(p.group)})` : 'The app only'], ['First opened the app', p.accountAt && when(p.accountAt)], ['Last seen', p.lastSeenAt ? `${when(p.lastSeenAt)} (${ago(p.lastSeenAt)})` : 'Never'], ['Plan', planPill(p.plan)]]),
      p.locked || p.you ? h('p', { class: 'note-box' }, icon('lock', 17), p.you ? 'This is you. Your own account cannot be changed from here.' : 'An owner account is kept safe. It cannot be disabled or removed from here.')
        : h('div', { class: 'bar' }, p.account === 'invited' && button('Send the invitation again', '', () => invited(p.email, true), 'send'), p.account === 'disabled' ? button('Enable', '', () => enable(p, () => again('account')), 'power') : button('Disable', '', () => disable(p, () => again('account')), 'power'), button('Remove the account', 'stop', () => removeAccount(p, () => again('account')), 'trash'))),
    panel({ title: 'Use of the app', icon: 'app', text: 'Numbers only. We never see what they write.' }, facts([['Days opened', num(p.opens)], ['Entries saved', num(p.entries)], ['Days in the last 30', num((p.seenDays || []).filter((x) => Date.now() - new Date(x).getTime() < 30 * 86400000).length)], ['Most active', p.power ? 'Yes: 8 or more of the last 30 days' : 'No']])))]);

  // ---- edit ----
  const edit = () => {
    const box2 = h('div', { class: 'stack-y' });
    fill(box2, h('p', { class: 'muted' }, 'Reading the choices'));
    readLists().then((l) => {
      const nm = input({ value: p.name || '', maxlength: 80, placeholder: 'Their name' }), plan = seg([['free', 'Free'], ['plus', 'Plus', 'premium'], ['premium', 'Pro', 'premium']], p.plan, (v) => { planV = v; mark(); }, 'Plan'); let planV = p.plan, statusV = p.status;
      const topics = multi(l.topics.map((t) => [t, titleCase(t)]), p.topics || [], { label: 'Topics', placeholder: 'Nothing chosen', onPick: () => mark() }), segments = multi(l.segments.map((t) => [t, titleCase(t)]), p.segments || [], { label: 'Labels', placeholder: 'No labels', onPick: () => mark() });
      const tags = tagInput(p.tags || [], { suggest: l.tags, onChange: () => mark() }), note = grows(area({ rows: 4, maxlength: 2000, placeholder: 'Only you see this.' }, p.note_owner || ''));
      const listRow = p.status === 'none' ? h('p', { class: 'note-box' }, icon('info', 17), 'They never joined the list, so we may not put them on it. They can join on the site.')
        : toggleRow({ title: 'Gets our newsletters', icon: 'newsletter', on: p.status === 'active', text: p.note && p.status === 'active' ? 'Turning this off also takes down their guestbook note.' : 'Turn it on again only when they asked for it.', run: (on) => { statusV = on ? 'active' : 'unsubscribed'; mark(); } });
      const save = button('Save changes', 'pri', async () => {
        const want = { name: nm.value.trim(), plan: planV, tags: tags.value, topics: topics.value, segments: segments.value, note_owner: note.value }, had = { name: p.name || '', plan: p.plan, tags: p.tags || [], topics: p.topics || [], segments: p.segments || [], note_owner: p.note_owner || '' };
        const body = Object.fromEntries(Object.entries(want).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(had[k]))); if (statusV !== p.status) body.status = statusV;
        if (p.status === 'none') { delete body.topics; delete body.segments; }
        if (!Object.keys(body).length) return say('Nothing was changed.');
        await api('person', { email, ...body }); keep(''); say('Saved.'); again('overview');
      }, 'check'), state = h('span', { class: 'muted grow' }, 'As it is saved now.');
      function mark() { state.textContent = 'Not saved yet.'; keep('What you changed about this person is not saved yet.'); }
      nm.addEventListener('input', mark); note.addEventListener('input', mark);
      fill(box2, row(panel({ title: 'Who they are', icon: 'person' }, field('Name', nm, p.nameBy === 'app' ? 'They typed this in the app. What you write here wins.' : 'Empty forgets the name.'), field('Plan', plan), field('Tags', tags, 'Enter or a comma adds one. 20 at most.'), field('My note', note)),
        panel({ title: 'What they get', icon: 'newsletter' }, listRow, p.status !== 'none' && field('Topics', topics, 'What they chose to get.'), p.status !== 'none' && field('Labels', segments, 'Set by us, for sending to a part of the list.'))),
      h('div', { class: 'savebar' }, state, button('Undo my changes', 'quiet', () => { keep(''); again('edit'); }), save));
    }, (e) => fill(box2, oops(e.message)));
    return box2;
  };

  learnActions((visits.flatMap((v) => v.steps || [])).filter((s) => s.type === 'action' && s.label).map((s) => ({ id: s.name, name: s.label })));
  const box = tabs([['Overview', overview, 'person'], ['Journey', journey, 'route', visits.length || null], ['Emails', emails, 'mail', p.sent || null], ['Cases', caseList, 'cases', cases.length || null], ['Account', account, 'accounts'], ['Timeline', () => h('div', { class: 'card' }, events(line, go)), 'history'], ['Edit', edit, 'edit']], 'About this person', { start: at, onShow: (n) => { at = n; } });
  return [head, box];
}
