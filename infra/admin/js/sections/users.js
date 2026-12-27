// Users: one list of everyone we know (the newsletter, accounts, the guestbook, the contact form). The numbers on top
// and the short lists under them are filters: a press shows those people. A row opens the user as a whole page
// (people/user-page.js), at an address like #users/<address>.
import { h, icon, num, fill, day, chips, button, select, multi, stat, stats, card, bars, dataTable, sure, ask, say, undo, later, download, rangePick, range, countryName, input, field, modal } from '../ui.js';
import { api, claims } from '../api.js';
import { open, actions } from '../shell.js';
import { STAGES, LIST, ACCOUNT, DEVICE, stagePill, planPill, place, deviceLine, time, who, fits, filterWords, sourceName, nameOf, invited, titleCase } from './people/bits.js';
import { actionsFor } from './people/user-actions.js';
import { userPage, goTab } from './people/user-page.js';

const isOwner = () => (claims(sessionStorage.getItem('id') || '')?.['cognito:groups'] || []).includes('owner');
const people = (n) => (n === 1 ? 'one person' : `${num(n)} people`);
// kept while the console is open, so coming back from a user finds the list as it was
const kept = { f: {}, order: [] };
const TILE = { total: 'users', list: 'mail', accounts: 'accounts', active: 'ok', inactive: 'moon', never: 'eyeoff', premium: 'premium', premiumIdle: 'wait', power: 'trigger', new: 'plus', left: 'signout' };
const HINT = { active: 'in the last 7 days', inactive: '8 days or longer ago', power: 'opened it on 8 of 30 days', never: 'have an account' };
const DO = { email: 'mail', journey: 'journeys', invite: 'send', plan: 'premium', look: 'eye' };

async function invite() {
  const m = modal('Invite a person', 'small'), email = input({ type: 'email', placeholder: 'name@example.com', autocomplete: 'off', spellcheck: 'false' }), f = field('Their email address', email, { icon: 'mail', hint: 'The invitation goes out at once.' });
  const go = button('Send the invitation', 'pri', async () => { const v = email.value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return void f.error('That does not look like an email address.'); await invited(v, false, true); m.close(true); open('users'); }, 'send');
  email.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
  const done = m.show(m.head, h('p', { class: 'muted' }, 'Sign-up is closed, so this is how a person gets into the app. They get a temporary password by email and choose their own when they sign in.'), f, h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), go));
  email.focus(); return done;
}

function list(d) {
  let saved = d.saved || [];
  const again = () => open('users'), go = (p, tab) => { goTab(tab); return open('users', p.email); };
  const F = kept.f, uniq = (k) => [...new Set(d.people.map((p) => p[k]).filter(Boolean))].sort();

  // ---- the table ----
  const bulk = (rows, clear) => {
    const emails = rows.map((p) => p.email), label = select([...(d.segments || []).map((g) => [g, titleCase(g), 'tag'])], '', { label: 'The label', placeholder: 'A label', small: true });
    const run = async (body, word) => { const r = await api('people-bulk', { emails, ...body }); clear(); say(`${word} ${people(r.done)}.` + (r.skipped ? ` ${num(r.skipped)} were left as they were.` : '')); again(); };
    const withLabel = (action, word) => async () => { if (!label.value) { label.focus(); throw new Error('Choose the label first.'); } await run({ action, segment: label.value }, word); };
    return [label, button('Add label', 'sm', withLabel('add-segment', 'Label added to'), 'tag'), button('Take label off', 'sm', withLabel('remove-segment', 'Label taken off')),
      button('Unsubscribe', 'sm', async () => {
        const active = rows.filter((p) => p.status === 'active').length, notes = rows.filter((p) => p.note).length;
        if (!active) throw new Error('None of them is on the list.');
        if (!(await sure({ title: `Unsubscribe ${people(active)}`, go: 'Unsubscribe', kind: 'stop', text: [`${num(active)} of the ${num(rows.length)} chosen get no more email from us.`, notes ? `${num(notes)} of them have a guestbook note. It comes down and does not come back.` : 'They stay here, so we know not to write to them.'] }))) return;
        await run({ action: 'unsubscribe' }, 'Unsubscribed');
      }, 'signout'),
      isOwner() && button('Export these', 'sm', () => exportFile(emails), 'download'),
      button('Delete', 'sm stop', async () => {
        const word = `delete ${rows.length}`;
        if (!(await sure({ title: `Delete ${people(rows.length)}`, go: 'Delete for good', kind: 'stop', type: word, text: [`${people(rows.length)} are taken out for good, with their guestbook notes, scores and visits. Their sign-ins and cases stay.`, 'This cannot be undone. To only stop the email, unsubscribe them instead.'] }))) return;
        await run({ action: 'delete', confirm: word }, 'Deleted');
      }, 'trash')];
  };
  const exportFile = async (emails) => {
    const n = emails ? emails.length : d.people.length;
    if (!(await sure({ title: 'Export as a file', go: 'Make the file', text: [`A file with ${people(n)} is saved to this computer.`, 'It holds people\'s addresses. Keep it somewhere safe and delete it when you are done. The activity log keeps that you exported, as a count.'] }))) return;
    const r = await api('people-export', emails ? { emails } : {});
    download(r.csv, `flexmywork-people-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv'); say(`Saved a file with ${people(r.rows)}.`);
  };
  const table = dataTable({ id: 'people', rows: d.people, noun: 'people', search: (p) => [p.name, p.email, ...(p.tags || [])].join(' '), searchLabel: 'Search a name, address or tag',
    none: ['Nobody fits.', 'Take a filter away, or press Everyone.'], select: { key: (p) => p.email, bar: bulk }, onRow: (p) => go(p), menu: (p) => actionsFor(p, { go: (tab) => go(p, tab), again, gone: again }), limit: 50,
    columns: [
      { label: 'Person', fixed: true, cls: 'pp-col', sort: (p) => nameOf(p).toLowerCase(), cell: (p) => who(p, p.name ? p.email : '', { go: false }) },
      { label: 'Stage', sort: (p) => Object.keys(STAGES).indexOf(p.stage), cell: (p) => stagePill(p.stage) },
      { label: 'Plan', sort: (p) => p.plan, cell: (p) => planPill(p.plan) },
      { label: 'On the list', sort: (p) => p.status, cell: (p) => h('span', { class: p.status === 'active' ? '' : 'muted' }, LIST[p.status] || p.status) },
      { label: 'Account', off: true, sort: (p) => p.account || '', cell: (p) => (p.account ? ACCOUNT[p.account] : h('span', { class: 'muted' }, 'None')) },
      { label: 'Joined from', sort: (p) => p.source, cell: (p) => [sourceName(p.source), p.firstFrom && h('small', { class: 'sub-line' }, `first ${sourceName(p.firstFrom)}`)] },
      { label: 'Country', sort: (p) => countryName(p.country), cell: (p) => place(p, true) },
      { label: 'Device', off: true, sort: (p) => p.device, cell: (p) => deviceLine(p.device) },
      { label: 'Last seen', cls: 'nw', sort: (p) => p.lastSeenAt || '', cell: (p) => time(p.lastSeenAt) },
      { label: 'Days opened', cls: 'num', sort: (p) => p.opens || 0, cell: (p) => num(p.opens) },
      { label: 'Entries', cls: 'num', sort: (p) => p.entries || 0, cell: (p) => num(p.entries) },
      { label: 'Tags', cell: (p) => ((p.tags || []).length ? chips(p.tags) : '') },
      { label: 'Joined', off: true, cls: 'nw', sort: (p) => p.joined || '', cell: (p) => (p.joined ? day(p.joined) : '') },
      { label: 'Emails sent', off: true, cls: 'num', sort: (p) => p.sent || 0, cell: (p) => num(p.sent) },
      { label: 'Cases', off: true, cls: 'num', sort: (p) => p.cases || 0, cell: (p) => (p.cases == null ? '' : num(p.cases)) },
    ] });

  // ---- the filters ----
  const any = (word, opts) => [['', word], ...opts];
  const C = {
    stage: multi(Object.entries(STAGES).map(([id, s]) => [id, s[0], s[2], s[3]]), [], { label: 'Stage', placeholder: 'Any stage', icon: 'layers', search: false, onPick: (v) => set({ stage: v }) }),
    status: select(any('List: any', Object.entries(LIST)), '', { label: 'Newsletter list', icon: 'mail', onPick: (v) => set({ status: v }) }),
    plan: select(any('Any plan', [['free', 'Free'], ['plus', 'Plus'], ['premium', 'Pro'], ['paid', 'Plus or Pro']]), '', { label: 'Plan', icon: 'premium', onPick: (v) => set({ plan: v }) }),
    country: select(any('Any country', uniq('country').map((c) => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1]))), '', { label: 'Country', icon: 'globe', onPick: (v) => set({ country: v }) }),
    source: select(any('Joined anywhere', uniq('source').map((s) => [s, sourceName(s)])), '', { label: 'Joined from', icon: 'source', onPick: (v) => set({ source: v }) }),
    device: select(any('Any device', Object.entries(DEVICE).map(([id, x]) => [id, x[0], x[1]])), '', { label: 'Device', icon: 'phone', onPick: (v) => set({ device: v }) }),
    what: select(any('Any tag or label', [...(d.tags || []).map((t) => ['tag:' + t, t, 'tag', 'Your tag']), ...(d.segments || []).map((t) => ['segment:' + t, titleCase(t), 'flag', 'Label']), ...(d.topics || []).map((t) => ['topic:' + t, titleCase(t), 'newsletter', 'Gets this'])]), '', { label: 'Tag, label or topic', icon: 'tag', onPick: (v) => { const i = v.indexOf(':'); set({ tag: '', segment: '', topic: '', ...(v ? { [v.slice(0, i)]: v.slice(i + 1) } : {}) }); } }),
  };
  const words = h('div', { class: 'pp-words', role: 'status' }), views = h('div', { class: 'pp-views', role: 'group', 'aria-label': 'Saved views' });
  let marks = [];
  const key = (f) => JSON.stringify(Object.entries(f || {}).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k, [v].flat().map(String).sort()]).sort((a, b) => a[0].localeCompare(b[0])));
  const set = (part) => { Object.assign(F, part); for (const k of Object.keys(F)) if (F[k] == null || F[k] === '' || (Array.isArray(F[k]) && !F[k].length)) delete F[k]; draw(); };
  const use = (f, jump) => { for (const k of Object.keys(F)) delete F[k]; set({ ...f }); if (jump) table.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  // a saved view carries empty parts, and says yes and no where the API filter says true
  const plain = ({ id, name, ...f }) => { const out = Object.fromEntries(Object.entries(f).filter(([, v]) => v && !(Array.isArray(v) && !v.length))); if (out.note === 'yes') out.note = true; return out; };
  function draw() {
    table.setRows(d.people.filter((p) => fits(p, F)));
    C.stage.value = [F.stage || []].flat(); for (const k of ['status', 'plan', 'country', 'source', 'device']) C[k].value = F[k] || '';
    C.what.value = F.tag ? 'tag:' + F.tag : F.segment ? 'segment:' + F.segment : F.topic ? 'topic:' + F.topic : '';
    const parts = filterWords(F), shown = d.people.filter((p) => fits(p, F)).length;
    words.hidden = !parts.length;
    fill(words, h('b', null, `${people(shown)[0].toUpperCase() + people(shown).slice(1)} of ${num(d.people.length)}`), parts.map(([k, text]) => h('span', { class: 'chip' }, text, h('button', { type: 'button', class: 'chip-x', 'aria-label': `Take away: ${text}`, onclick: () => set({ [k]: '' }) }, icon('close', 12)))), button('Clear', 'quiet sm', () => use({})));
    marks.forEach(([el, f]) => el.setAttribute('aria-pressed', String(key(f) === key(F))));
    drawViews();
  }
  const store = async (next, word, back) => { saved = (await api('people-saved', { saved: next })).saved; drawViews(); back ? undo(word, back) : say(word); };
  function drawViews() {
    const cur = key(F);
    fill(views, h('button', { type: 'button', class: 'view', 'aria-pressed': String(cur === '[]'), onclick: () => use({}) }, 'Everyone', h('em', null, num(d.people.length))),
      saved.map((v) => h('span', { class: 'view-wrap' }, h('button', { type: 'button', class: 'view', 'aria-pressed': String(key(plain(v)) === cur), onclick: () => use(plain(v)) }, v.name, h('em', null, num(d.people.filter((p) => fits(p, plain(v))).length))),
        h('button', { type: 'button', class: 'view-x', 'aria-label': `Forget the view ${v.name}`, 'data-tip': 'Forget this view', onclick: () => { const was = saved; store(saved.filter((x) => x.id !== v.id), 'View forgotten.', () => store(was, 'View put back.')).catch((e) => say(e.message, true)); } }, icon('close', 12)))),
      cur !== '[]' && !saved.some((v) => key(plain(v)) === cur) && button('Save this view', 'quiet sm', async () => {
        const { joinedWithin, leftWithin, cases, ...f } = F, lost = [joinedWithin && 'when they joined', leftWithin && 'when they left', cases && 'their cases'].filter(Boolean);
        if (!Object.keys(f).length) throw new Error('This filter is about a number of days or cases, and cannot be kept as a view.');
        const name = await ask({ title: 'Save this view', label: 'Name', placeholder: 'For example: Active in India', go: 'Save', text: ['The filters as they are now are kept under this name.', lost.length && `Not kept: ${lost.join(' and ')}.`].filter(Boolean), check: (v) => (v.length < 2 ? 'Give it a name.' : v.length > 40 ? 'Keep the name under 40 characters.' : '') });
        if (name) await store([...saved, { ...f, ...(f.note ? { note: f.note === 'no' ? 'no' : 'yes' } : {}), name }], 'View saved.');
      }, 'plus'));
  }

  // ---- the numbers, and what they suggest ----
  const numbers = later(() => api('people-stats?days=' + range.get()), (s) => {
    marks = [];
    const mark = (el, f) => { marks.push([el, f]); el.setAttribute('aria-pressed', String(key(f) === key(F))); return el; };
    const move = (w) => (w.change == null ? null : h('small', { class: 'delta ' + (!w.change ? 'flat' : (w.change > 0) === !['inactive', 'left', 'never', 'premiumIdle'].includes(w.id) ? 'good' : 'poor') }, w.change ? icon(w.change > 0 ? 'up' : 'down', 11) : null, w.change ? num(Math.abs(w.change)) : 'no change'));
    const tiles = stats(s.widgets.map((w) => mark(stat({ value: num(w.n), label: w.label, icon: TILE[w.id] || 'users', move: move(w), hint: HINT[w.id], go: () => (key(w.filter) === key(F) && w.id !== 'total' ? use({}) : use(w.filter, true)) }), w.filter)));
    tiles.classList.add('pp-tiles');
    const top = (title, k, ic, words2) => { const rows = (s.by[k] || []).slice(0, 5); return card(title, rows.length ? bars(rows.map((x) => [words2(x), x.n, { icon: typeof ic === 'function' ? ic(x.id) : ic, go: x.id && x.id !== 'other' ? () => use({ [k]: x.id }, true) : undefined }])) : h('p', { class: 'muted' }, 'Not known yet.')); };
    const sug = (s.suggestions || []).filter((x) => x.n > 0);
    return [tiles, h('p', { class: 'muted pp-note' }, `The arrows compare the last ${s.days} days with the ${s.days} days before. Press a number to see those people.`),
      h('div', { class: 'pp-four' }, top('Joined from', 'source', 'source', (x) => sourceName(x.id)), top('Countries', 'country', 'globe', (x) => x.name || countryName(x.id)), top('Devices', 'device', (id) => DEVICE[id]?.[1] || 'computer', (x) => DEVICE[x.id]?.[0] || x.name || x.id),
        card('Worth a look', sug.length ? h('ul', { class: 'pp-sug' }, sug.slice(0, 4).map((x) => h('li', null, icon(DO[x.do] || 'idea', 16), h('span', null, x.text), h('button', { type: 'button', class: 'btn sm', onclick: () => use(x.filter, true) }, `See ${num(x.n)}`)))) : h('p', { class: 'muted' }, 'Nothing stands out right now.')))];
  }, 'Counting', 'cards');

  actions(rangePick(() => numbers.again()), isOwner() && button('Export', '', () => { const shown = table.shown(); return exportFile(shown.length === d.people.length ? null : shown.map((p) => p.email)); }, 'download'), button('Invite', 'pri', invite, 'plus'));
  draw();
  kept.shown = () => table.shown().map((p) => p.email);
  return [d.accountsRead === false && h('p', { class: 'alert' }, icon('warn', 17), 'The sign-in service did not answer, so some account states may be missing.'), d.accountsMore && h('p', { class: 'note-box' }, icon('info', 17), 'There are more accounts than we read at once. The newest are here.'),
    numbers, h('div', { class: 'pp-filterbox' }, views, h('div', { class: 'bar pp-filters' }, ...Object.values(C))), words, table];
}

export default { id: 'users', title: 'Users', commands: [['Invite a person', 'Invite', 'send'], ['Export everyone as a file', 'Export', 'download']],
  lede: 'Everyone we know: the list, accounts, the guestbook and the contact form.', load: async ({ item } = {}) => {
    if (item) { if (kept.shown) { kept.order = kept.shown(); kept.shown = null; } return userPage(item, kept.order); }
    return list(await api('people'));
  } };
