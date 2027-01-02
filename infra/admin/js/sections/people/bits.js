// What the people pages share: the names of stages, plans and places, a person's face and line, one visit
// drawn step by step, the writer for one letter, and the check that says whether a person fits a filter.
import { h, icon, num, ago, when, pill, avatar, person, countryName, flag, fill, menuButton, button, say, modal, input, area, grows, iconButton, undo, sure } from '../../ui.js';
import { api } from '../../api.js';
import { open } from '../../shell.js';
import { writer } from '../../editor.js';

/** Where somebody is with us. The id comes from the API; the words and the colour are said once, here. */
export const STAGES = {
  newsletter: ['On the list', 'building', 'mail', 'Gets our emails. Has no account yet.'],
  invited: ['Invited', 'draft', 'send', 'Has an account and has not signed in yet.'],
  never: ['Never opened', 'draft', 'eyeoff', 'Has an account and never opened the app.'],
  active: ['Active', 'on', 'ok', 'Opened the app in the last 7 days.'],
  quiet: ['Quiet', 'draft', 'clock', 'Last opened the app 8 to 30 days ago.'],
  away: ['Away', 'off', 'moon', 'Has not opened the app for more than 30 days.'],
  left: ['Left', 'off', 'signout', 'Unsubscribed, and has no account.'],
  known: ['Wrote to us', 'plain', 'messages', 'Wrote to us once. Is not on the list and has no account.'],
};
export const LIST = { active: 'On the list', unsubscribed: 'Unsubscribed', none: 'Never joined' };
export const ACCOUNT = { invited: 'Invited', confirmed: 'Can sign in', disabled: 'Disabled' };
export const DEVICE = { phone: ['Phone', 'phone'], tablet: ['Tablet', 'tablet'], computer: ['Computer', 'computer'] };
const SOURCE = { linkedin: 'LinkedIn', youtube: 'YouTube', github: 'GitHub', x: 'X', chatgpt: 'ChatGPT', producthunt: 'Product Hunt', hackernews: 'Hacker News', duckduckgo: 'DuckDuckGo', direct: 'Direct', app: 'The app', contact: 'Contact form', landing: 'Home page', home: 'Home page', wall: 'Guestbook' };
export const titleCase = (id) => (id ? String(id)[0].toUpperCase() + String(id).slice(1).replace(/[-_]/g, ' ') : '');
export const sourceName = (id) => SOURCE[id] || titleCase(id) || 'Not known';
export const nameOf = (p) => p?.name || p?.email || 'No name';
export const goUser = (email) => open('users', email);
const tipped = (el, words) => { if (words) el.dataset.tip = words; return el; };

export const stagePill = (id) => { const s = STAGES[id] || [titleCase(id), 'plain', 'info', '']; return tipped(pill(s[1], s[0]), s[3]); };
export const PLANS = { free: 'Free', plus: 'Plus', premium: 'Pro' };
export const planPill = (plan) => (plan === 'premium' || plan === 'plus' ? h('span', { class: 'pill pp-' + plan }, icon('premium', 12), PLANS[plan]) : h('span', { class: 'muted' }, 'Free'));
export const place = (p, small) => (p?.country ? h('span', { class: 'pp-place' }, flag(p.country), small ? countryName(p.country) : [p.region, countryName(p.country)].filter(Boolean).join(', ')) : h('span', { class: 'muted' }, 'Not known'));
export const deviceLine = (id) => (DEVICE[id] ? h('span', { class: 'pp-ic' }, icon(DEVICE[id][1], 15), DEVICE[id][0]) : h('span', { class: 'muted' }, 'Not known'));
/** a time as people say it, with the exact time on hover */
export const time = (at) => (at ? h('time', { datetime: at, 'data-tip': when(at) }, ago(at)) : h('span', { class: 'muted' }, 'never'));
/** a person as a face, a name and a line; pressing it opens the user when there is one */
export const who = (p, under, { size = 32, go = true } = {}) => {
  const el = person(nameOf(p), under ?? (p.name ? p.email : ''), { size, key: p.email || p.name });
  return go && p.email ? h('button', { type: 'button', class: 'pp-who', onclick: () => goUser(p.email), 'aria-label': `Open ${nameOf(p)}` }, el) : el;
};
export const face = (p, size) => avatar(p.name || p.email || '?', { size });

export const long = (secs) => { const s = Math.round(secs || 0); if (!s) return ''; if (s < 60) return `${s} s`; const m = Math.floor(s / 60); return m < 60 ? `${m} min${s % 60 ? ` ${s % 60} s` : ''}` : `${Math.floor(m / 60)} h ${m % 60} min`; };
/** a page address as words a person would use; the address itself stays on hover */
export const pageName = (path) => { const p = String(path || ''); if (p === '/' || p === '') return 'Home'; if (p === 'other') return 'Other pages'; const bits = p.replace(/^\/|\/$/g, '').split('/').map((x) => titleCase(x)); return bits.length > 1 ? `${bits[0]}: ${bits.slice(1).join(', ')}` : bits[0]; };
// what a pressed thing is called, for the pages that do not get the names with the numbers
const actionNames = { join: 'Joined the list', contact: 'Sent the contact form', idea: 'Sent an idea', note: 'Pinned a note', score: 'Saved a score', vote: 'Voted on the roadmap', join_open: 'Pressed Join', open_app: 'Opened the app', open_guest: 'Looked around as a guest', idea_open: 'Opened the idea form', share: 'Pressed Share', share_linkedin: 'Shared on LinkedIn', share_x: 'Shared on X', share_whatsapp: 'Shared on WhatsApp', share_copy: 'Copied the link', film_play: 'Watched the film', game_start: 'Started the game', video_play: 'Played a video', blog_open: 'Opened a post', blog_end: 'Read a post to the end', card_open: 'Opened a roadmap card', out_github: 'Went to GitHub', out_link: 'Went to another site', app_open: 'Went to the app',
  signed_in: 'Signed in', entry_added: 'Wrote an entry', resume_created: 'Made a resume', resume_imported: 'Imported a resume', search_used: 'Searched', ask_sent: 'Asked their log', support_sent: 'Wrote to support' };
export const learnActions = (list) => { for (const a of list || []) if (a.name) actionNames[a.id] = a.name; };
export const actionName = (id) => actionNames[id] || titleCase(id);

/** One visit: when, from where, on what, and every page in order with the time spent on it. `withWho` adds the person. */
export function visitCard(v, { withWho = false, shut = false } = {}) {
  const all = v.steps || [], pages = all.filter((s) => s.type !== 'action').length;
  const steps = h('ol', { class: 'jr-steps' }, all.map((s) => h('li', { class: s.type === 'action' ? 'act' : '' }, h('i', { 'aria-hidden': 'true' }, icon(s.type === 'action' ? 'trigger' : 'page', 13)),
    h('span', { title: s.page }, s.type === 'action' ? actionName(s.name) : pageName(s.page)), h('small', null, s.type === 'action' ? 'did this' : long(s.secs) || 'time not known'))));
  steps.hidden = shut;
  const facts = [v.from && `from ${sourceName(v.from)}`, `${num(pages)} ${pages === 1 ? 'page' : 'pages'}`, long(v.secs), v.site === 'app' && 'in the app'].filter(Boolean).join(' · ');
  const flip = shut && button('Show the steps', 'quiet sm', () => { steps.hidden = !steps.hidden; flip.lastChild.textContent = steps.hidden ? 'Show the steps' : 'Hide the steps'; }, 'route');
  return h('article', { class: 'jr' }, h('header', null,
    withWho && (v.person ? who(v.person, v.person.name ? v.person.email : 'On our list', { size: 30 }) : h('span', { class: 'person' }, h('span', { class: 'jr-anon', 'aria-hidden': 'true' }, icon('user', 16)), h('span', null, h('b', null, 'A visitor'), h('small', null, 'Not linked to anyone we know')))),
    h('div', { class: 'jr-when' }, h('b', { title: when(v.at) }, withWho ? ago(v.at) : when(v.at)), h('small', null, facts)),
    h('div', { class: 'jr-where' }, v.country && place(v, withWho), v.device && deviceLine(v.device)), flip), steps);
}

const none = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
/** Does this person fit an API filter? The same rules as the API: every part must match. */
export function fits(p, f = {}) {
  const near = (at, n) => !!at && Date.now() - new Date(at).getTime() <= n * 86400000;
  return Object.entries(f).every(([k, v]) => {
    if (none(v)) return true;
    switch (k) {
      case 'stage': return [v].flat().includes(p.stage);
      case 'account': return v === 'any' ? !!p.account : v === 'none' ? !p.account : p.account === v;
      case 'tag': return (p.tags || []).includes(v);
      case 'segment': return (p.segments || []).includes(v);
      case 'topic': return (p.topics || []).includes(v);
      case 'power': return !!p.power;
      case 'note': return v === 'no' ? !p.note : !!p.note;
      case 'cases': return v === 'open' ? (p.openCases || 0) > 0 : (p.cases || 0) > 0;
      case 'joinedWithin': return near(p.joined, v);
      case 'leftWithin': return near(p.leftAt, v);
      default: return !(k in p) || p[k] === v;
    }
  });
}
/** A filter in words, one part each: [key, words] */
export const filterWords = (f) => Object.entries(f || {}).filter(([, v]) => !none(v)).map(([k, v]) => [k, {
  stage: () => [v].flat().map((x) => STAGES[x]?.[0] || x).join(' or '), status: () => LIST[v] || v, plan: () => titleCase(v), account: () => (v === 'any' ? 'Has an account' : v === 'none' ? 'No account' : `Account: ${ACCOUNT[v] || v}`),
  country: () => countryName(v), region: () => v, device: () => DEVICE[v]?.[0] || v, source: () => `Joined from: ${sourceName(v)}`, tag: () => `Tag: ${v}`, segment: () => `Label: ${v}`, topic: () => `Gets: ${v}`, power: () => 'Most active', note: () => (v === 'no' ? 'No guestbook note' : 'Has a guestbook note'),
  cases: () => (v === 'open' ? 'Has an open case' : 'Has written to us'), joinedWithin: () => `Joined in the last ${v} days`, leftWithin: () => `Left in the last ${v} days`,
}[k]?.() || `${k}: ${v}`]);

/** The writer for one letter: an answer, an email to one person, the story of a card. .put(words) replaces all of them. */
export function letter({ value = '', preview, tokens = [], kind = 'email', onChange = () => {}, view = 'write', compact = true } = {}) {
  const box = h('div', { class: 'pp-letter' + (compact ? ' compact' : '') }); let w;
  const put = (words) => { const mount = h('div'); fill(box, mount); w = writer({ mount, kind, value: words, preview, tokens, view, onChange }); if (w.el && !box.contains(w.el)) mount.append(w.el); };
  put(value);
  return { el: box, put, value: () => w.value(), focus: () => w.focus?.(), state: (s, hint) => w.setState?.(s, hint),
    problems: () => w.problems?.() || [],
    check: () => { const p = w.problems?.() || []; if (p.length) throw new Error(p[0]); if (w.value().trim().length < 2) { w.focus?.(); throw new Error('Write something first.'); } } };
}
/** The real email, in a dialog: { subject, html, warning } from the API */
export async function showEmail(load, title = 'The email, as it arrives') {
  const r = await load(), m = modal(title, 'wide');
  m.show(m.head, r.warning && h('p', { class: 'alert' }, r.warning), h('p', { class: 'pp-subject' }, h('span', { class: 'muted' }, 'Subject'), h('b', null, r.subject || 'No subject')),
    h('iframe', { class: 'pp-mail', title: 'The email', sandbox: '', srcdoc: r.html }), h('footer', null, h('span', { class: 'grow' }), button('Done', 'pri', () => m.close(true))));
}

/** Saved answers: a menu that puts one in the letter, and a dialog to write and change them. */
export function answersMenu(answers, use) {
  let all = answers || [];
  const edit = () => {
    const m = modal('Saved answers', 'wide'), list = h('div', { class: 'an-list' });
    const line = (a = {}, first) => {
      const title = input({ value: a.title || '', maxlength: 80, placeholder: 'A short name', 'aria-label': 'Name' }), text = grows(area({ rows: 3, maxlength: 4000, placeholder: 'Hello {first}, ', 'aria-label': 'The answer' }, a.text || ''));
      const el = h('div', { class: 'an-row' }, h('div', { class: 'an-top' }, title, iconButton('Take this answer away', 'trash', () => { const next = el.nextSibling; el.remove(); undo('Answer taken away. Press Save to keep it so.', () => list.insertBefore(el, next)); })), text);
      el._read = () => ({ id: a.id, title: title.value.trim(), text: text.value.trim() }); if (first) setTimeout(() => title.focus()); return el;
    };
    list.append(...all.map((a) => line(a)));
    m.show(m.head, h('p', { class: 'muted' }, 'Words you use often. {first}, {name}, {number} and {date} are filled in when the answer goes out.'), list,
      button('Add an answer', '', () => { list.append(line({}, true)); }, 'plus'),
      h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), button('Save', 'pri', async () => {
        const next = [...list.children].map((x) => x._read()).filter((x) => x.title || x.text); if (next.some((x) => !x.title || !x.text)) throw new Error('Every answer needs a name and words.');
        all = (await api('answers', { answers: next })).answers; m.close(true); say('Answers saved.');
      }, 'check')));
  };
  return menuButton('Saved answers', () => [...(all.length ? all.map((a) => ({ label: a.title, icon: 'reply', hint: a.text.replace(/\s+/g, ' ').slice(0, 60), run: () => use(a) })) : [{ title: 'None saved yet.' }]), '-', { label: 'Write and change answers', icon: 'edit', run: edit }], { icon: 'reply', kind: 'quiet' });
}
/** Invite somebody to the app; the sign-in service emails them. */
/** Sends the invitation, after asking. `asked`: the page asked already. false when the owner changed their mind. */
export const invited = async (email, again, asked) => {
  if (!asked && !(await sure({ title: again ? 'Send the invitation again' : 'Invite to the app', go: 'Send now', text: [`An email with a temporary password goes to ${email} at once.`] }))) return false;
  await api('account-invite', again ? { email, again: true } : { email }); say(again ? 'Sent again. A new temporary password is on its way.' : 'Invited. A temporary password is on its way to them.'); return true;
};
/** things side by side, one after another on a phone */
export const row = (...kids) => h('div', { class: 'pp-row' }, kids.flat().filter(Boolean));
