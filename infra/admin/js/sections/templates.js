// Templates: the emails we send by ourselves. Each one is written in the same writer as the blog and the
// newsletter, with the real email beside it (desktop or phone, light or dark), sample values for the words
// in {braces}, a test to your own address, and a way back to the words it came with.
import { h, when, pill, card, button, confirm, input, area, field, counter, empty, say, seg, sure, copy } from '../ui.js';
import { api } from '../api.js';
import { open, paint } from '../shell.js';
import { writer } from '../editor.js';

// drafts: words typed but not saved, kept per template while you look at another
const SIGNIN = 'signin';
function draw(d, chosen, drafts = {}) {
  if (chosen === SIGNIN && d.signin) return signinPage(d, drafts);
  const all = d.templates || [];
  if (!all.length) return [empty('No templates yet.', 'The emails we send by ourselves show here once the API lists them.')];
  const t = all.find((x) => x.id === chosen) || all[0], draft = drafts[t.id] || { values: {}, samples: {} };
  const main = (t.fields || []).find((x) => x.kind === 'body'), others = (t.fields || []).filter((x) => x !== main), marks = (t.placeholders || []);
  const f = {}, s = {};
  const values = (md) => ({ ...Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])), ...(main ? { [main.key]: md ?? w.value() } : {}) });
  const samples = () => Object.fromEntries(Object.entries(s).map(([k, el]) => [k, el.value]));
  const tab = (x) => h('button', { class: 'tp', type: 'button', 'aria-current': String(x.id === t.id), onclick: () => { if (x.id !== t.id) paint(draw(d, x.id, drafts)); } },
    h('b', null, x.name), h('small', null, x.when), h('div', { class: 'chips' }, pill(x.changed ? 'changed' : 'original', x.changed ? 'Changed' : 'Original'), drafts[x.id]?.dirty && pill('draft', 'Not saved yet')));
  const list = listOf(d, t.id, drafts, tab);
  const touch = (dirty = true) => { drafts[t.id] = { values: values(), samples: samples(), dirty: dirty || drafts[t.id]?.dirty, code: codeView, samplesOpen: drafts[t.id]?.samplesOpen }; if (dirty) w?.setState('dirty', 'Press Save and this email goes out with these words.'); w?.poke(); };
  const look = async (md) => (await api('template-preview', { id: t.id, values: values(md), samples: samples() })).html;
  // the other fields first, so the writer can read them when it draws its first preview
  const rows = others.map((fl) => {
    const v = String(draft.values[fl.key] ?? fl.value ?? ''), long = fl.kind === 'paragraphs';
    const el = long ? area({ rows: Math.min(12, Math.max(4, Math.ceil(v.length / 70) + v.split('\n').length)), maxlength: fl.max }, v) : input({ value: v, maxlength: fl.max });
    f[fl.key] = el;
    el.addEventListener('input', () => touch());
    return field(fl.label, el, counter(el, { max: fl.max }, long ? 'Leave an empty line between paragraphs.' : ''));
  });
  let codeView = draft.code === true;
  const sampleRows = marks.map((p) => {
    const v = String(draft.samples[p.key] ?? p.sample ?? ''), el = p.long ? area({ rows: 3, maxlength: 2000 }, v) : input({ value: v, maxlength: 200 });
    s[p.key] = el;
    el.addEventListener('input', () => touch(false));
    return field(p.label, el);
  });
  const sampleBox = marks.length ? h('details', { class: 'card samples', ...(draft.samplesOpen ? { open: '' } : {}), ontoggle: (e) => { (drafts[t.id] ||= { values: {}, samples: {} }).samplesOpen = e.target.open; } }, h('summary', null, 'Sample values: what stands in for the words in {braces}'), h('p', { class: 'muted' }, 'The words in {braces} are filled in when the email is sent. The preview and the test use these.'), ...sampleRows) : null;
  // the code view: the same words as plain Markdown, for anything the blocks do not reach
  const src = main && area({ class: 'code', rows: 18, maxlength: main.max, spellcheck: 'false', 'aria-label': 'The words as Markdown' }, String(draft.values[main.key] ?? main.value ?? ''));
  const w = main && (codeView ? { el: h('div', { class: 'codeview' }, h('p', { class: 'muted' }, 'The words as they are kept: plain Markdown. Change them here, then go back to Write to see the blocks.'), src), value: () => src.value, poke: () => {}, problems: () => [], focus: () => src.focus(), setState: () => {} }
    : writer({ kind: 'email', value: String(draft.values[main.key] ?? main.value ?? ''), tokens: marks.filter((p) => p.key !== 'message').map((p) => `{${p.key}}`), onChange: () => touch(), preview: look, beside: sampleBox }));
  if (codeView) src.addEventListener('input', () => touch());
  const flip = main && seg([['', 'Write'], ['code', 'Code']], codeView ? 'code' : '', (v) => { touch(false); drafts[t.id].code = v === 'code'; paint(draw(d, t.id, drafts)); }, 'Blocks or code');
  const built = h('pre', { class: 'built', tabindex: '0', 'aria-label': 'The HTML of this email' });
  const showBuilt = async (e) => { if (!e.target.open) return; built.textContent = 'Building'; try { built.textContent = await look(); } catch (err) { built.textContent = err.message; } };
  if (w) w.setState(draft.dirty ? 'dirty' : 'saved', draft.dirty ? 'Press Save and this email goes out with these words.' : t.changed ? 'Your words, saved ' + when(t.updatedAt) + '.' : 'These are the words it came with.');
  const again = (r, word) => { delete drafts[t.id]; if (r.templates) paint(draw({ ...r, signin: d.signin }, t.id, drafts)); else open('templates'); say(word); };
  const check = () => { const p = w ? w.problems() : []; if (p.length) throw new Error(p[0]); };
  const inbox = rows.filter((_, i) => others[i].kind === 'line'), longer = rows.filter((_, i) => others[i].kind !== 'line');
  return [h('div', { class: 'tpl2' }, list,
    h('div', { class: 'doc' },
      h('form', { class: 'card inbox', onsubmit: (e) => e.preventDefault() }, h('h2', null, t.name, pill(t.changed ? 'changed' : 'original', t.changed ? 'Changed' : 'Original')),
        h('p', { class: 'muted' }, t.when, ' The design stays as it is. The words are yours.'),
        inbox.length ? h('div', { class: inbox.length > 2 ? 'three' : 'line' }, inbox) : null),
      main ? h('div', { class: 'bar' }, flip, h('span', { class: 'muted grow' }, 'Write with blocks, or open the same words as code.')) : null,
      w ? w.el : h('p', { class: 'muted' }, 'This email has no words to change.'),
      codeView ? sampleBox : null,
      longer.length ? card('More words in this email', ...longer) : null,
      h('details', { class: 'card built-box', ontoggle: showBuilt }, h('summary', null, 'How it is built: the HTML that is sent'),
        h('p', { class: 'muted' }, 'Your words are placed inside the one design all our emails share (services/api/src/emails/layout.mjs). The design is not changed from here. This is the finished email, with the sample values.'),
        h('div', { class: 'bar' }, button('Copy the HTML', 'sm', () => copy(built.textContent, 'HTML'), 'copy')), built),
      h('div', { class: 'savebar' }, pill(t.changed ? 'changed' : 'original', t.changed ? 'Changed' : 'Original'),
        h('span', { class: 'muted grow' }, t.changed ? 'Your words go out now. Saved ' + when(t.updatedAt) + '.' : 'The words it came with go out now.'),
        confirm('Reset to default', 'Really put the first words back?', async () => again(await api('template', { id: t.id, reset: true }), 'The words it came with are back.'), 'quiet'),
        button('Send a test to me', '', async () => { check(); await api('template-test', { id: t.id, values: values(), samples: samples() }); say('Test sent to your address, with the words on this page.'); }, 'send'),
        button('Save', 'pri', async () => { check(); again(await api('template', { id: t.id, values: values() }), 'Saved. This email goes out with these words from now on.'); }, 'check'))))];
}

export default { id: 'templates', key: 't', title: 'Templates', icon: 'templates', lede: 'The emails we send by ourselves. Write the words, see the email, send yourself a test.', load: async ({ item } = {}) => {
  const [d, signin] = await Promise.all([api('templates'), api('signin-email').catch((e) => { if (e.message === 'signed out') throw e; return { error: e.message }; })]);
  return draw({ ...d, signin }, item);
} };

// the list on the left: our own emails, then the one the sign-in service sends
function listOf(d, chosen, drafts, tab) {
  const si = d.signin, go = () => { if (chosen !== SIGNIN) paint(draw(d, SIGNIN, drafts)); };
  return h('nav', { class: 'tpl-list', 'aria-label': 'Templates' }, (d.templates || []).map(tab),
    si && h('button', { class: 'tp', type: 'button', 'aria-current': String(chosen === SIGNIN), onclick: go }, h('b', null, 'Sign-in code'), h('small', null, 'Sent by the sign-in service at every sign-in, with the code.'),
      h('div', { class: 'chips' }, si.error ? pill('off', 'Could not be read') : pill(si.isOriginal ? 'original' : 'changed', si.isOriginal ? 'Original' : 'Changed'), drafts[SIGNIN]?.dirty && pill('draft', 'Not saved yet'))));
}

// The email with the sign-in code. It is not one of ours: the sign-in service sends it, from a subject and a
// message kept in its settings. So it is edited as code, with the real thing beside it.
function signinPage(d, drafts) {
  const si = d.signin, draft = drafts[SIGNIN] || {};
  const tab = (x) => h('button', { class: 'tp', type: 'button', 'aria-current': 'false', onclick: () => paint(draw(d, x.id, drafts)) }, h('b', null, x.name), h('small', null, x.when), h('div', { class: 'chips' }, pill(x.changed ? 'changed' : 'original', x.changed ? 'Changed' : 'Original'), drafts[x.id]?.dirty && pill('draft', 'Not saved yet')));
  const list = listOf(d, SIGNIN, drafts, tab);
  if (si.error) return [h('div', { class: 'tpl2' }, list, h('div', { class: 'doc' }, h('p', { class: 'alert', role: 'alert' }, 'The sign-in email could not be read: ' + si.error)))];
  const mark = si.placeholder, max = si.limits?.message || 20000;
  const subject = input({ value: draft.subject ?? si.subject, maxlength: si.limits?.subject || 140 });
  const code = area({ class: 'code', rows: 20, maxlength: max, spellcheck: 'false', 'aria-label': 'The message, as text or HTML' }, draft.message ?? si.message);
  const frame = h('iframe', { class: 'mail', title: 'The sign-in email, with a made-up code', sandbox: '' }), state = h('p', { class: 'muted', role: 'status' });
  // what the server would say, said at once: the code must be there, once
  const wrong = () => { const n = code.value.split(mark).length - 1; return !subject.value.trim() ? 'Write a subject.' : n === 0 ? `The message must hold ${mark}. That is where the code goes: without it nobody can sign in.` : n > 1 ? `The message holds ${mark} ${n} times. Keep it once.` : ''; };
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const paintFrame = () => {
    const m = code.value, html = /<[a-zA-Z!][^>]*>/.test(m), made = m.split(mark).join(si.sampleCode);
    frame.srcdoc = html ? made : `<body style="margin:0;padding:28px;font:15px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#14161a;white-space:pre-wrap">${esc(made)}</body>`;
    const w = wrong(); state.textContent = w || (html ? 'Read as HTML.' : 'Read as plain text. Start a line with a tag, such as <p>, and it is read as HTML.'); state.className = w ? 'alert' : 'muted';
  };
  const touch = () => { drafts[SIGNIN] = { subject: subject.value, message: code.value, dirty: true }; paintFrame(); };
  subject.addEventListener('input', touch); code.addEventListener('input', touch);
  const check = () => { const w = wrong(); if (w) { code.focus(); throw new Error(w); } };
  const done = (r, word) => { delete drafts[SIGNIN]; say(word); paint(draw({ ...d, signin: r }, SIGNIN, drafts)); };
  const save = async () => { check();
    if (!(await sure({ title: 'Change the sign-in email', text: 'Everyone who signs in gets this email from now on, in the app and here. The code goes where ' + mark + ' stands. Every other sign-in setting is read first and written back as it was.', go: 'Change it' }))) return;
    done(await api('signin-email', { subject: subject.value, message: code.value }), 'Saved. The next sign-in code arrives in this email.'); };
  const view = seg([['', 'Desktop'], ['phone', 'Phone']], '', (v) => frame.classList.toggle('phone', v === 'phone'), 'Width of the preview');
  paintFrame();
  return [h('div', { class: 'tpl2' }, list, h('div', { class: 'doc' },
    h('div', { class: 'card inbox' }, h('h2', null, 'Sign-in code', pill(si.isOriginal ? 'original' : 'changed', si.isOriginal ? 'Original' : 'Changed')),
      h('p', { class: 'muted' }, 'Sent at every sign-in, after the password. It carries the code that lets a person in.'),
      h('div', { class: 'how' }, h('b', null, 'How this email is built'),
        h('ul', null, h('li', null, 'It is not sent by our own code. The sign-in service sends it, from a subject and a message kept in its settings.'),
          h('li', null, 'The message is plain text or HTML. ', h('code', null, mark), ' is where the service puts the code. It must stay, once.'),
          h('li', null, 'It does not use the design of our other emails. What you write here is the whole email, so keep it small: mail apps cut long ones.'),
          h('li', null, 'The preview shows ', h('code', null, si.sampleCode), ' in place of the code. A real code has six digits and works for a few minutes.'))),
      field('Subject', subject, counter(subject, { max: si.limits?.subject || 140 }))),
    h('div', { class: 'codepanes' },
      h('div', { class: 'codeview' }, h('div', { class: 'wr-viewbar' }, h('span', { class: 'muted' }, 'The message, as text or HTML'), h('span', { class: 'grow' }), button('Put ' + mark + ' here', 'sm', () => { code.setRangeText(mark, code.selectionStart, code.selectionEnd, 'end'); code.focus(); touch(); })), code, h('small', null, counter(code, { max }, ''))),
      h('div', { class: 'wr-view' }, h('div', { class: 'wr-viewbar' }, h('span', { class: 'muted' }, 'As it arrives'), h('span', { class: 'grow' }), view), frame, state)),
    h('div', { class: 'savebar' }, pill(si.isOriginal ? 'original' : 'changed', si.isOriginal ? 'Original' : 'Changed'), h('span', { class: 'muted grow' }, 'Saving changes the sign-in service. Nothing else in it is touched.'),
      confirm('Reset to default', 'Really put the first words back?', async () => done(await api('signin-email', { reset: true }), 'The first words are back.'), 'quiet'),
      button('Send a test to me', '', async () => { check(); await api('signin-email-test', { subject: subject.value, message: code.value }); say('Test sent to your address, with a made-up code.'); }, 'send'),
      button('Save', 'pri', save, 'check'))))];
}
