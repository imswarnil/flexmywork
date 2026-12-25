import { h, num, when, card, tile, pill, days, meter, section, fail, ranged, last } from '../ui.js';
import { api } from '../api.js';
import { paint } from '../shell.js';

function draw(d) {
  const flip = (key, on) => async (e) => { e.currentTarget.disabled = true; try { paint(draw(await api('email', { key, on }))); } catch (err) { fail(err); } };
  const a = d.account;
  const sent = d.sending && ranged((n) => card(`Emails sent per day, last ${n} days`, days(last(d.sending.perDay, n), 'n', 'emails')));
  return [
    !d.on && h('p', { class: 'alert' }, 'All email is stopped. Nothing below is sent, except the sign-in code.'),
    h('div', { class: 'two' },
      card('The main switch', h('div', { class: 'rows' }, h('div', { class: 'row' }, h('div', null, h('h3', null, 'All email', pill(d.on ? 'on' : 'off', d.on ? 'Sending' : 'Stopped')), h('p', null, 'Stops the welcome email, the contact notice and product updates. It takes effect within a minute.' + (d.changedAt ? ` Last changed ${when(d.changedAt)}.` : ''))),
        h('button', { class: 'btn ' + (d.on ? 'stop' : 'pri'), type: 'button', onclick: flip('emails', !d.on) }, d.on ? 'Stop all email' : 'Start email again')))),
      card('Sending today', a ? [meter(a.sent / Math.max(1, a.max) * 100), h('p', { class: 'muted' }, `${num(a.sent)} of ${num(a.max)} emails in the last 24 hours. Welcome emails today: ${num(d.welcomeToday)}.` + (a.sandbox ? ' The email service is still in test mode: it can only send to verified addresses.' : ''))] : h('p', { class: 'muted' }, 'Not available.'))),
    d.sending && h('div', { class: 'grid' }, tile(num(d.sending.send), 'Sent, 30 days'), tile(num(d.sending.delivery), 'Delivered'), tile(num(d.sending.bounce), 'Bounced'), tile(num(d.sending.complaint), 'Marked as spam'), tile(num(d.sending.reject), 'Refused')),
    sent && h('div', { class: 'bar' }, h('span', { class: 'grow' }), sent.toggle), sent && sent.box,
    section('Journeys', 'What is sent, and what triggers it. The words of each are under Templates.'),
    h('div', { class: 'card tbl free' }, h('table', null, h('thead', null, h('tr', null, ['Email', 'State', 'Sent when', 'To', ''].map((t) => h('th', null, t)))), h('tbody', null, d.journeys.map((j) => {
      const on = j.on && (d.on || !j.stop && j.key === 'signinCode');
      return h('tr', null, h('td', { class: 'nw' }, h('b', null, j.name)), h('td', null, pill(on ? 'on' : 'off', on ? 'On' : 'Stopped')),
        h('td', { class: 'wrap' }, j.trigger, j.note && h('small', null, j.note)), h('td', null, j.to),
        h('td', { class: 'acts' }, j.stop ? h('button', { class: 'btn ' + (j.on ? 'stop' : ''), type: 'button', onclick: flip(j.key, !j.on) }, j.on ? 'Stop' : 'Start') : h('span', { class: 'muted' }, 'always on')));
    })))),
  ];
}

export default { id: 'email', title: 'Email settings', icon: 'email', lede: 'What we send, what triggers it, and the switches.', load: async () => draw(await api('email')) };
