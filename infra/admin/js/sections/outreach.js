// Outreach: people we would like to reach, one by one. We keep who they are, what was said and what comes next.
// We never send from here: a draft is copied, or opened in the owner's own mailbox.
import { h, icon, fill, day, shortDay, ago, plural, pill, button, menuButton, select, input, area, grows, field, facts, datePick, kanban, seg, panel, detail, timeline, modal, sure, say, copy, dataTable, empty, today, link } from '../ui.js';
import { api } from '../api.js';
import { open, actions, crumb, leaving } from '../shell.js';
import { face, goUser, time } from './people/bits.js';

const TONE = { found: '', contacted: 'info', replied: 'hot', trying: 'warm', customer: 'good', notnow: '', dnc: 'bad' };
const LOOK = { found: 'plain', contacted: 'planned', replied: 'building', trying: 'warm', customer: 'on', notnow: 'plain', dnc: 'off' };
const HOW = [['email', 'By email', 'mail'], ['linkedin', 'On LinkedIn', 'linkedin'], ['other', 'Another way', 'messages']];
const icOf = (what) => (/wrote|contact|email|linkedin/i.test(what) ? 'send' : /note/i.test(what) ? 'note' : /moved|stage/i.test(what) ? 'flat' : /added|found/i.test(what) ? 'plus' : 'activity');
const dnc = (l, go) => sure({ title: `Never contact ${l.name} again`, go: 'Do not contact', kind: 'stop', text: ['This is for good. The stage cannot change again, and we remember it even after the lead is deleted.', l.email && `If ${l.email} is on the newsletter list, they are unsubscribed too.`].filter(Boolean) }).then((yes) => (yes ? go() : null));

function playbook() {
  const part = (ic, title, lines) => h('section', null, h('h3', null, icon(ic, 16), title), h('ul', null, lines.map((t) => h('li', null, t))));
  const KEY = 'fmw-admin-playbook'; let shut = false; try { shut = localStorage.getItem(KEY) === 'shut'; } catch { /* open */ }
  return h('details', { class: 'card ot-book', ...(shut ? {} : { open: '' }), ontoggle: (e) => { try { localStorage.setItem(KEY, e.target.open ? 'open' : 'shut'); } catch { /* this visit */ } } }, h('summary', null, icon('book', 17), h('b', null, 'How to reach somebody well'), icon('fold', 15)),
    h('div', { class: 'ot-parts' }, part('search', 'Who to look for', ['People who say they forget what they did before a review.', 'People who are looking for work now, or write about resumes.', 'Somebody you can name a reason for. No reason, no message.']),
      part('edit', 'The first message', ['Start with what they said or made, not with us.', 'Two or three sentences, and one easy question.', 'Say who you are. No pictures, no list of features.']),
      part('clock', 'When to follow up', ['Once, five to seven days later.', 'Add something new: an answer, a link, a small change they asked for.', 'If they tried it, ask after three days what was hard.']),
      part('stop', 'When to stop', ['After one follow-up without an answer. Move them to Not now.', 'At once when they say no. Mark them Do not contact.', 'Never write to somebody twice from two places.'])),
    h('p', { class: 'note-box' }, icon('shield', 17), h('span', null, h('b', null, 'We never send first messages from our own system. '), 'Our sending name also carries the sign-in codes, and Amazon forbids unsolicited mail. Write from your own mailbox.')));
}

// the form of a lead, for a new one and to change one
function leadForm(l = {}) {
  const m = modal(l.id ? `Change ${l.name}` : 'Add a lead', 'ot-form'), box = (props, k) => input({ value: l[k] || '', autocomplete: 'off', ...props });
  const name = box({ maxlength: 80, placeholder: 'Their name' }, 'name'), email = box({ type: 'email', maxlength: 200, placeholder: 'name@example.com' }, 'email'), href = box({ type: 'url', maxlength: 300, placeholder: 'https://' }, 'link'), found = box({ maxlength: 120, placeholder: 'For example: a comment on LinkedIn' }, 'found');
  const why = grows(area({ rows: 2, maxlength: 500, placeholder: 'What they said or made, and why this is for them' }, l.why || '')), next = box({ maxlength: 160, placeholder: 'For example: write the first message' }, 'nextStep'), at = datePick({ value: l.nextAt || (l.id ? '' : today()), clear: true, placeholder: 'No date' }), notes = grows(area({ rows: 2, maxlength: 2000, placeholder: 'Anything to remember' }, l.notes || ''));
  const fn = field('Name', name), fe = field('Email', email, { icon: 'mail', optional: true }), fl = field('Link', href, { icon: 'link', optional: true, hint: 'Their profile or page.' }), known = h('div', { class: 'alert', hidden: '', role: 'alert' });
  const save = button(l.id ? 'Save' : 'Add the lead', 'pri', async () => {
    if (name.value.trim().length < 2) return void fn.error('Write their name.');
    if (email.value.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) return void fe.error('That does not look like an email address.');
    if (href.value.trim() && !/^https?:\/\//.test(href.value.trim())) return void fl.error('A link starts with https://.');
    try { const r = await api('lead', { ...(l.id ? { id: l.id } : {}), name: name.value.trim(), email: email.value.trim(), link: href.value.trim(), found: found.value.trim(), why: why.value.trim(), nextStep: next.value.trim(), nextAt: at.value || null, notes: notes.value.trim() }); say(l.id ? 'Saved.' : `${r.lead.name} is added.`); m.close(r.lead); }
    catch (e) { fill(known, icon('warn', 17), h('span', { class: 'grow' }, e.message)); known.hidden = false; if (email.value.trim() && /already|know/i.test(e.message)) known.append(button('Look in Users', 'sm', () => { m.close(null); goUser(email.value.trim().toLowerCase()); })); throw e; }
  }, 'check');
  const done = m.show(m.head, known, h('div', { class: 'ot-two' }, fn, fe, fl, field('Where you found them', found)), field('Why them', why, 'It can be put into the message with {why}.'), h('div', { class: 'ot-two' }, field('Next step', next), field('When', at)), field('Notes', notes, { optional: true }), h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), save));
  if (!l.id) name.focus(); return done;
}

async function leadPage(d, l) {
  const again = () => open('outreach', l.id), stages = d.stages, final = l.stage === 'dnc', sname = (id) => stages.find((s) => s.id === id)?.name || id;
  crumb(l.name, { lede: l.found ? `Found: ${l.found}` : '' });
  let dirty = false; leaving(() => !dirty);
  const move = async (to) => { const go = async () => { const r = await api('lead', { id: l.id, name: l.name, stage: to }); say(`Moved to ${sname(to)}.`); l = r.lead; again(); }; return to === 'dnc' ? dnc(l, go) : go(); };
  const stage = select(stages.map((s) => [s.id, s.name]), l.stage, { label: 'Stage', icon: 'flag', onPick: (v) => { move(v).then((x) => { if (x === null) stage.value = l.stage; }, (e) => { stage.value = l.stage; say(e.message, true); }); } });
  actions(final ? pill('off', 'Do not contact') : stage, button('Change', '', async () => { if (await leadForm(l)) again(); }, 'edit'), menuButton('More', [{ label: 'Delete this lead', icon: 'trash', danger: true, run: async () => { if (!(await sure({ title: `Delete ${l.name}`, go: 'Delete', kind: 'stop', text: ['The lead and its history are gone for good.', final && 'We still remember not to contact them.'].filter(Boolean) }))) return; await api('lead-remove', { id: l.id }); say('Lead deleted.'); open('outreach'); } }], { icon: 'more', only: true, side: 'end' }));

  // the draft: from a template, fields filled in by the API, then the owner's own words
  const subject = input({ maxlength: 150, placeholder: 'Subject', 'aria-label': 'Subject' }), text = grows(area({ rows: 8, maxlength: 4000, placeholder: 'Choose a template, or write your own. {first} and {why} are filled in when you press Fill in.', 'aria-label': 'Your message' }), 600), draft = h('div', { class: 'stack-y' });
  const take = (r) => { subject.value = r.subject || ''; text.value = r.text || ''; text.refit(); dirty = false; };
  const use = async (template) => { if (dirty && !(await sure({ title: 'Use this template', go: 'Replace my words', text: ['The template takes the place of what you wrote.'] }))) return; take(await api('lead-draft', { id: l.id, template })); };
  [subject, text].forEach((el) => el.addEventListener('input', () => { dirty = !!text.value.trim(); }));
  const mark = async (how) => { dirty = false; l = (await api('lead-mark', { id: l.id, how })).lead; say('Noted. Set a day to follow up.'); again(); };
  const need = () => { if (!text.value.trim()) { text.focus(); throw new Error('Write the message first.'); } };
  const filled = async () => { need(); if (/\{(name|first|why|found)\}/.test(text.value + subject.value)) take(await api('lead-draft', { id: l.id, subject: subject.value, body: text.value })); };
  if (final) fill(draft, h('p', { class: 'alert' }, icon('stop', 17), 'They asked us not to write. There is nothing to send here.'));
  else fill(draft, h('div', { class: 'bar' }, (d.templates || []).length ? select([...d.templates.map((t) => [t.id, t.name, 'templates'])], '', { label: 'Template', placeholder: 'Start from a template', icon: 'templates', onPick: (id) => use(id).catch((e) => say(e.message, true)) }) : h('span', { class: 'muted' }, 'No outreach templates yet. Make one under Templates.'), h('span', { class: 'grow' }), button('Fill in the fields', 'quiet sm', filled, 'wand')), subject, text,
    h('div', { class: 'bar' }, button('Copy the message', 'pri', async () => { await filled(); await copy(text.value, 'Message'); }, 'copy'), l.email && button('Open in my mailbox', '', async () => { await filled(); location.href = `mailto:${encodeURIComponent(l.email).replace('%40', '@')}?subject=${encodeURIComponent(subject.value)}&body=${encodeURIComponent(text.value)}`; }, 'mail'), l.link && link('Open their page', l.link, '')),
    h('div', { class: 'ot-mark' }, h('span', null, 'Sent it?'), HOW.map(([k, name, ic]) => button(name, 'sm', () => mark(k), ic))), h('p', { class: 'muted' }, 'We never send this for you. It goes from your own mailbox or LinkedIn.'));

  const nextStep = input({ value: l.nextStep || '', maxlength: 160, placeholder: 'What to do next' }), nextAt = datePick({ value: l.nextAt || '', clear: true, placeholder: 'No date' });
  const saveNext = async (more = {}) => { await api('lead', { id: l.id, name: l.name, nextStep: nextStep.value.trim(), nextAt: nextAt.value || null, ...more }); say('Saved.'); again(); };
  const plus = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const note = grows(area({ rows: 2, maxlength: 2000, placeholder: 'What they said, what you learned', 'aria-label': 'Add to the history' }));
  return [detail({ main: [panel({ title: 'Write to them', icon: 'edit', text: l.email || (l.link ? 'No email address. Write where you found them.' : 'No address yet. Add an email or a link with Change.') }, draft),
    panel({ title: 'History', icon: 'history' }, h('div', { class: 'ot-note' }, note, button('Add', '', async () => { if (!note.value.trim()) return note.focus(); await api('lead-note', { id: l.id, text: note.value.trim() }); say('Added.'); again(); }, 'plus')), timeline([...(l.history || [])].reverse().map((x) => ({ at: x.at, icon: icOf(x.what), title: x.what, text: x.text }))))],
  side: [h('section', { class: 'card cs-person' }, face(l, 52), h('b', null, l.name), pill(LOOK[l.stage] || 'plain', sname(l.stage)), l.isUser && l.email && button('Is a user. Open', 'sm', () => goUser(l.email), 'person')),
    !final && panel({ title: 'Next step', icon: 'target', text: l.due ? 'For today or earlier' : l.nextAt ? day(l.nextAt) : 'Nothing planned' }, field('What', nextStep), field('When', nextAt), h('div', { class: 'bar' }, button('Save', 'sm', () => saveNext(), 'check'), button('In 5 days', 'quiet sm', () => saveNext({ nextAt: plus(5) })), l.nextStep && button('Done', 'quiet sm', () => { nextStep.value = ''; nextAt.value = ''; return saveNext(); }, 'ok'))),
    panel({ title: 'About them', icon: 'person' }, facts([['Why them', l.why], ['Found', l.found], ['Email', l.email && h('button', { type: 'button', class: 'link', onclick: () => copy(l.email, 'Address') }, l.email)], ['Link', l.link && h('a', { href: l.link, target: '_blank', rel: 'noopener noreferrer', class: 'link cut' }, l.link.replace(/^https?:\/\/(www\.)?/, ''))], ['Notes', l.notes], ['Added', time(l.createdAt)]]))].filter(Boolean) })];
}

export default { id: 'outreach', title: 'Outreach', lede: 'People worth writing to, one by one.', commands: [['Add a lead', 'Add a lead', 'plus']], load: async ({ item } = {}) => {
  const d = await api('leads'), hit = item && d.leads.find((l) => l.id === item);
  if (hit) return leadPage(d, hit);
  let leads = d.leads; const again = () => open('outreach'), body = h('div'), add = async () => { const l = await leadForm(); if (l) open('outreach', l.id); };
  let view = 'board'; try { view = localStorage.getItem('fmw-admin-outreach') || 'board'; } catch { /* the board */ }
  actions(button('Add a lead', 'pri', add, 'plus'));
  if (!leads.length) return [empty('Nobody here yet.', 'Add the first person you would like to write to.', button('Add a lead', 'pri', add, 'plus'), 'outreach'), playbook()];
  const due = leads.filter((l) => l.due && l.stage !== 'dnc').sort((a, b) => String(a.nextAt).localeCompare(String(b.nextAt))), soon = leads.filter((l) => !l.due && l.nextAt && l.stage !== 'dnc').sort((a, b) => String(a.nextAt).localeCompare(String(b.nextAt))).slice(0, 3);
  const doneStep = async (l) => { await api('lead', { id: l.id, name: l.name, nextStep: '', nextAt: null }); say('Done. Set the next step when you know it.', false, { label: 'Undo', run: async () => { await api('lead', { id: l.id, name: l.name, nextStep: l.nextStep, nextAt: l.nextAt }); again(); } }); again(); };
  const line = (l) => h('li', null, h('button', { type: 'button', class: 'ot-tick', 'aria-label': `Done: ${l.nextStep}`, 'data-tip': 'Mark this step done', onclick: () => doneStep(l).catch((e) => say(e.message, true)) }, icon('check', 13)), h('button', { type: 'button', class: 'ot-do', onclick: () => open('outreach', l.id) }, h('b', null, l.nextStep || 'Look again'), h('span', null, l.name)), h('small', { class: l.nextAt < today() ? 'poor' : '' }, l.nextAt < today() ? `since ${shortDay(l.nextAt)}` : l.nextAt === today() ? 'today' : shortDay(l.nextAt)));
  const todayCard = panel({ title: 'To do today', icon: 'target', text: due.length ? plural(due.length, 'step') : 'Nothing is due' }, due.length ? h('ul', { class: 'ot-today' }, due.map(line)) : h('p', { class: 'muted' }, 'Give a lead a next step and a day, and it shows here when the day comes.'), soon.length ? [h('h3', { class: 'ot-soon' }, 'Coming up'), h('ul', { class: 'ot-today' }, soon.map(line))] : null);
  const cardOf = (l) => h('div', { class: 'ot-card' }, h('div', { class: 'ot-top' }, face(l, 26), h('button', { type: 'button', class: 'rc-title', onclick: () => open('outreach', l.id) }, l.name), l.isUser && h('span', { 'data-tip': 'Is a user already' }, icon('accounts', 14))), l.why && h('p', { class: 'rc-note' }, l.why), h('div', { class: 'rc-foot' }, l.nextAt ? h('span', { class: 'pp-ic' + (l.due ? ' rc-late' : '') }, icon('calendar', 13), shortDay(l.nextAt)) : null, l.found && h('span', { class: 'cut' }, l.found)));
  const draw = () => fill(body, view === 'list' ? dataTable({ id: 'leads', rows: leads, noun: 'leads', search: (l) => [l.name, l.email, l.why, l.found].join(' '), searchLabel: 'Search the leads', onRow: (l) => open('outreach', l.id), filters: [{ kind: 'select', label: 'Stage', icon: 'flag', options: [['', 'Any stage'], ...d.stages.map((s) => [s.id, s.name])], test: (l, v) => l.stage === v }],
    columns: [{ label: 'Person', fixed: true, sort: (l) => l.name, cell: (l) => h('span', { class: 'person' }, face(l, 30), h('span', null, h('b', null, l.name), h('small', null, l.email || l.found))) }, { label: 'Stage', sort: (l) => d.stages.findIndex((s) => s.id === l.stage), cell: (l) => pill(LOOK[l.stage] || 'plain', d.stages.find((s) => s.id === l.stage)?.name || l.stage) }, { label: 'Why', cls: 'wrap', cell: (l) => l.why }, { label: 'Next step', sort: (l) => l.nextAt || '9', cell: (l) => [l.nextStep, l.nextAt && h('small', { class: 'sub-line' }, day(l.nextAt))] }, { label: 'Changed', cls: 'nw', sort: (l) => l.updatedAt || '', cell: (l) => ago(l.updatedAt) }] })
    : (() => { const kb = kanban({ columns: d.stages.map((s) => [s.id, s.name, TONE[s.id]]), cards: leads.map((l) => ({ id: l.id, col: l.stage, l })), card: (c) => cardOf(leads.find((x) => x.id === c.id) || c.l), onMove: async (id, to) => {
      const l = leads.find((x) => x.id === id), was = l.stage, back = () => kb.setCards(leads.map((x) => ({ id: x.id, col: x.stage, l: x }))); if (to === was) return;
      if (was === 'dnc') { back(); return say('Do not contact is for good. The stage cannot change again.', true); }
      const go = async () => { const r = (await api('lead', { id, name: l.name, stage: to })).lead; leads = leads.map((x) => (x.id === id ? r : x)); back(); if (to !== 'dnc') say(`${l.name} moved to ${d.stages.find((s) => s.id === to).name}.`, false, { label: 'Undo', run: async () => { const b = (await api('lead', { id, name: l.name, stage: was })).lead; leads = leads.map((x) => (x.id === id ? b : x)); back(); } }); return true; };
      try { if ((to === 'dnc' ? await dnc(l, go) : await go()) === null) back(); } catch (e) { back(); if (e.message !== 'signed out') say(e.message, true); }
    } }); kb.classList.add('ot-board'); return kb; })());
  draw();
  return [h('div', { class: 'ot-first' }, todayCard, playbook()), h('div', { class: 'bar' }, h('h2', { class: 'pp-h' }, plural(leads.length, 'lead')), h('span', { class: 'muted grow' }, 'Drag a card to the next stage when something happened.'), seg([['board', 'Board', 'roadmap'], ['list', 'List', 'rows']], view, (v) => { view = v; try { localStorage.setItem('fmw-admin-outreach', v); } catch { /* this visit */ } draw(); }, 'How to see the leads')), body];
} };
