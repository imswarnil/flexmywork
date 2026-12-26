// Messages: what people send from the contact form and the roadmap. Each one is a conversation: what they
// wrote, then your answers, in order. The answer is written in the same writer as the newsletter, with the
// blocks an email can show. "Send and mark done" sends it and moves the conversation to Done, so the inbox
// only holds what still needs you. What a person writes back arrives in the mailbox, not here.
import { h, num, when, pill, chip, button, seg, empty, card, say } from '../ui.js';
import { api } from '../api.js';
import { badge } from '../shell.js';
import { writer } from '../editor.js';
import { runs } from '../markdown.js';

const STATUS = { new: 'New', answered: 'Answered', done: 'Done' };
// an answer as it was written: bold, italic and links shown, built from text nodes only
const rich = (md) => String(md || '').split(/\n{2,}/).map((para) => h('p', { class: 'body' }, runs(para, 'email').map((r) => {
  let n = document.createTextNode(r.text);
  if (r.b) n = h('strong', null, n); if (r.i) n = h('em', null, n); if (r.href) n = h('a', { href: r.href, target: '_blank', rel: 'noopener noreferrer' }, n);
  return n;
})));

export default { id: 'messages', key: 'm', title: 'Messages', icon: 'messages', lede: 'From the contact form and the roadmap ideas. Answer, and it is done.', load: async ({ item } = {}) => {
  const d = await api('messages');
  let all = d.messages, tab = 'open', current = '';
  const open = () => all.filter((m) => m.status !== 'done'), done = () => all.filter((m) => m.status === 'done'), fresh = () => all.filter((m) => m.status === 'new').length;
  badge('messages', fresh());
  if (!all.length) return [empty('No messages yet.', 'What people send from the contact form and the roadmap shows here.')];
  const list = h('div', { class: 'sup-list', role: 'list' }), pane = h('div', { class: 'sup-pane' });
  const tabs = h('div');
  const drawTabs = () => { tabs.textContent = ''; tabs.append(seg([['open', `Inbox ${num(open().length)}`], ['done', `Done ${num(done().length)}`]], tab, (v) => { tab = v; drawList(); const first = (tab === 'done' ? done() : open())[0]; first ? show(first.id) : nothing(); }, 'Which messages')); };
  const rowOf = (m) => h('button', { type: 'button', class: 'sup-row' + (m.status === 'new' ? ' unread' : ''), role: 'listitem', 'aria-current': String(m.id === current), 'data-id': m.id, onclick: () => show(m.id) },
    h('span', { class: 'face', 'aria-hidden': 'true' }, String(m.name || '?').trim().slice(0, 1)),
    h('span', { class: 'who' }, h('b', null, m.name || 'No name'), h('small', null, String(m.message || '').replace(/\s+/g, ' ').slice(0, 70))),
    h('small', { class: 'at' }, when(m.updatedAt || m.createdAt)), m.status === 'new' ? h('i', { class: 'dot', title: 'Not answered yet' }) : h('i'));
  const drawList = () => { const rows = tab === 'done' ? done() : open(); list.textContent = ''; list.append(...(rows.length ? rows.map(rowOf) : [h('p', { class: 'muted' }, tab === 'done' ? 'Nothing is done yet.' : 'The inbox is empty.')])); };
  const nothing = () => { current = ''; pane.textContent = ''; pane.append(empty(tab === 'done' ? 'Nothing is done yet.' : 'The inbox is empty.', tab === 'done' ? 'A conversation moves here when you mark it done.' : 'Every message has an answer. Nice.')); };
  const put = (id, change) => { all = all.map((m) => (m.id === id ? { ...m, ...change } : m)); badge('messages', fresh()); drawTabs(); };
  // after a conversation leaves this tab, open the next one in it
  const next = (id) => { const rows = tab === 'done' ? done() : open(); drawList(); rows.length ? show((rows.find((m) => m.id === id) || rows[0]).id) : nothing(); };
  function show(id) {
    const m = all.find((x) => x.id === id); if (!m) return nothing();
    current = id; drawList();
    const bubble = (who, at, body, team) => h('div', { class: 'bub ' + (team ? 'team' : 'person') }, h('small', null, who + ' · ' + when(at)), body);
    const talk = h('div', { class: 'sup-talk', role: 'log', 'aria-label': 'The conversation, oldest first' }, bubble(m.name || 'They', m.createdAt, h('p', { class: 'body' }, m.message)), (m.replies || []).map((r) => bubble('You', r.at, rich(r.text), true)));
    const w = writer({ kind: 'email', value: '', view: 'write', preview: async (md) => (await api('message-preview', { id, text: md })).html });
    w.el.classList.add('compact');
    w.setState('saved', 'Not sent yet. Nothing is saved until you send.');
    const send = (doneToo) => async () => {
      const problems = w.problems(); if (problems.length) throw new Error(problems[0]);
      if (w.value().trim().length < 2) { w.focus(); throw new Error('Write your answer first.'); }
      const r = await api('message-reply', { id, text: w.value(), done: doneToo });
      put(id, { status: r.state, replies: [...(m.replies || []), r.reply], updatedAt: r.reply.at });
      say(doneToo ? 'Sent, and moved to Done.' : 'Sent.');
      next(id);
    };
    const mark = async (status) => { await api('message', { id, status }); put(id, { status }); say(status === 'done' ? 'Moved to Done.' : 'Back in the inbox.'); next(id); };
    pane.textContent = '';
    pane.append(card(null,
      h('header', null, h('div', null, h('h3', null, m.name || 'No name', pill(m.status, STATUS[m.status] || m.status), chip(m.topic || 'other')), h('p', { class: 'muted', title: m.email }, m.email, ' · wrote ', when(m.createdAt))),
        m.status === 'done' ? button('Reopen', '', () => mark((m.replies || []).length ? 'answered' : 'new'), 'inbox') : button('Mark done', 'quiet', () => mark('done'), 'check')),
      talk,
      h('div', { class: 'answer' }, h('h4', null, 'Your answer'), w.el),
      h('div', { class: 'bar' }, button('Send and mark done', 'pri', send(true), 'send'), button('Send', '', send(false)),
        h('span', { class: 'muted grow' }, 'Sent from admin@flexmywork.com, with what they wrote under it. Preview shows the email. What they write back arrives in that mailbox.'))));
    talk.scrollTop = talk.scrollHeight;
  }
  drawTabs(); drawList();
  const start = all.find((m) => m.id === item) || open()[0] || all[0];
  if (start.status === 'done') { tab = 'done'; drawTabs(); }
  show(start.id);
  return [h('div', { class: 'bar' }, tabs, h('span', { class: 'muted grow' }, 'The inbox holds what still needs you. Done keeps the rest, and any of it can be reopened.')), h('div', { class: 'sup' }, list, pane)];
} };
