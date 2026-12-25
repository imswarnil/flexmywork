// Templates: the words of the emails we send by ourselves. One list, one form built from the fields
// the API names, and a preview of the real email beside it.
import { h, when, pill, button, confirm, input, area, field, counter, seg, empty, say } from '../ui.js';
import { api } from '../api.js';
import { open, paint } from '../shell.js';

// drafts: words typed but not saved, kept per template while you look at another
function draw(d, chosen, drafts = {}) {
  const all = d.templates || [];
  if (!all.length) return [empty('No templates yet.', 'The emails we send by ourselves show here once the API lists them.')];
  const t = all.find((x) => x.id === chosen) || all[0], draft = drafts[t.id] || {};
  const mark = pill('draft', 'Not saved yet'); mark.hidden = !drafts[t.id];
  const frame = h('iframe', { class: 'mail', title: 'Preview of ' + t.name, sandbox: '' }); frame.srcdoc = t.html || '';
  const f = {}, values = () => Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value]));
  let timer;
  const preview = (wait = 500) => { clearTimeout(timer); timer = setTimeout(async () => { try { frame.srcdoc = (await api('template-preview', { id: t.id, values: values() })).html; } catch { /* keeps the last preview */ } }, wait); };
  const rows = (t.fields || []).map((fl) => {
    const v = String(draft[fl.key] ?? fl.value ?? ''), long = fl.kind === 'paragraphs';
    const el = long ? area({ rows: Math.min(14, Math.max(4, Math.ceil(v.length / 60) + v.split('\n').length)), maxlength: fl.max }, v) : input({ value: v, maxlength: fl.max });
    f[fl.key] = el;
    el.addEventListener('input', () => { drafts[t.id] = values(); mark.hidden = false; preview(); });
    return field(fl.label, el, counter(el, { max: fl.max }, long ? 'Leave an empty line between paragraphs.' : ''));
  });
  if (drafts[t.id]) preview(0);
  const again = (r, word) => { delete drafts[t.id]; if (r.templates) paint(draw(r, t.id, drafts)); else open('templates'); say(word); };
  return [h('div', { class: 'tpl' },
    h('nav', { class: 'tpl-list', 'aria-label': 'Templates' }, all.map((x) => h('button', { class: 'tp', type: 'button', 'aria-current': String(x.id === t.id), onclick: () => { if (x.id !== t.id) paint(draw(d, x.id, drafts)); } },
      h('b', null, x.name), h('small', null, x.when), h('div', { class: 'chips' }, pill(x.changed ? 'changed' : 'original', x.changed ? 'Changed' : 'Original'), drafts[x.id] && pill('draft', 'Not saved yet'))))),
    h('form', { class: 'card', onsubmit: (e) => e.preventDefault() }, h('h2', null, t.name, mark),
      h('p', { class: 'muted' }, t.when),
      h('p', { class: 'muted' }, t.changed ? 'Your words, saved ' + when(t.updatedAt) + '.' : 'These are the original words.', ' Only the words change here. The design stays as it is.'),
      rows.length ? rows : h('p', { class: 'muted' }, 'This email has no words to change.'),
      h('div', { class: 'bar' }, button('Save', 'pri', async () => again(await api('template', { id: t.id, values: values() }), 'Saved. This email goes out with these words from now on.'), 'check'),
        confirm('Put the original words back', 'Really put them back?', async () => again(await api('template', { id: t.id, reset: true }), 'The original words are back.'), 'quiet'))),
    h('div', { class: 'card view' }, h('h2', null, 'Preview', seg([['', 'Wide'], ['phone', 'Phone']], '', (v) => { frame.className = 'mail ' + v; }, 'Width of the preview')), frame))];
}

export default { id: 'templates', title: 'Templates', icon: 'templates', lede: 'The emails we send by ourselves. Change the words and see the email before you save.', load: async () => draw(await api('templates')) };
