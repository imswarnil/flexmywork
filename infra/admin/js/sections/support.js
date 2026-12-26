// Support: what people write to us from inside the app, and our answers. A person sees the answer in
// the app, with a notification. One list of threads, and the open thread beside it.
import { h, num, when, pill, button, confirm, seg, empty, area, card } from '../ui.js';
import { api } from '../api.js';
import { badge } from '../shell.js';

const STATUS = { open: ['new', 'Waiting for us'], answered: ['answered', 'Answered'], closed: ['done', 'Closed'] };

export default { id: 'support', key: 's', title: 'Support', icon: 'support', lede: 'What people write from inside the app. They see your answer there.', load: async ({ item } = {}) => {
  const d = await api('support');
  let threads = d.threads, filter = '', current = '';
  const unread = () => threads.filter((t) => t.unread).length;
  badge('support', unread());
  if (!threads.length) return [empty('No one has written yet.', 'When someone sends a message from the app, it shows here and you can answer.')];
  const list = h('div', { class: 'sup-list', role: 'list' }), pane = h('div', { class: 'sup-pane' });
  const rowOf = (t) => h('button', { type: 'button', class: 'sup-row' + (t.unread ? ' unread' : ''), role: 'listitem', 'aria-current': String(t.id === current), onclick: () => show(t.id) },
    h('span', { class: 'face', 'aria-hidden': 'true' }, String(t.email || '?').slice(0, 1)),
    h('span', { class: 'who' }, h('b', { title: t.email }, t.email || 'No address'), h('small', null, `${num(t.count)} ${t.count === 1 ? 'message' : 'messages'} · ${when(t.lastAt)}`)),
    pill(STATUS[t.status][0], STATUS[t.status][1]), t.unread && h('i', { class: 'dot', title: 'Not opened yet' }));
  const drawList = () => { const rows = threads.filter((t) => !filter || t.status === filter); list.textContent = ''; list.append(...(rows.length ? rows.map(rowOf) : [h('p', { class: 'muted' }, 'No thread is in this state.')])); };
  const put = (t) => { threads = threads.map((x) => (x.id === t.id ? t : x)).sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt))); badge('support', unread()); drawList(); };
  async function show(id) {
    current = id; drawList();
    pane.textContent = ''; pane.append(h('p', { class: 'muted', role: 'status' }, 'Opening the thread'));
    let r;
    try { r = await api('support-thread', { id }); } catch (e) { if (e.message !== 'signed out') { pane.textContent = ''; pane.append(h('p', { class: 'alert', role: 'alert' }, e.message)); } return; }
    if (current !== id) return;
    put(r.thread);
    const t = r.thread, talk = h('div', { class: 'sup-talk', role: 'log', 'aria-label': 'Messages, oldest first' });
    const bubble = (m) => h('div', { class: 'bub ' + m.from }, h('small', null, (m.from === 'team' ? 'You' : 'They') + ' · ' + when(m.at)), h('p', { class: 'body' }, m.text));
    talk.append(...(r.messages.length ? r.messages.map(bubble) : [h('p', { class: 'muted' }, 'No messages in this thread.')]));
    const text = area({ rows: 3, maxlength: 4000, placeholder: 'Write your answer. They see it in the app.', 'aria-label': 'Your answer' });
    const send = button('Send answer', 'pri', async () => {
      if (!text.value.trim()) { text.focus(); throw new Error('Write your answer first.'); }
      const a = await api('support-reply', { id, text: text.value });
      talk.append(bubble(a.message)); text.value = ''; put(a.thread); head(a.thread); talk.scrollTop = talk.scrollHeight;
    }, 'send');
    text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send.click(); } });
    const top = h('header');
    const head = (x) => { top.textContent = ''; top.append(h('div', null, h('h3', null, x.email || 'No address', pill(STATUS[x.status][0], STATUS[x.status][1])), h('p', { class: 'muted' }, `First wrote ${when(x.createdAt)}. ` + (x.lastFrom === 'team' ? (x.seen ? 'They have seen your answer.' : 'They have not opened your answer yet.') : 'They wrote last.'))),
      x.status !== 'closed' && confirm('Close the thread', 'Really close it?', async () => { const c = await api('support-close', { id }); put(c.thread); head(c.thread); }, 'quiet', 'check')); };
    head(t);
    pane.textContent = '';
    pane.append(card(null, top, talk, text, h('div', { class: 'bar' }, send, h('span', { class: 'muted grow' }, 'Ctrl Enter sends. The person gets a notification in the app. Writing to a closed thread opens it again.'))));
    talk.scrollTop = talk.scrollHeight;
  }
  drawList();
  const start = threads.find((t) => t.id === item) || threads.find((t) => t.unread) || threads[0];
  show(start.id);
  const n = (s) => threads.filter((t) => t.status === s).length;
  return [h('div', { class: 'bar' }, seg([['', `All ${num(threads.length)}`], ['open', `Waiting for us ${num(n('open'))}`], ['answered', `Answered ${num(n('answered'))}`], ['closed', `Closed ${num(n('closed'))}`]], '', (v) => { filter = v; drawList(); }, 'Which threads'),
    h('span', { class: 'muted grow' }, 'Only the address a person signed in with is shown. Their work log is never read here.')),
    h('div', { class: 'sup' }, list, pane)];
} };
