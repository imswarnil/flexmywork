// Templates: a gallery of every email we can send, each shown as it really looks. Two sorts: the ones we send by ourselves
// (their words can change, their design is ours) and yours (words, look, everything). All open in the same writer.
// The email with the sign-in code is a third sort: the sign-in service sends it, so it is edited as code.
import { h, ago, pill, chip, icon, button, iconButton, menuButton, input, area, field, counter, empty, say, seg, sure, ask, copy, fill, select, undo, grows, menu } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions, crumb, full, leaving } from '../shell.js';
import { writer } from '../editor.js';
import { mailHead, mailThumb, themePanel, THEME } from '../mail.js';

const SIGNIN = 'signin', KIND_ICON = { newsletter: 'newsletter', case: 'cases', journey: 'journeys', 'one-to-one': 'user', outreach: 'outreach' };
const kindName = (d, k) => (d.kinds || []).find((x) => x.id === k)?.name || k;
const starter = { newsletter: 'Hello,\n\nWrite here what is new.', case: 'Hi {first},\n\n{answer}\n\nFlexmywork', journey: 'Hi {first},\n\nWrite here what you want to say.', 'one-to-one': 'Hi {first},\n\nWrite here what you want to say.', outreach: 'Hi {first},\n\nI found you through {found}.' };
const strip = ({ id, name, kind, subject, preheader, heading, body, theme }) => ({ ...(id ? { id } : {}), name, kind, subject, preheader, heading, body, theme });

// ---- the gallery ----
function gallery(d) {
  let which = '';
  const box = h('div', { class: 'tpl-grid' }), q = h('input', { type: 'search', placeholder: 'Find a template', 'aria-label': 'Find a template' });
  const again = async () => { Object.assign(d, await api('templates')); draw(); };
  const copyIt = async (id, name) => { const n = await ask({ title: 'Copy this template', label: 'Name of the copy', value: `${name} copy`, go: 'Make the copy', check: (v) => (v.length < 2 ? 'Give it a name.' : '') }); if (!n) return; const t = (await api('template-copy', { id, name: n })).template; say(`"${t.name}" is made.`); open('templates', t.id); };
  const rename = async (t) => { const n = await ask({ title: 'Rename the template', label: 'Name', value: t.name, go: 'Rename', check: (v) => (v.length < 2 ? 'Give it a name.' : '') }); if (!n) return; await api('template-save', { ...strip(t), name: n }); await again(); };
  const archive = async (t, on) => { await api('template-archive', { id: t.id, on }); await again(); undo(on ? 'Moved to the archive.' : 'Back in the gallery.', async () => { await api('template-archive', { id: t.id, on: !on }); await again(); }); };
  const remove = async (t) => { if (!await sure(t.ready ? { title: 'Put it back as it came?', text: 'Your changes to it are gone.', go: 'Put it back', kind: 'stop' } : { title: `Delete "${t.name}"?`, text: 'It is gone for good. Emails already sent stay as they are.', go: 'Delete', kind: 'stop' })) return; await api('template-remove', { id: t.id }); await again(); say(t.ready ? 'It is as it came.' : 'Template deleted.'); };
  const tile = ({ id, name, about, look, pills, items }) => { const go = () => open('templates', id); return h('article', { class: 'tpl-card' }, h('button', { type: 'button', class: 'tpl-pic', 'aria-label': `Open ${name}`, onclick: go }, look), h('footer', null, h('div', null, h('b', { class: 'cut' }, name), h('small', { class: 'cut' }, about)), h('div', { class: 'tpl-end' }, pills, items && menuButton('More', items, { icon: 'more', only: true, side: 'end' })))); };
  const draw = () => {
    const w = q.value.toLowerCase().trim(), has = (...t) => t.join(' ').toLowerCase().includes(w), mine = d.custom.filter((t) => (which === 'archive' ? t.archived : !t.archived && (!which || t.kind === which)) && has(t.name, t.subject)), ours = which ? [] : (d.templates || []).filter((t) => has(t.name, t.when));
    const cards = [...ours.map((t) => tile({ id: t.id, name: t.name, about: t.when, look: mailThumb(async () => t.html || (await api('template-preview', { id: t.id })).html), pills: t.changed ? pill('changed', 'Changed') : null, items: () => [{ label: 'Edit the words', icon: 'edit', run: () => open('templates', t.id) }, { label: 'Copy to a new one', icon: 'copy', run: () => copyIt(t.id, t.name) }, { label: 'Send it to me', icon: 'mail', run: async () => { await api('template-test', { id: t.id, saved: true }); say('Test sent to your address.'); } }] })),
      ...(!which && d.signin && has('sign-in code') ? [tile({ id: SIGNIN, name: 'Sign-in code', about: 'Sent by the sign-in service at every sign-in.', look: h('div', { class: 'mail-thumb plain' }, icon('lock', 26), h('b', null, d.signin.sampleCode || '123456')), pills: d.signin.error ? pill('off', 'Not read') : d.signin.isOriginal ? null : pill('changed', 'Changed') })] : [])];
    const yours = mine.map((t) => tile({ id: t.id, name: t.name, about: t.subject || 'No subject yet', look: mailThumb(async () => (await api('template-look', { id: t.id })).html), pills: chip(kindName(d, t.kind), KIND_ICON[t.kind]),
      items: () => [{ label: 'Edit', icon: 'edit', run: () => open('templates', t.id) }, { label: 'Copy', icon: 'copy', run: () => copyIt(t.id, t.name) }, { label: 'Rename', icon: 'text', run: () => rename(t) }, { label: 'Send it to me', icon: 'mail', run: async () => { await api('template-try', { id: t.id }); say('Test sent to your address.'); } }, '-', { label: t.archived ? 'Take out of the archive' : 'Archive', icon: 'archive', run: () => archive(t, !t.archived) }, ...(t.ready ? (t.changed ? [{ label: 'Put it back as it came', icon: 'undo', danger: true, run: () => remove(t) }] : []) : [{ label: 'Delete', icon: 'trash', danger: true, run: () => remove(t) }])] }));
    fill(box, yours.length ? h('section', null, h('div', { class: 'sec' }, h('h2', null, which === 'archive' ? 'In the archive' : 'Yours'), h('p', { class: 'muted' }, 'Change the words, the blocks and the look.')), h('div', { class: 'tpl-cards' }, yours)) : null,
      cards.length ? h('section', null, h('div', { class: 'sec' }, h('h2', null, 'Sent by themselves'), h('p', { class: 'muted' }, 'The words are yours to change. To change the look, make a copy.')), h('div', { class: 'tpl-cards' }, cards)) : null,
      !yours.length && !cards.length && empty(w ? 'No template like that.' : which === 'archive' ? 'The archive is empty.' : 'None of this kind yet.', w ? '' : 'Make the first one with the button at the top.', null, 'templates'));
  };
  q.addEventListener('input', draw);
  const bar = h('div', { class: 'bar' }, h('span', { class: 'search' }, icon('search', 15), q), seg([['', 'All'], ...(d.kinds || []).map((k) => [k.id, k.name]), ['archive', 'Archive']], '', (v) => { which = v; draw(); }, 'Kind'));
  const fresh = button('New template', 'pri', () => menu(fresh, [{ title: 'What is it for?' }, ...(d.kinds || []).map((k) => ({ label: k.name, icon: KIND_ICON[k.id], run: () => editTemplate(d, { name: `New: ${k.name.toLowerCase()}`, kind: k.id, subject: '', preheader: '', heading: '', body: starter[k.id] || '', theme: { ...THEME } }) }))], { side: 'end' }), 'plus');
  actions(fresh); draw(); return [bar, box];
}

// the two code views: the words as Markdown, which can be changed, and the finished HTML, to read
const codeTab = (w, look) => () => { const src = area({ class: 'code', rows: 16, spellcheck: 'false', 'aria-label': 'The words as Markdown' }, w().value()), built = h('pre', { class: 'built', tabindex: '0', hidden: '' });
  return [field('The words, as Markdown', src, 'The blocks are kept as this text.'), h('div', { class: 'bar' }, button('Use this text', 'sm pri', () => { w().set(src.value); say('The blocks show your text.'); }, 'check'), button('Read it again', 'sm', () => { src.value = w().value(); }, 'refresh')),
    h('div', { class: 'bar' }, button('Show the finished HTML', 'sm', async () => { built.textContent = await look(w().value()); built.hidden = false; }, 'html'), button('Copy it', 'sm quiet', async () => copy(await look(w().value()), 'HTML'), 'copy')), built]; };

/** The page that edits one of your templates. t without an id is a new one. back: where Back goes. */
export function editTemplate(d, t, { back = () => open('templates'), backWords = 'Back to the templates' } = {}) {
  let id = t.id, theme = { ...THEME, ...t.theme }, name = t.name, kind = t.kind, w;
  const changed = () => { w.touch(); w.poke(); }, head = mailHead(t, changed, { headingHint: 'Big line at the top, if you want one' });
  const now = (md = w.value()) => ({ ...(id ? { id } : {}), name, kind, ...head.get(), body: md, theme });
  const fields = () => (d.fields || []).filter((f) => f.kinds.includes(kind));
  const look = async (md) => (await api('template-look', { template: now(md) })).html;
  const check = () => { const no = head.need(); if (no) { head.focus(); throw new Error(no); } const p = w.problems(); if (p.length) throw new Error(p[0]); };
  const store = async () => { const made = !id, r = (await api('template-save', now())).template; id = r.id; if (made && w.el.isConnected && location.hash.startsWith('#templates')) history.replaceState(null, '', '#templates/' + id); };
  const nameIn = input({ value: name, maxlength: 80 }); nameIn.addEventListener('input', () => { name = nameIn.value.trim(); crumb(name || 'No name'); changed(); });
  const about = () => [field('Name', nameIn, 'Only you see it.'), field('Used for', select((d.kinds || []).map((k) => [k.id, k.name, KIND_ICON[k.id]]), kind, { label: 'Used for', wide: true, search: false, onPick: (v) => { kind = v; changed(); show(); } })), box];
  const box = h('div', { class: 'stack-y tight' }), show = () => { const l = fields(); fill(box, l.length ? [h('p', { class: 'f-label' }, 'Filled in when it is sent'), h('div', { class: 'facts tight' }, l.flatMap((f) => [h('dt', null, h('code', null, `{${f.key}}`)), h('dd', null, f.label)])), h('p', { class: 'muted small' }, 'Put them in with "Fill in" above the paper.')] : null); }; show();
  w = writer({ kind: 'email', full: true, stored: !!id, value: t.body || '', theme, top: head.top, head: head.head, tokens: [...new Set((d.fields || []).map((f) => `{${f.key}}`))], preview: look,
    save: async () => { const no = (name.length < 2 && 'Give it a name.') || head.need() || w.problems(true)[0]; if (no) return no; await store(); },
    aside: [['Template', 'templates', about], ['Look', 'palette', () => themePanel(theme, (x) => { theme = x; w.setTheme(x); changed(); }, { fonts: d.fonts })], ['Code', 'code2', codeTab(() => w, look)]],
    bar: { left: [iconButton(backWords, 'back', back)], right: [button('Test to me', '', async () => { check(); await api('template-try', { template: now() }); say('Test sent to your address.'); }, 'mail'), button('Done', 'pri', async () => { if (w.dirty()) { check(); await store(); w.setState('saved'); } back(); }, 'check')] } });
  full(true); crumb(name); leaving(() => { const ok = !w.dirty(); if (ok) w.stop(); return ok; }); paint([w.el]); w.show('own0'); if (!t.subject) head.focus();
}

// ---- one we send by itself: its words in the writer, its own fields at the side, saved when you say so ----
function builtIn(d, t) {
  const main = t.fields.find((x) => x.kind === 'body'), inPlace = ['subject', 'preheader', 'heading'], others = t.fields.filter((x) => x !== main && !inPlace.includes(x.key)), of = (k) => t.fields.find((x) => x.key === k), marks = t.placeholders || [];
  let w; const f = {}, s = {}, changed = () => { w.touch(); w.setState('dirty', 'Press Save, and this email goes out with these words.'); w.poke(); };
  const head = mailHead({ subject: of('subject')?.value, preheader: of('preheader')?.value, heading: of('heading')?.value }, changed, { heading: !!of('heading'), preheader: !!of('preheader') });
  const values = (md = w.value()) => ({ ...head.get(), ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])), ...(main ? { [main.key]: md } : {}) }), samples = () => Object.fromEntries(Object.entries(s).map(([k, el]) => [k, el.value]));
  const rows = others.map((x) => { const long = x.kind === 'paragraphs', el = long ? grows(area({ rows: 8, maxlength: x.max }, x.value || '')) : input({ value: x.value || '', maxlength: x.max }); f[x.key] = el; el.addEventListener('input', changed); return field(x.label, el, counter(el, { max: x.max }, long ? 'An empty line between paragraphs.' : '')); });
  const sampleRows = marks.map((p) => { const el = p.long ? area({ rows: 3, maxlength: 2000 }, p.sample || '') : input({ value: p.sample || '', maxlength: 200 }); s[p.key] = el; el.addEventListener('input', () => w.poke()); return field(p.label, el); });
  const look = async (md) => (await api('template-preview', { id: t.id, values: values(md), samples: samples() })).html;
  const check = () => { const no = head.need(); if (no) { head.focus(); throw new Error(no); } const p = w.problems(); if (p.length) throw new Error(p[0]); };
  const done = (r, word) => { w.setState('saved'); leaving(null); w.stop(); say(word); if (r.templates) Object.assign(d, { templates: r.templates }); const x = d.templates.find((y) => y.id === t.id); if (r.templates && x) builtIn(d, x); else open('templates', t.id); };
  const about = () => [h('div', { class: 'note-box' }, icon('clock', 16), h('span', null, t.when)), ...rows, h('p', { class: 'muted small' }, 'The design is the one all our emails share. For another look, copy it in the gallery.'), t.changed && h('p', { class: 'muted small' }, `Your words, saved ${ago(t.updatedAt)}.`),
    t.changed && button('Put the first words back', 'stop', async () => { if (await sure({ title: 'Put the first words back?', text: 'Your words for this email are gone.', go: 'Put them back', kind: 'stop' })) done(await api('template', { id: t.id, reset: true }), 'The words it came with are back.'); }, 'undo')];
  w = writer({ kind: 'email', full: true, value: main?.value || '', top: head.top, head: head.head, tokens: marks.filter((p) => p.key !== 'message').map((p) => `{${p.key}}`), preview: look, onChange: () => w?.setState('dirty', 'Press Save, and this email goes out with these words.'),
    aside: [['Email', 'mail', about], ...(marks.length ? [['Samples', 'user', () => [h('p', { class: 'muted small' }, 'What stands in for the words in {braces}, in the preview and the test.'), ...sampleRows]]] : []), ['Code', 'code2', codeTab(() => w, look)]],
    bar: { left: [iconButton('Back to the templates', 'back', () => open('templates'))], right: [button('Test to me', '', async () => { check(); await api('template-test', { id: t.id, values: values(), samples: samples() }); say('Test sent to your address.'); }, 'mail'), button('Save', 'pri', async () => { check(); done(await api('template', { id: t.id, values: values() }), 'Saved. This email goes out with these words from now on.'); }, 'check')] } });
  full(true); crumb(t.name); leaving(() => { const ok = !w.dirty(); if (ok) w.stop(); return ok; }); paint([w.el]); w.show('own0');
}

// ---- the sign-in code: a subject and a message, as text or HTML, with the real thing beside it ----
function signinPage(si) {
  crumb('Sign-in code', { lede: 'Sent by the sign-in service after the password. It carries the code that lets a person in.' });
  if (si.error) return [h('p', { class: 'alert', role: 'alert' }, 'The sign-in email could not be read: ' + si.error)];
  const mark = si.placeholder, max = si.limits?.message || 20000, subject = input({ value: si.subject, maxlength: si.limits?.subject || 140 }), code = area({ class: 'code', rows: 18, maxlength: max, spellcheck: 'false' }, si.message);
  const frame = h('iframe', { class: 'mail', title: 'The sign-in email, with a made-up code', sandbox: '' }), messageF = field('The message', code, counter(code, { max }, 'Plain text or HTML.')), first = subject.value + code.value; let saved = false;
  const wrong = () => { const n = code.value.split(mark).length - 1; return n === 0 ? `The message must hold ${mark}. That is where the code goes: without it nobody can sign in.` : n > 1 ? `The message holds ${mark} ${n} times. Keep it once.` : ''; };
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const draw = () => { const m = code.value, made = m.split(mark).join(si.sampleCode); frame.srcdoc = /<[a-zA-Z!][^>]*>/.test(m) ? made : `<body style="margin:0;padding:28px;font:15px/1.6 system-ui,sans-serif;color:#14161a;white-space:pre-wrap">${esc(made)}</body>`; };
  subject.addEventListener('input', draw); code.addEventListener('input', () => { draw(); const w = wrong(); if (w) messageF.querySelector('.f-bad').textContent = ''; });
  const check = () => { if (!subject.value.trim()) { subject.focus(); throw new Error('Write a subject.'); } const w = wrong(); if (w) { messageF.error(w); throw new Error(w); } };
  leaving(() => saved || subject.value + code.value === first); draw();
  actions(button('Send a test to me', '', async () => { check(); await api('signin-email-test', { subject: subject.value, message: code.value }); say('Test sent to your address, with a made-up code.'); }, 'mail'), button('Save', 'pri', async () => { check(); if (!await sure({ title: 'Change the sign-in email', text: `Everyone who signs in gets this email from now on. The code goes where ${mark} stands.`, go: 'Change it' })) return; await api('signin-email', { subject: subject.value, message: code.value }); saved = true; say('Saved. The next sign-in code arrives in this email.'); open('templates', SIGNIN); }, 'check'));
  return [h('div', { class: 'signin-two' }, h('div', { class: 'card stack-y' }, field('Subject', subject, { icon: 'mail' }), messageF,
    h('div', { class: 'bar' }, button(`Put ${mark} here`, 'sm', () => { code.setRangeText(mark, code.selectionStart, code.selectionEnd, 'end'); code.focus(); draw(); }, 'plus'), h('span', { class: 'grow' }), !si.isOriginal && button('Put the first words back', 'sm stop', async () => { if (!await sure({ title: 'Put the first words back?', text: 'Your words for this email are gone.', go: 'Put them back', kind: 'stop' })) return; await api('signin-email', { reset: true }); saved = true; say('The first words are back.'); open('templates', SIGNIN); }, 'undo')),
    h('div', { class: 'note-box' }, icon('info', 16), h('span', null, h('code', null, mark), ' is where the code goes. It must stay, once. This email does not use the design of the others: what is here is all of it.'))),
    h('div', { class: 'card stack-y tight' }, h('h2', null, 'As it arrives'), frame))];
}

export default { lede: 'Every email we can send, as it looks. Open one to change it, or copy it to start a new one.', commands: [['Make a new template', 'New template', 'plus']], load: async ({ item } = {}) => {
  const [d, signin] = await Promise.all([api('templates'), api('signin-email').catch((e) => { if (e.message === 'signed out') throw e; return { error: e.message }; })]);
  Object.assign(d, { signin, custom: d.custom || [] });
  if (item === SIGNIN) return signinPage(signin);
  const mine = item && d.custom.find((t) => t.id === item), ours = item && d.templates.find((t) => t.id === item);
  if (mine || ours) { setTimeout(() => (mine ? editTemplate(d, mine) : builtIn(d, ours))); return []; }
  return gallery(d);
} };
