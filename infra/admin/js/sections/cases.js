// Cases: every message from the contact form, as a help desk. One answer from here closes a case; what the person
// writes back arrives in the mailbox admin@flexmywork.com, not here. People with an account come first.
import { h, icon, num, fill, when, ago, pill, button, seg, select, input, area, grows, facts, empty, wait, oops, sure, say, undo, kbd, tip, copy } from '../ui.js';
import { api } from '../api.js';
import { badge, leaving } from '../shell.js';
import { runs } from '../markdown.js';
import { stagePill, planPill, place, time, face, nameOf, goUser, sourceName, letter, showEmail, answersMenu, titleCase } from './people/bits.js';

const PRIORITY = { high: ['High', 'flag', 'high'], normal: ['Normal', 'minus', 'plain'], low: ['Low', 'down', 'plain'] };
const drafts = new Map();   // an answer being written, kept per case while the console is open
const ageOf = (c) => (c.ageHours < 24 ? 'today' : c.ageHours < 168 ? 'week' : 'older');
const waited = (hrs) => (hrs < 1 ? 'under 1 h' : hrs < 48 ? `${Math.round(hrs)} h` : `${Math.round(hrs / 24)} days`);
// an answer as it was written: bold, italic and links shown, built from text nodes only
const rich = (md) => String(md || '').split(/\n{2,}/).map((para) => h('p', null, runs(para, 'email').map((r) => {
  let n = document.createTextNode(r.text); if (r.b) n = h('strong', null, n); if (r.i) n = h('em', null, n); if (r.href) n = h('a', { href: r.href, target: '_blank', rel: 'noopener noreferrer' }, n); return n;
})));

async function load({ item } = {}) {
  const [d, tpl] = await Promise.all([api('cases'), api('templates').then((t) => (t.custom || []).filter((x) => x.kind === 'case' && !x.archived), () => [])]);
  let all = d.cases, now = '', turn = 0;
  const catName = (id) => (d.categories || []).find((c) => c.id === id)?.name || titleCase(id) || 'Other';
  const F = { status: 'new', category: '', priority: '', age: '', q: '' };
  const fresh = () => all.filter((c) => c.status === 'new');
  badge('cases', fresh().length);
  if (!all.length) return [empty('No cases yet.', 'What people send from the contact form shows here as a case, with a number.', null, 'cases')];
  leaving(() => ![...drafts.values()].some((x) => x.text.trim()));

  const rowsBox = h('div', { class: 'cs-rows', role: 'listbox', 'aria-label': 'Cases' }), pane = h('div', { class: 'cs-pane' }), side = h('aside', { class: 'cs-side' }), desk = h('div', { class: 'cs' });
  const rank = { high: 0, normal: 1, low: 1 };
  const fit = (c, skip) => (skip === 'status' || !F.status || c.status === F.status) && (!F.category || c.category === F.category) && (!F.priority || c.priority === F.priority) && (!F.age || ageOf(c) === F.age) && (!F.q || `${c.ref} ${c.name} ${c.email} ${c.message}`.toLowerCase().includes(F.q.toLowerCase()));
  const shown = () => all.filter((c) => fit(c)).sort((a, b) => (a.status === 'new' && b.status === 'new' ? rank[a.priority] - rank[b.priority] : a.status === b.status ? 0 : a.status === 'new' ? -1 : 1) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const put = (c) => { all = all.map((x) => (x.id === c.id ? { ...x, ...c } : x)); badge('cases', fresh().length); drawBar(); drawRows(); };

  // ---- the list ----
  const states = h('span');
  const drawBar = () => { const n = (s) => all.filter((c) => fit(c, 'status') && (!s || c.status === s)).length; fill(states, seg([['new', `Open ${num(n('new'))}`], ['closed', `Closed ${num(n('closed'))}`], ['', 'All']], F.status, (v) => { F.status = v; drawRows(); first(); }, 'Which cases')); };
  const count = (k, v) => fresh().filter((c) => (k === 'age' ? ageOf(c) : c[k]) === v).length;
  const withN = (words, n) => (n ? `${words} (${num(n)})` : words);
  const on = (k) => (v) => { F[k] = v; drawBar(); drawRows(); };
  const search = input({ type: 'search', placeholder: 'Name, number or words', 'aria-label': 'Search the cases' }); search.addEventListener('input', () => { F.q = search.value.trim(); drawBar(); drawRows(); });
  const filters = h('div', { class: 'bar' }, states, h('span', { class: 'search' }, icon('search'), search),
    select([['', 'Any category', 'layers'], ...(d.categories || []).map((c) => [c.id, withN(c.name, count('category', c.id))])], '', { label: 'Category', icon: 'layers', search: false, onPick: on('category') }),
    select([['', 'Any priority', 'flag'], ...Object.entries(PRIORITY).map(([id, p]) => [id, withN(p[0], count('priority', id)), p[1]])], '', { label: 'Priority', icon: 'flag', onPick: on('priority') }),
    select([['', 'Any age', 'clock'], ['today', withN('Today', count('age', 'today'))], ['week', withN('1 to 7 days', count('age', 'week'))], ['older', withN('Older', count('age', 'older'))]], '', { label: 'Age', icon: 'clock', onPick: on('age') }),
    h('span', { class: 'grow' }), d.avgHours != null && tip(h('span', { class: 'muted' }, 'First answer after ', h('b', null, waited(d.avgHours))), 'On average, over the last 90 days'));
  const rowOf = (c) => h('button', { type: 'button', role: 'option', class: 'cs-row' + (c.status === 'new' ? ' new' : '') + (c.priority === 'high' && c.status === 'new' ? ' high' : ''), 'aria-selected': String(c.id === now), 'data-id': c.id, onclick: () => show(c.id, true) },
    face(c, 34), h('span', { class: 'cs-main' }, h('span', { class: 'cs-top' }, h('b', { class: 'cut' }, c.name || c.email), h('time', { title: when(c.createdAt) }, ago(c.createdAt))),
      h('span', { class: 'cs-words' }, c.message.replace(/\s+/g, ' ').slice(0, 140)),
      h('span', { class: 'cs-meta' }, h('span', null, c.ref), h('span', null, catName(c.category)), c.hasAccount && h('span', { class: 'cs-acc' }, icon('accounts', 12), 'Account'), c.priority === 'high' && c.status === 'new' && h('span', { class: 'cs-hi' }, icon('flag', 12), 'High'), c.status === 'closed' && h('span', null, 'Closed'), drafts.get(c.id)?.text.trim() && h('span', { class: 'cs-dr' }, icon('edit', 12), 'Draft'))));
  const drawRows = () => { const list = shown(); fill(rowsBox, list.length ? list.map(rowOf) : h('div', { class: 'empty cs-none' }, h('b', null, F.status === 'new' && !F.q && !F.category && !F.priority && !F.age ? 'Every case has an answer.' : 'No case fits.'), h('span', null, F.status === 'new' ? 'Closed cases are one press away.' : 'Take a filter away.'))); };
  const first = () => { const list = shown(); if (list.length && innerWidth > 860) show(list[0].id); else if (!list.length) nothing(); };
  const nothing = () => { now = ''; desk.classList.remove('one'); fill(pane, empty('Nothing is open here.', 'Choose a case on the left, or look at the closed ones.', null, 'inbox')); fill(side); };
  const step = (by) => { const list = shown(), i = list.findIndex((c) => c.id === now), to = list[Math.max(0, Math.min(list.length - 1, i + by))]; if (to && to.id !== now) { show(to.id); rowsBox.querySelector(`[data-id="${CSS.escape(to.id)}"]`)?.scrollIntoView({ block: 'nearest' }); } };
  const nextOpen = (after) => { const list = shown().filter((c) => c.status === 'new' && c.id !== after); drawRows(); list.length ? show(list[0].id) : F.status === 'new' ? nothing() : show(after); };

  // ---- one case ----
  async function show(id, tapped = false) {
    const mine = ++turn; now = id; drawRows(); desk.classList.toggle('one', tapped || innerWidth > 860 || !!item);
    history.replaceState(null, '', '#cases/' + encodeURIComponent(id));
    if (!pane.firstChild) fill(pane, wait('Opening the case'));
    let r; try { r = await api('case-read', { id }); } catch (e) { if (mine === turn && e.message !== 'signed out') { fill(pane, oops(e.message, () => show(id))); fill(side); } return; }
    if (mine !== turn) return;
    draw(r); drawSide(r); pane.scrollTop = 0;
  }
  function draw(r) {
    const c = r.case, closed = c.status === 'closed', id = c.id;
    const set = async (part, word) => { const was = Object.fromEntries(Object.keys(part).map((k) => [k, c[k]])), x = (await api('case-set', { id, ...part })).case; Object.assign(c, x); put(x); if (word) undo(word, async () => { put((await api('case-set', { id, ...was })).case); if (now === id) show(id); }); };
    const close = async () => { put((await api('case-close', { id })).case); undo(`${c.ref} is closed without an answer.`, async () => { put((await api('case-reopen', { id })).case); show(id); }); nextOpen(id); };
    const reopen = async () => { put((await api('case-reopen', { id })).case); say(`${c.ref} is open again.`); if (F.status === 'closed') { F.status = 'new'; drawBar(); } show(id); };
    const head = h('header', { class: 'cs-head' }, h('button', { type: 'button', class: 'btn quiet sm cs-back', onclick: () => { desk.classList.remove('one'); } }, icon('back', 14), 'All cases'),
      h('div', { class: 'cs-title' }, h('h2', null, c.ref, ' ', h('span', null, catName(c.category))), h('p', { class: 'muted' }, `Asked ${when(c.createdAt)}`, c.source && ` from ${c.source === 'contact' ? 'the contact form' : sourceName(c.source).toLowerCase()}`, closed && c.closedAt && `. Closed ${ago(c.closedAt)}${c.closedBy === 'owner' ? ' without an answer' : ''}`)),
      pill(closed ? 'closed' : 'new', closed ? 'Closed' : 'Open'),
      select(Object.entries(PRIORITY).map(([k, p]) => [k, p[0], p[1]]), c.priority, { label: 'Priority', small: true, onPick: (v) => set({ priority: v }, `Priority is ${PRIORITY[v][0].toLowerCase()} now.`).catch((e) => say(e.message, true)) }),
      select((d.categories || []).map((x) => [x.id, x.name]), c.category, { label: 'Category', small: true, icon: 'layers', search: false, onPick: (v) => set({ category: v }, `Category is ${catName(v)} now.`).then(() => { head.querySelector('h2 span').textContent = catName(v); }, (e) => say(e.message, true)) }),
      closed ? button('Reopen', 'sm', reopen, 'inbox') : button('Close', 'sm', close, 'check'));
    const bubble = (from, at, body, team) => h('article', { class: 'cs-say' + (team ? ' team' : '') }, h('header', null, h('b', null, from), h('time', { title: when(at) }, ago(at))), h('div', { class: 'cs-body' }, body));
    const talk = h('div', { class: 'cs-talk' }, bubble(c.name || c.email, c.createdAt, c.message.split(/\n{2,}/).map((p) => h('p', null, p))), (c.replies || []).map((x) => bubble('You, by email', x.at, rich(x.text), true)));
    const mailbox = h('p', { class: 'note-box' }, icon('mail', 17), h('span', null, 'What they write back arrives in the mailbox admin@flexmywork.com, not here. The talk goes on there.'));
    const answer = h('div', { class: 'cs-answer' });
    const openAnswer = () => {
      const kept = drafts.get(id) || { text: '', subject: '', template: '' };
      const w = letter({ value: kept.text, tokens: (r.fields || []).map((f) => `{${f}}`), onChange: () => keep() }), subject = input({ value: kept.subject, maxlength: 150, placeholder: `Subject. Empty: we write one with ${c.ref}`, 'aria-label': 'Subject' });
      let template = kept.template;
      const keep = () => { const text = w.value(); text.trim() || subject.value.trim() ? drafts.set(id, { text, subject: subject.value, template }) : drafts.delete(id); };
      subject.addEventListener('input', keep);
      const args = () => ({ id, text: w.value(), ...(subject.value.trim() ? { subject: subject.value.trim() } : {}), ...(template ? { template } : {}) });
      const use = async (a) => { if (w.value().trim() && !(await sure({ title: 'Use this answer', go: 'Replace my words', text: ['The saved answer takes the place of what you wrote.'] }))) return; w.put(a.text); keep(); w.focus(); };
      const send = async () => {
        w.check(); const x = await api('case-reply', args());
        drafts.delete(id); put(x.case); say(`Sent to ${c.name || c.email}. ${c.ref} is closed.`, false, { label: 'Reopen', run: async () => { put((await api('case-reopen', { id })).case); F.status = 'new'; drawBar(); show(id); } }); nextOpen(id);
      };
      fill(answer, h('div', { class: 'cs-ahead' }, h('h3', null, closed ? 'Write again' : 'Your answer'), h('span', { class: 'grow' }), tpl.length > 0 && select([['', 'Usual look', 'templates'], ...tpl.map((t) => [t.id, t.name, 'templates'])], template, { label: 'Template', small: true, onPick: (v) => { template = v; keep(); } }), answersMenu(r.answers, use)),
        subject, w.el, h('div', { class: 'bar' }, button(closed ? 'Send' : 'Send and close', 'pri', send, 'send'), button('Preview the email', '', async () => { w.check(); await showEmail(() => api('case-preview', args())); }, 'eye'), h('span', { class: 'muted grow' }, `Goes to ${c.email}, with what they wrote under it.`)), mailbox);
      answer._focus = () => w.focus();
    };
    if (closed) fill(answer, mailbox, h('div', { class: 'bar' }, button('Write again', '', () => { openAnswer(); answer._focus(); }, 'reply'), h('a', { class: 'btn', href: `mailto:${c.email}?subject=${encodeURIComponent('Re: ' + c.ref)}` }, icon('mail', 16), 'Write in my mailbox'))); else openAnswer();
    pane._answer = () => answer._focus?.(); pane._close = () => (closed ? null : close());
    fill(pane, head, talk, answer);
  }
  function drawSide(r) {
    const c = r.case, p = r.person, id = c.id, note = grows(area({ rows: 3, maxlength: 2000, placeholder: 'Only you see this.', 'aria-label': 'Note on this case' }, c.caseNote || ''));
    const save = button('Save note', 'sm', async () => { put((await api('case-set', { id, caseNote: note.value })).case); c.caseNote = note.value; save.hidden = true; say('Note saved.'); }, 'check'); save.hidden = true;
    note.addEventListener('input', () => { save.hidden = note.value === (c.caseNote || ''); });
    fill(side, h('section', { class: 'cs-person' }, face(p || c, 46), h('b', null, p ? nameOf(p) : c.name || c.email), h('button', { type: 'button', class: 'cs-mail', 'data-tip': 'Copy the address', onclick: () => copy(c.email, 'Address') }, c.email),
      h('div', { class: 'chips' }, p && stagePill(p.stage), p?.plan === 'premium' && planPill('premium'), c.hasAccount && !p && pill('on', 'Account')), p && button('Open the user', '', () => goUser(p.email), 'person')),
    p ? facts([['Country', p.country && place(p)], ['Joined', p.joined && time(p.joined)], ['Last seen', p.account ? time(p.lastSeenAt) : 'No account'], ['Days in the app', p.account && num(p.opens)], ['Emails sent', num(p.sent)]]) : h('p', { class: 'muted' }, 'We know nothing more about them than what they wrote.'),
    c.accountAtOpen === false && c.hasAccount && h('p', { class: 'muted' }, 'They had no account yet when they wrote this.'),
    h('section', null, h('h3', null, r.others.length ? `Other cases (${num(r.others.length)})` : 'Other cases'), r.others.length ? r.others.map((o) => h('button', { type: 'button', class: 'cs-other', onclick: () => { if (!all.some((x) => x.id === o.id)) all.push(o); show(o.id); } }, h('b', null, `${o.ref} ${catName(o.category)}`), h('small', null, `${o.status === 'new' ? 'Open' : 'Closed'} · ${ago(o.createdAt)}`), h('span', { class: 'cut' }, o.message))) : h('p', { class: 'muted' }, 'This is the first time they write.')),
    h('section', null, h('h3', null, 'Note on this case'), note, save));
  }

  const keys = (e) => {
    if (!desk.isConnected) return removeEventListener('keydown', keys);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open], .float') || e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const act = { j: () => step(1), k: () => step(-1), a: () => pane._answer?.(), e: () => pane._close?.() }[e.key]; if (act) { e.preventDefault(); Promise.resolve(act()).catch((x) => say(x.message, true)); }
  };
  addEventListener('keydown', keys);
  drawBar(); drawRows();
  const hit = item && all.find((c) => c.id === item);
  if (hit && hit.status !== F.status) { F.status = ''; drawBar(); }
  if (item) show(item, true); else setTimeout(first);
  fill(desk, h('div', { class: 'cs-list' }, rowsBox, h('footer', { class: 'cs-keys' }, kbd('J'), kbd('K'), ' move', kbd('A'), ' answer', kbd('E'), ' close')), pane, side);
  return [filters, desk];
}

export default { id: 'cases', title: 'Cases', lede: 'What people ask through the contact form. One answer closes a case.', load };
