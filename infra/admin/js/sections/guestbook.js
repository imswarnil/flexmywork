import { h, when, chip, confirm, dataTable } from '../ui.js';
import { api } from '../api.js';
import { open } from '../shell.js';

export default { id: 'guestbook', title: 'Guestbook', icon: 'guestbook', lede: 'Every note in the public guestbook. Taking one down keeps the person on the list.', load: async ({ item } = {}) => {
  const d = await api('wall');
  return [dataTable({ rows: d.notes, noun: 'notes', search: (n) => n.message, searchLabel: 'Search the notes', none: ['The guestbook is empty.', 'Notes people leave on the site show here.'], mark: item && ((n) => n.id === item),
    filters: [{ kind: 'seg', label: 'Picture', options: [['', 'All'], ['gif', 'With a GIF'], ['plain', 'Words only']], test: (n, v) => (v === 'gif') === !!n.gif }],
    columns: [
      { label: 'Note', cls: 'wrap', cell: (n) => h('p', { class: 'body' }, n.message) },
      { label: 'Picture', cell: (n) => n.gif ? chip('With a GIF') : h('span', { class: 'muted' }, 'none') },
      { label: 'Written', cls: 'nw', sort: (n) => n.createdAt || '', cell: (n) => when(n.createdAt) },
      { label: '', cls: 'acts', cell: (n) => confirm('Take down', 'Really take down?', async () => { await api('wall-remove', { id: n.id }); open('guestbook'); }, 'stop', 'trash') },
    ] })];
} };
