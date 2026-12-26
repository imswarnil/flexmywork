// Email settings: the switches, what each one stops, when each email last went out, and a test of each
// to your own address. The words of the emails are under Templates.
import { h, num, when, card, tile, pill, days, meter, section, fail, say, sure, button, rangePick, range } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions } from '../shell.js';

function draw(d) {
  const flip = async (key, on, name, stops) => {
    // stopping asks first, and says what stops. Starting again is safe, so it does not ask.
    if (!on && !(await sure({ title: `Stop ${name[0].toLowerCase() + name.slice(1)}`, go: 'Stop it', kind: 'stop', text: [stops, 'It takes effect within a minute. Nothing is queued while it is off: an email that was not sent is not sent later.'] }))) return;
    try { paint(draw(await api('email', { key, on }))); say(on ? `${name} is on again.` : `${name} is stopped.`, false, { label: 'Undo', run: async () => { paint(draw(await api('email', { key, on: !on }))); } }); } catch (err) { fail(err); }
  };
  const a = d.account, n = d.days || 30;
  const test = (j) => button('Send me a test', 'quiet sm', async () => { await api('template-test', { id: j.template, saved: true }); say('Test sent to your address, with the words as they are saved.'); }, 'send');
  return [
    !d.on && h('p', { class: 'alert' }, 'All email is stopped. Nothing below is sent, except the sign-in code.'),
    h('div', { class: 'two' },
      card('The main switch', h('div', { class: 'rows' }, h('div', { class: 'row' }, h('div', null, h('h3', null, 'All email', pill(d.on ? 'on' : 'off', d.on ? 'Sending' : 'Stopped')),
        h('p', null, 'Off stops the welcome email, the contact notice, newsletters and product updates. Answers you write to messages and the sign-in code still go out.' + (d.changedAt ? ` A switch was last changed ${when(d.changedAt)}.` : ''))),
        h('button', { class: 'btn ' + (d.on ? 'stop' : 'pri'), type: 'button', role: 'switch', 'aria-checked': String(d.on), onclick: () => flip('emails', !d.on, 'All email', 'The welcome email, the contact notice, newsletters and product updates all stop. A newsletter being sent stops where it is.') }, d.on ? 'Stop all email' : 'Start email again')))),
      card('Sending today', a ? [meter(a.sent / Math.max(1, a.max) * 100), h('p', { class: 'muted' }, `${num(a.sent)} of ${num(a.max)} emails in the last 24 hours. Welcome emails today: ${num(d.welcomeToday)}.` + (a.sandbox ? ' The email service is still in test mode: it can only send to verified addresses.' : ''))] : h('p', { class: 'muted' }, 'Not available.'))),
    section('What we send', 'Each email, what triggers it, what its switch stops, and when one last went out.'),
    h('div', { class: 'journeys' }, d.journeys.map((j) => {
      const on = j.on && (d.on || j.key === 'signinCode' || j.key === 'reply');
      return h('article', { class: 'card journey' + (on ? '' : ' off') },
        h('header', null, h('h3', null, j.name), pill(on ? 'on' : 'off', on ? 'On' : j.on ? 'Stopped by the main switch' : 'Stopped'),
          h('span', { class: 'grow' }), j.template && test(j), j.template && button('Words', 'quiet sm', () => open('templates', j.template), 'edit'),
          j.stop ? h('button', { class: 'btn sm ' + (j.on ? 'stop' : 'pri'), type: 'button', role: 'switch', 'aria-checked': String(j.on), onclick: () => flip(j.key, !j.on, `The ${j.name.toLowerCase()}`, j.stops) }, j.on ? 'Stop' : 'Start') : h('span', { class: 'chip' }, 'No switch of its own')),
        h('dl', { class: 'facts' }, h('dt', null, 'Sent when'), h('dd', null, j.trigger), h('dt', null, 'To'), h('dd', null, j.to),
          h('dt', null, j.stop ? 'Off means' : 'About'), h('dd', null, j.stop ? j.stops : j.note),
          h('dt', null, 'Last one'), h('dd', null, j.last ? [when(j.last), h('small', null, ' ' + j.lastIs)] : h('span', { class: 'muted' }, j.lastIs || 'Not recorded.'))));
    })),
    section(`What the email service counted, last ${n} days`, 'For all email together. It does not split these by kind of email.'),
    d.sending ? h('div', { class: 'grid' }, tile(num(d.sending.send), 'Sent'), tile(num(d.sending.delivery), 'Delivered'), tile(num(d.sending.bounce), 'Came back'), tile(num(d.sending.complaint), 'Marked as spam'), tile(num(d.sending.reject), 'Refused')) : h('p', { class: 'muted' }, 'The email service did not give its numbers just now.'),
    d.sending && card(`Emails sent per day, last ${n} days`, days(d.sending.perDay, 'n', 'emails')),
  ];
}

export default { id: 'email', title: 'Email settings', icon: 'email', key: 'e', lede: 'What we send, what triggers it, and the switches.', load: async () => {
  const show = async (n) => { try { paint(draw(await api('email?days=' + n))); } catch (e) { fail(e); } };
  actions(rangePick(show));
  return draw(await api('email?days=' + range.get()));
} };
