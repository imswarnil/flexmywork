import { h, when, chip, button, sure, say, dataTable } from '../ui.js';
import { api } from '../api.js';
import { open } from '../shell.js';

export default { id: 'guestbook', key: 'w', title: 'Guestbook', icon: 'guestbook', lede: 'Every note in the public guestbook. Taking one down keeps the person on the list.', load: async ({ item } = {}) => {
  const d = await api('wall');
  return [dataTable({ rows: d.notes, noun: 'notes', search: (n) => n.message, searchLabel: 'Search the notes', none: ['The guestbook is empty.', 'Notes people leave on the site show here.'], mark: item && ((n) => n.id === item),
    filters: [{ kind: 'seg', label: 'Picture', options: [['', 'All'], ['gif', 'With a GIF'], ['plain', 'Words only']], test: (n, v) => (v === 'gif') === !!n.gif }],
    columns: [
      { label: 'Note', cls: 'wrap', cell: (n) => h('p', { class: 'body' }, n.message) },
      { label: 'Picture', cell: (n) => n.gif ? chip('With a GIF') : h('span', { class: 'muted' }, 'none') },
      { label: 'Written', cls: 'nw', sort: (n) => n.createdAt || '', cell: (n) => when(n.createdAt) },
      { label: '', cls: 'acts', cell: (n) => button('Take down', 'stop', async () => {
        if (!(await sure({ title: 'Take this note down', go: 'Take it down', kind: 'stop', text: [h('blockquote', { class: 'quote' }, n.message), 'It leaves the public guestbook at once and its words are deleted. The person stays on the list. This cannot be undone.'] }))) return;
        await api('wall-remove', { id: n.id }); say('Note taken down.'); open('guestbook'); }, 'trash') },
    ] })];
} };
