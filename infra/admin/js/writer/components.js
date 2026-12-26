// Saved components: a block, or a few together, kept under a name and put in anywhere. Putting one in copies its words.
// When the words of one are changed where they stand, we ask once whether the saved one should change too.
import { h, icon, fill, button, menuButton, ask, sure, say, fail, undo, wait } from '../ui.js';
import { serialize } from '../markdown.js';
import { componentKind } from './blocks.js';
import { api } from '../api.js';

export const KINDS = { title: ['Title', 'header'], picture: ['Picture', 'picture'], text: ['Text', 'text'], button: ['Button', 'cta'], video: ['Video', 'play'], mix: ['Several blocks', 'layers'] };
let list = null, asked = null;
export const components = {
  now: () => list || [],
  load: () => (asked ||= api('components').then((d) => { list = d.components || []; return list; }, (e) => { asked = null; throw e; })),
  set: (c) => { list = [c, ...(list || []).filter((x) => x.id !== c.id)]; asked = Promise.resolve(list); },
  drop: (id) => { list = (list || []).filter((x) => x.id !== id); asked = Promise.resolve(list); },
};
const bodyOf = (blocks) => serialize(blocks.map((b) => { const { comp, _n, ...x } = structuredClone(b); return { ...x, raw: null, gap: null }; }), 0);

/** Asks for a name and keeps these blocks. Gives back the component, or null. */
export async function saveComponent(blocks) {
  const body = bodyOf(blocks); if (!body.trim()) throw new Error('There is nothing in it yet.');
  const kind = componentKind(blocks), name = await ask({ title: 'Save as a component', text: 'Kept under a name, it can be put in any newsletter, template or post.', label: 'Name', placeholder: kind === 'button' ? 'Open the app button' : 'Closing note', go: 'Save it', icon: 'component', check: (v) => (v.length < 2 ? 'Give it a name.' : v.length > 60 ? 'Sixty letters at most.' : '') });
  if (!name) return null;
  const c = (await api('component-save', { name, kind, body })).component; components.set(c); say(`"${c.name}" is saved.`); return c;
}

/** A saved one was changed where it stands: a line under it asks, once, what that means. */
export function askChange(W, row, S, tag) {
  const group = S.rows().filter((r) => r._b.comp?.n === tag.n); if (S.el.querySelector(`.wr-ask[data-n="${tag.n}"]`)) return;
  const done = () => { box.remove(); };
  const box = h('div', { class: 'wr-ask', 'data-n': tag.n, contenteditable: 'false' }, icon('component', 16), h('span', null, 'You changed ', h('b', null, tag.name), '. Change the saved one too?'),
    button('Change it too', 'sm pri', async () => { const now = S.rows().filter((r) => r._b.comp?.n === tag.n), body = bodyOf(now.map((r) => r._b)), old = components.now().find((c) => c.id === tag.id); const c = (await api('component-save', { id: tag.id, name: tag.name, kind: componentKind(now.map((r) => r._b)), body })).component; components.set(c); done(); undo('The saved one is changed too. Places that already use it stay as they are.', async () => { if (old) components.set((await api('component-save', { id: old.id, name: old.name, kind: old.kind, body: old.body })).component); }); }),
    button('Only here', 'sm quiet', () => { S.rows().forEach((r) => { if (r._b.comp?.n === tag.n) delete r._b.comp; }); done(); W.panel(); }));
  (group.at(-1) || row).after(box);
}

/** The Saved tab at the left of the writer. */
export function savedPanel(W, { drag, end, put }) {
  const box = h('div', { class: 'stack-y tight' }); let which = '';
  const draw = () => {
    const all = components.now(), shown = all.filter((c) => !which || c.kind === which), kinds = [...new Set(all.map((c) => c.kind))];
    fill(box, !all.length ? h('div', { class: 'wr-none' }, icon('component', 22), h('b', null, 'Nothing saved yet'), h('p', null, 'Press the handle beside a block and choose "Save as a component". It is then here, for everything you write.'))
      : [kinds.length > 1 && h('div', { class: 'chips' }, [['', 'All'], ...kinds.map((k) => [k, (KINDS[k] || [k])[0]])].map(([k, name]) => h('button', { type: 'button', class: 'chip pick', 'aria-pressed': String(k === which), onclick: () => { which = k; draw(); } }, name))),
        ...shown.map((c) => { const [name, ic] = KINDS[c.kind] || KINDS.mix;
          const main = h('button', { type: 'button', class: 'wr-saved', draggable: 'true', onclick: () => put(c) }, h('i', null, icon(ic, 16)), h('span', null, h('b', null, c.name), h('small', null, name)));
          main.addEventListener('dragstart', (e) => { drag(c); e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', ''); }); main.addEventListener('dragend', end);
          return h('div', { class: 'wr-saved-row' }, main, menuButton('More', () => [{ label: 'Put it in', icon: 'plus', run: () => put(c) }, { label: 'Rename', icon: 'edit', run: async () => { const n = await ask({ title: 'Rename the component', label: 'Name', value: c.name, go: 'Rename', check: (v) => (v.length < 2 ? 'Give it a name.' : '') }); if (!n) return; components.set((await api('component-save', { id: c.id, name: n, kind: c.kind, body: c.body })).component); draw(); } }, '-',
            { label: 'Delete', icon: 'trash', danger: true, run: async () => { if (!await sure({ title: `Delete "${c.name}"`, text: 'Places that already use it keep their words.', go: 'Delete', kind: 'stop' })) return; await api('component-remove', { id: c.id }); components.drop(c.id); draw(); say('Component deleted.'); } }], { icon: 'more', only: true, side: 'end' })); })]);
  };
  if (components.now().length) draw(); else { fill(box, wait('Reading the saved ones')); }
  components.load().then(draw, (e) => { fill(box, h('p', { class: 'muted small' }, e.message)); fail(e); });
  return box;
}
