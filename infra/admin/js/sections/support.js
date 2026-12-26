// Chat: one-to-one talk with people in the app. They write from inside the app and see our answer there.
// Newest talk first on the left, the bubbles in the middle, who they are on the right.
import { h, icon, num, fill, when, ago, day, today, pill, button, seg, input, area, grows, facts, empty, wait, oops, say, confirm } from '../ui.js';
import { api } from '../api.js';
import { badge, leaving } from '../shell.js';
import { stagePill, planPill, place, time, face, nameOf, goUser } from './people/bits.js';

const STATE = { open: ['new', 'Waiting for you'], answered: ['answered', 'Answered'], closed: ['closed', 'Closed'] };
const drafts = new Map(), lastWords = new Map(), people = new Map();
const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayName = (t) => { const d = new Date(t), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return iso === today() ? 'Today' : iso === new Date(Date.now() - 86400000).toISOString().slice(0, 10) ? 'Yesterday' : day(iso); };

async function load({ item } = {}) {
  let threads = (await api('support')).threads, filter = '', q = '', now = '', turn = 0;
  const unread = () => threads.filter((t) => t.unread).length;
  badge('support', unread());
  if (!threads.length) return [empty('Nobody has written yet.', 'When somebody writes from inside the app, the talk shows here and you can answer.', null, 'chat')];
  leaving(() => ![...drafts.values()].some((x) => x.trim()));
  const list = h('div', { class: 'ch-rows', role: 'listbox', 'aria-label': 'People' }), pane = h('div', { class: 'ch-pane' }), side = h('aside', { class: 'cs-side' }), desk = h('div', { class: 'cs ch' }), states = h('span');
  const name = (t) => t.name || people.get(t.email)?.name || t.email || 'No address';
  const words = (t) => { const text = t.lastText ?? lastWords.get(t.id); return text ? `${t.lastFrom === 'team' ? 'You: ' : ''}${text}` : t.lastFrom === 'team' ? 'You wrote last' : 'They wrote last'; };
  const fit = (t) => (!filter || t.status === filter) && (!q || `${name(t)} ${t.email} ${words(t)}`.toLowerCase().includes(q));
  const rowOf = (t) => h('button', { type: 'button', role: 'option', class: 'cs-row' + (t.unread ? ' new' : ''), 'aria-selected': String(t.id === now), 'data-id': t.id, onclick: () => show(t.id, true) }, face({ name: name(t), email: t.email }, 38),
    h('span', { class: 'cs-main' }, h('span', { class: 'cs-top' }, h('b', { class: 'cut' }, name(t)), h('time', { title: when(t.lastAt) }, ago(t.lastAt))), h('span', { class: 'cs-words one' }, words(t)), t.status === 'closed' && h('span', { class: 'cs-meta' }, h('span', null, 'Closed'))), t.unread && h('i', { class: 'ch-dot', title: 'Not read yet' }));
  const draw = () => { const n = (s) => threads.filter((t) => t.status === s).length, rows = threads.filter(fit);
    fill(states, seg([['', 'All'], ['open', `Waiting ${num(n('open'))}`], ['answered', 'Answered'], ['closed', 'Closed']], filter, (v) => { filter = v; draw(); }, 'Which talks'));
    fill(list, rows.length ? rows.map(rowOf) : h('div', { class: 'empty cs-none' }, h('b', null, 'Nobody here.'), h('span', null, 'Try another state or search.'))); };
  const put = (t) => { threads = threads.map((x) => (x.id === t.id ? { ...x, ...t } : x)).sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt))); badge('support', unread()); draw(); };

  async function show(id, tapped) {
    const mine = ++turn; now = id; draw(); desk.classList.toggle('one', !!tapped || innerWidth > 860 || !!item);
    history.replaceState(null, '', '#support/' + encodeURIComponent(id));
    fill(pane, wait('Opening the talk')); fill(side);
    let r; try { r = await api('support-thread', { id }); } catch (e) { if (mine === turn && e.message !== 'signed out') fill(pane, oops(e.message, () => show(id))); return; }
    if (mine !== turn) return;
    let t = { ...threads.find((x) => x.id === id), ...r.thread }, msgs = r.messages;
    if (msgs.length) { lastWords.set(id, msgs.at(-1).text); if (!('lastText' in t)) t.lastFrom = msgs.at(-1).from; }
    put(t);
    const talk = h('div', { class: 'ch-talk', role: 'log', 'aria-label': 'The talk, oldest first', tabindex: '0' }), head = h('header', { class: 'ch-head' });
    const drawTalk = () => {
      let last = '', from = ''; const nodes = [];
      msgs.forEach((m, i) => { const d = dayName(m.at); if (d !== last) { nodes.push(h('div', { class: 'ch-day' }, h('span', null, d))); last = d; from = ''; }
        const next = msgs[i + 1], ends = !next || next.from !== m.from || dayName(next.at) !== d;
        nodes.push(h('div', { class: `ch-b ${m.from === 'team' ? 'team' : 'them'}${from === m.from ? ' more' : ''}${m.waiting ? ' waiting' : ''}` }, h('p', null, m.text), ends && h('time', { title: when(m.at) }, m.waiting ? 'Sending' : clock(m.at)))); from = m.from; });
      const mineLast = msgs.at(-1)?.from === 'team' && !msgs.at(-1).waiting;
      if (mineLast) nodes.push(h('p', { class: 'ch-seen' }, t.seen ? [icon('check', 13), 'Seen'] : 'Not opened yet'));
      if (t.status === 'closed') nodes.push(h('div', { class: 'ch-day' }, h('span', null, 'This talk is closed')));
      fill(talk, nodes.length ? nodes : h('p', { class: 'muted' }, 'No messages in this talk.')); talk.scrollTop = talk.scrollHeight;
    };
    const drawHead = () => fill(head, h('button', { type: 'button', class: 'btn quiet sm only cs-back', 'aria-label': 'Back to everyone', onclick: () => desk.classList.remove('one') }, icon('back', 16)), face({ name: name(t), email: t.email }, 36), h('div', { class: 'grow' }, h('h2', { class: 'cut' }, name(t)), h('p', { class: 'muted cut' }, t.email)), pill(...STATE[t.status]),
      t.status === 'closed' ? button('Reopen', 'sm', () => { box.focus(); say('Write to them and the talk is open again.'); }, 'chat') : confirm('Close', 'Really close it?', async () => { const c = (await api('support-close', { id })).thread; t = { ...t, ...c }; put(t); drawHead(); drawTalk(); say('Closed. If they write again, it opens by itself.'); }, 'sm', 'check'));
    const box = grows(area({ rows: 1, maxlength: 4000, placeholder: `Write to ${name(t).split(/[ @]/)[0]}`, 'aria-label': 'Your message' }, drafts.get(id) || ''), 200);
    const send = button('Send', 'pri', async () => {
      const text = box.value.trim(); if (!text) return box.focus();
      const mineMsg = { from: 'team', at: new Date().toISOString(), text, waiting: true };
      msgs = [...msgs, mineMsg]; box.value = ''; box.refit(); drafts.delete(id); drawTalk();
      try { const a = await api('support-reply', { id, text }); msgs = msgs.map((m) => (m === mineMsg ? a.message : m)); t = { ...t, ...a.thread, lastText: text }; lastWords.set(id, text); put(t); if (now === id) { drawHead(); drawTalk(); } }
      catch (e) { msgs = msgs.filter((m) => m !== mineMsg); drafts.set(id, text); if (now === id) { box.value = text; box.refit(); drawTalk(); } throw e; }
      finally { if (now === id) setTimeout(() => box.focus()); }
    }, 'send');
    box.addEventListener('input', () => (box.value.trim() ? drafts.set(id, box.value) : drafts.delete(id)));
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send.click(); } });
    drawHead(); drawTalk();
    fill(pane, head, talk, h('div', { class: 'ch-write' }, h('div', { class: 'ch-box' }, box, send), h('small', { class: 'muted' }, 'Enter sends, Shift Enter makes a new line. They get a notification in the app.')));
    talk.scrollTop = talk.scrollHeight; if (tapped && innerWidth > 860) box.focus();
    drawSide(t, mine);
  }
  async function drawSide(t, mine) {
    const sum = (p) => fill(side, h('section', { class: 'cs-person' }, face(p, 46), h('b', null, nameOf(p)), h('span', { class: 'cs-mail' }, p.email), h('div', { class: 'chips' }, stagePill(p.stage), p.plan === 'premium' && planPill('premium')), button('Open the user', '', () => goUser(p.email), 'person')),
      facts([['Does', p.headline], ['Country', p.country && place(p)], ['Last seen', time(p.lastSeenAt)], ['Days in the app', num(p.opens)], ['Entries saved', num(p.entries)], ['Cases', p.cases ? `${num(p.cases)}, ${num(p.openCases)} open` : 'None'], ['First wrote', time(t.createdAt)]]),
      p.note_owner && h('section', null, h('h3', null, 'My note'), h('p', { class: 'quote' }, p.note_owner)), h('p', { class: 'muted pp-note' }, 'Their work log is never read here.'));
    if (people.has(t.email)) return sum(people.get(t.email));
    fill(side, wait('Reading who they are'));
    try { const p = (await api('person-read', { email: t.email })).person; people.set(t.email, p); if (mine === turn) { sum(p); draw(); } }
    catch { if (mine === turn) fill(side, h('p', { class: 'muted' }, `${t.email || 'This person'} is not in Users, so there is nothing more to show.`)); }
  }

  const search = input({ type: 'search', placeholder: 'Search people', 'aria-label': 'Search people' }); search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); draw(); });
  draw();
  const start = threads.find((t) => t.id === item) || (innerWidth > 860 && (threads.find((t) => t.unread) || threads[0]));
  if (start) show(start.id, start.id === item); else fill(pane, empty('Choose somebody.', 'Their talk opens here.', null, 'chat'));
  fill(desk, h('div', { class: 'cs-list' }, h('div', { class: 'ch-find' }, h('span', { class: 'search' }, icon('search'), search)), list), pane, side);
  return [h('div', { class: 'bar' }, states), desk];
}
export default { id: 'support', title: 'Chat', lede: 'People write from inside the app, and see your answer there.', load };
