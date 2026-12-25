import { h, num, when, pill, chip, button, seg, empty, area, spot } from '../ui.js';
import { api } from '../api.js';
import { open, badge } from '../shell.js';

const STATUS = { new: 'New', done: 'Done', answered: 'Answered' };

export default { id: 'messages', title: 'Messages', icon: 'messages', lede: 'From the contact form and the roadmap ideas.', load: async ({ item } = {}) => {
  const d = await api('messages');
  const count = (s) => d.messages.filter((m) => m.status === s).length;
  badge('messages', count('new'));
  if (!d.messages.length) return [empty('No messages yet.', 'What people send from the contact form and the roadmap shows here.')];
  const list = h('div', { class: 'msgs' });
  const one = (m) => {
    const text = area({ placeholder: 'Write your answer', rows: 2, 'aria-label': 'Answer to ' + m.name });
    return h('article', { class: 'card msg', 'data-id': m.id },
      h('header', null, h('span', { class: 'face', 'aria-hidden': 'true' }, String(m.name || '?').trim().slice(0, 1)),
        h('div', null, h('h3', null, m.name, pill(m.status, STATUS[m.status] || m.status), chip(m.topic || 'other')), h('p', { class: 'meta', title: m.email }, m.email)),
        h('time', null, when(m.createdAt))),
      h('p', { class: 'body' }, m.message),
      (m.replies || []).map((r) => h('div', { class: 'thread' }, h('small', null, 'You answered · ' + when(r.at)), h('p', { class: 'body' }, r.text))),
      text,
      h('div', { class: 'bar' }, button('Send answer', 'pri', async () => { await api('message-reply', { id: m.id, text: text.value }); open('messages'); }, 'send'),
        button(m.status === 'done' ? 'Mark new' : 'Mark done', 'quiet', async () => { await api('message', { id: m.id, status: m.status === 'done' ? 'new' : 'done' }); open('messages'); }, m.status === 'done' ? null : 'check')));
  };
  const draw = (s) => { const show = d.messages.filter((m) => !s || m.status === s); list.textContent = ''; list.append(...(show.length ? show.map(one) : [empty('Nothing here.', 'No message is in this state.')])); };
  draw('');
  if (item) spot([...list.children].find((el) => el.dataset.id === item));   // opened from a search result
  return [h('div', { class: 'bar' }, seg([['', `All ${num(d.messages.length)}`], ['new', `New ${num(count('new'))}`], ['answered', `Answered ${num(count('answered'))}`], ['done', `Done ${num(count('done'))}`]], '', draw, 'Which messages'),
      h('span', { class: 'muted grow' }, 'Your answer is sent from admin@flexmywork.com and kept here. What the person writes back arrives in that mailbox.')),
    list];
} };
