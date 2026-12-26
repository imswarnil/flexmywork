// Email settings: the switches, what each one stops, when each email last went out, and a test of each to your own address.
// The words of the emails are under Templates; the emails that follow on by themselves are under Journeys.
import { h, fill, input, field, icon, num, when, ago, stat, stats, pill, days, meter, panel, section, fail, say, sure, button, rangePick, range, toggle, undo, facts } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions } from '../shell.js';

const LOOK = { welcome: 'heart', contactNotice: 'bell', newsletter: 'newsletter', reply: 'reply', update: 'rocket', signinCode: 'lock' };
// how one is sent, said for the person at this page
const TOLD = { update: { trigger: 'You send it by hand, from the ready-made words', lastIs: 'Not recorded.' }, contactNotice: { stops: 'Messages are still kept and show under Cases. You get no email telling you one came in.' }, reply: { trigger: 'You answer a case, and press Send' } };

function draw(d, live) {
  const flip = async (key, on, name, stops) => {
    // stopping asks first, and says what stops. Starting again is safe, so it does not ask.
    if (!on && !(await sure({ title: `Stop ${name[0].toLowerCase() + name.slice(1)}?`, go: 'Stop it', kind: 'stop', text: [stops, 'It takes effect within a minute. An email that was not sent while it is off is not sent later.'] }))) return false;
    try { paint(draw(await api('email', { key, on }), live)); undo(on ? `${name} is on again.` : `${name} is stopped.`, async () => { paint(draw(await api('email', { key, on: !on }), live)); }); } catch (err) { fail(err); return false; }
  };
  const a = d.account, n = d.days || 30, sum = d.sending;
  const cardOf = (raw) => { const j = { ...raw, ...TOLD[raw.key] }, on = j.on && (d.on || ['signinCode', 'reply'].includes(j.key));
    return h('article', { class: 'card sw' + (on ? '' : ' off') }, h('header', null, h('span', { class: 'panel-ic' }, icon(LOOK[j.key] || 'mail', 17)), h('div', null, h('h3', null, j.name), pill(on ? 'on' : 'off', on ? 'On' : j.on ? 'Stopped by the main switch' : 'Stopped')), j.stop ? toggle(j.on, (v) => flip(j.key, v, `The ${j.name.toLowerCase()}`, j.stops), j.name) : h('span', { class: 'sw-lock', 'data-tip': 'No switch of its own' }, icon('lock', 15))),
      facts([['Sent when', j.trigger], ['To', j.to], ['Last one', j.last ? h('span', { title: when(j.last) }, ago(j.last)) : h('span', { class: 'muted' }, 'Not recorded')]]), h('p', { class: 'sw-stops' }, icon(j.stop ? 'power' : 'info', 15), h('span', null, j.stop ? [h('b', null, 'Off means: '), j.stops] : j.note)),
      h('footer', null, j.template ? [button('Edit the words', 'sm', () => open('templates', j.template), 'edit'), button('Test to me', 'sm quiet', async () => { await api('template-test', { id: j.template, saved: true }); say('Test sent to your address.'); }, 'mail')] : j.key === 'newsletter' ? button('Open the newsletters', 'sm', () => open('newsletter'), 'out') : j.key === 'signinCode' ? button('Edit the words', 'sm', () => open('templates', 'signin'), 'edit') : null)); };
  return [
    h('section', { class: 'card sw-main' + (d.on ? '' : ' off') }, h('span', { class: 'sw-power' }, icon('power', 24)), h('div', null, h('h2', null, d.on ? 'Email is on' : 'All email is stopped'), h('p', null, d.on ? 'Off stops the welcome email, the contact notice, newsletters, journeys and product updates at once. Your answers to cases and the sign-in code still go out.' : 'Only your answers to cases and the sign-in code go out. Nothing sent while it is off is sent later.'), d.changedAt && h('small', null, `A switch was last changed ${ago(d.changedAt)}.`)), toggle(d.on, (v) => flip('emails', v, 'All email', 'The welcome email, the contact notice, newsletters, journeys and product updates all stop. A newsletter being sent stops where it is.'), 'All email')),
    section('What we send', 'Each email, what makes it go out, and what its switch stops.'), h('div', { class: 'sw-list' }, d.journeys.map(cardOf),
      h('article', { class: 'card sw' }, h('header', null, h('span', { class: 'panel-ic' }, icon('journeys', 17)), h('div', null, h('h3', null, 'Journeys'), pill(live && d.on ? 'on' : 'plain', live ? (d.on ? `${live} on` : 'Stopped by the main switch') : 'None on'))), h('p', { class: 'muted' }, 'Emails that go out by themselves when something happens, one after another. Each has its own switch.'), h('footer', null, button('Open the journeys', 'sm', () => open('journeys'), 'out')))),
    section('How it went', `All email together, last ${n} days. The email service does not split it by kind.`),
    sum ? stats([stat({ value: num(sum.send), label: 'Sent', icon: 'send' }), stat({ value: num(sum.delivery), label: 'Delivered', icon: 'check' }), stat({ value: num(sum.bounce), label: 'Came back', icon: 'reply' }), stat({ value: num(sum.complaint), label: 'Marked as spam', icon: 'flag' }), stat({ value: num(sum.reject), label: 'Refused', icon: 'warn' })]) : h('p', { class: 'muted' }, 'The email service did not give its numbers just now.'),
    h('div', { class: 'two' }, sum && panel({ title: 'Emails sent per day', icon: 'usage' }, days(sum.perDay, 'n', 'emails')), panel({ title: 'Today', icon: 'clock', text: 'The last 24 hours' }, a ? [meter(a.sent / Math.max(1, a.max) * 100), h('p', { class: 'muted' }, `${num(a.sent)} of ${num(a.max)} emails we may send. ${num(d.welcomeToday)} of them were welcome emails.` + (a.sandbox ? ' The email service is still in test mode: it can only send to verified addresses.' : ''))] : h('p', { class: 'muted' }, 'Not available just now.'))),
  ];
}

// The name and the line under every letter to one person. Kept in the database, never in the code, which is public.
const signature = (o) => {
  const name = input({ value: o.name, maxlength: 60, placeholder: 'Your name', autocomplete: 'name' }), line = input({ value: o.line, maxlength: 100, placeholder: 'For example: I make Flexmywork' }), look = h('div', { class: 'sig-look' }), nf = field('Your name', name);
  const draw = () => fill(look, h('p', null, `Hi Sam,`), h('p', null, `I am ${name.value.trim().split(' ')[0] || '...'}, and I make Flexmywork.`), h('p', null, name.value.trim() || 'Your name', line.value.trim() && [h('br'), h('small', { class: 'muted' }, line.value.trim())]));
  [name, line].forEach((x) => x.addEventListener('input', draw)); draw();
  return panel({ title: 'How you sign', text: 'Under every letter you write to one person, and as the sender in their mailbox', icon: 'edit' }, h('div', { class: 'two' }, h('div', { class: 'stack-y' }, nf, field('A line under it', line, { optional: true }), h('div', { class: 'bar' }, button('Save', 'pri', async () => { if (name.value.trim().length < 2) { nf.error('Write the name you sign with.'); throw new Error('Write the name you sign with.'); } await api('owner', { name: name.value, line: line.value }); say('Saved. Your letters are signed with it.'); }, 'check'))), look));
};

export default { lede: 'What we send, what makes it go out, and the switches that stop it.', load: async () => {
  const js = api('journeys').then((r) => r.journeys.filter((j) => j.on).length, () => 0);
  const own = await api('owner').then((r) => signature(r.owner), () => null);
  const show = async (n) => { try { paint([...draw(await api('email?days=' + n), await js), own]); } catch (e) { fail(e); } };
  actions(rangePick(show)); return [...draw(await api('email?days=' + range.get()), await js), own];
} };
