// Email journeys: emails that go out by themselves when something happens. A list of them, and a page that shows one
// as a path from top to bottom: what starts it, who it is for, then each step, with a + between any two.
// What the rules are, and which cannot be changed, is in services/admin/API.md, part 7.
import { h, icon, num, ago, when, plural, pill, person, button, iconButton, menuButton, menu, input, field, select, seg, toggle, empty, say, sure, ask, fill, facts, modal, drawer, later, dataTable, stats, stat, fail, undo } from '../ui.js';
import { api } from '../api.js';
import { open, paint, actions, crumb, leaving } from '../shell.js';
import { editTemplate } from './templates.js';
import { mailThumb } from '../mail.js';

const STEP = { wait: ['Wait', 'wait', 'Let some time pass'], send: ['Send an email', 'mail', 'One of your templates'], label: ['Add or remove a label', 'tag', 'So you can find them later'], stopif: ['Stop if', 'branch', 'Leave the journey here when something is true'] };
const TRIG = { joined: 'mail', account: 'user', never: 'eyeoff', away: 'moon', caseClosed: 'ok', notePinned: 'guestbook', label: 'tag' }, WHY = { marketing: 'News and tips', service: 'About their account' };
const CHOICE = { active: 'active', unsubscribed: 'unsubscribed', none: 'never joined', yes: 'yes', no: 'no', free: 'Free', plus: 'Plus', premium: 'Pro' };
const span = (s) => [s.days ? plural(s.days, 'day') : '', s.hours ? plural(s.hours, 'hour') : ''].filter(Boolean).join(' and ') || 'No time yet';
const fieldOf = (d, id) => d.fields.find((f) => f.id === id) || { name: id, kind: 'text' };
const says = (d, c) => { const f = fieldOf(d, c.field); return `${f.name} ${{ is: 'is', not: 'is not', over: 'over', under: 'under' }[c.op] || c.op} ${c.value === '' || c.value == null ? '...' : CHOICE[c.value] || c.value}`; };
const starts = (d, t) => { const x = d.triggers.find((y) => y.id === t.type); return (x?.name || 'Nothing yet') + (x?.needs === 'days' ? `, ${plural(t.days || 0, 'day')}` : x?.needs === 'label' ? `: ${t.label || '...'}` : ''); };
const tplName = (d, id) => d.templates.find((t) => t.id === id)?.name || 'Choose an email';
const stepSays = (d, s) => (s.type === 'wait' ? `Wait ${span(s)}` : s.type === 'send' ? tplName(d, s.template) : s.type === 'label' ? `${s.do === 'remove' ? 'Take off' : 'Add'} the label ${s.label || '...'}` : `Stop if ${says(d, s).replace(/^./, (c) => c.toLowerCase())}`);
const shape = (j) => ({ ...(j.id ? { id: j.id } : {}), name: j.name, kind: j.kind, topic: j.topic, trigger: j.trigger, conditions: j.conditions, steps: j.steps.map(({ fresh, ...s }) => (fresh ? (({ id, ...x }) => x)(s) : s)) });

// ---- on and off: always asked, always saying who would be mailed ----
async function turn(d, j, on) {
  if (!on) { if (!await sure({ title: `Stop "${j.name}"?`, text: 'Nothing is sent while it is off, and people wait where they are. Turn it on again and they go on.', go: 'Stop it', kind: 'stop' })) return null; const r = await api('journey-switch', { id: j.id, on: false }); say('The journey is off.'); return r.journey; }
  const t = await api('journey-try', { id: j.id }), m = modal(`Turn on "${j.name}"`, 'small'); let old = false; const sends = j.steps.filter((s) => s.type === 'send').length;
  const row = (v, title, text) => h('label', { class: 'pick-row' }, h('input', { type: 'radio', name: 'who', ...(old === v ? { checked: '' } : {}), onchange: () => { old = v; } }), h('span', null, h('b', null, title), h('small', null, text)));
  const go = await m.show(m.head, h('p', null, `Starts when: ${starts(d, j.trigger)}. Each person gets ${plural(sends, 'email')}, once.`), h('div', { class: 'stack-y tight', role: 'radiogroup', 'aria-label': 'Who' }, row(false, 'Only people from now on', 'Nobody is mailed because of the past.'), row(true, `Also the people it fits today: ${num(t.match)}`, t.sample?.length ? `Such as ${t.sample.slice(0, 3).map((p) => p.name || p.email).join(', ')}. They get the first email as soon as its time comes.` : 'Nobody fits today.')),
    h('p', { class: 'note-box' }, icon('shield', 16), h('span', null, j.kind === 'marketing' ? `Only active people who chose "${j.topic}" are mailed. One journey email a day at most, always with a link to unsubscribe.` : 'Nobody who unsubscribed is mailed. One journey email a day at most, always with a link to unsubscribe.')),
    d.emailStopped && h('p', { class: 'alert' }, 'All email is stopped, so nothing goes out until you start it under Email settings.'), h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), button('Turn it on', 'pri', () => m.close('on'), 'power')));
  if (go !== 'on') return null; const r = await api('journey-switch', { id: j.id, on: true, includeExisting: old }); say(r.waiting ? `It is on. ${plural(r.waiting, 'person', 'people')} ${r.waiting === 1 ? 'is' : 'are'} in it now.` : 'It is on.'); return r.journey;
}

// ---- the list ----
function list(d) {
  const newOne = () => build(d, { name: 'New journey', kind: 'marketing', topic: 'tips', on: false, trigger: { type: 'joined' }, conditions: { match: 'all', list: [] }, steps: [], counts: {} });
  actions(button('New journey', 'pri', newOne, 'plus'));
  const sum = (k) => d.journeys.reduce((a, j) => a + (j.counts?.[k] || 0), 0);
  const card = (j) => { const c = j.counts || {}, go = () => open('journeys', j.id), sw = toggle(j.on, async (on) => { try { const r = await turn(d, j, on); if (!r) return false; open('journeys'); } catch (e) { fail(e); return false; } }, `${j.name}: on or off`);
    return h('article', { class: 'card jny' + (j.on ? ' on' : '') }, h('header', null, h('span', { class: 'panel-ic' }, icon(TRIG[j.trigger.type] || 'journeys', 17)), h('button', { type: 'button', class: 'jny-name', onclick: go }, h('b', null, j.name), h('small', null, starts(d, j.trigger))), pill(j.on ? 'on' : 'plain', j.on ? 'On' : 'Off'), sw),
      h('div', { class: 'jny-path' }, j.steps.length ? j.steps.flatMap((s, i) => [i > 0 && icon('right', 13), h('span', { class: 'jny-step ' + s.type }, icon(STEP[s.type]?.[1] || 'info', 13), h('span', null, s.type === 'wait' ? span(s) : stepSays(d, s)))]) : h('span', { class: 'muted' }, 'No steps yet')),
      h('footer', null, h('span', null, h('b', null, num(c.entered)), ' came in'), h('span', null, h('b', null, num(c.going)), ' on the way'), h('span', null, h('b', null, num(c.sent)), ' emails sent'), h('span', { class: 'grow' }), menuButton('More', () => [{ label: 'Open', icon: 'edit', run: go }, { label: 'Copy', icon: 'copy', run: async () => { const r = await api('journey-copy', { id: j.id }); say('Copied. The copy is off.'); open('journeys', r.journey.id); } }, { label: 'Who is in it', icon: 'users', run: () => runs(d, j) }, '-',
        { label: j.ready ? 'Put it back as it came' : 'Delete', icon: j.ready ? 'undo' : 'trash', danger: true, off: j.on, hint: j.on ? 'Turn it off first' : '', run: () => remove(j) }], { icon: 'more', only: true, side: 'end' }))); };
  const t = d.timer || {};
  return [d.emailStopped && h('p', { class: 'alert' }, icon('warn', 16), h('span', { class: 'grow' }, 'All email is stopped, so no journey sends anything.'), button('Email settings', 'sm', () => open('email'))),
    stats([stat({ value: num(d.journeys.filter((j) => j.on).length), label: 'On', icon: 'power' }), stat({ value: num(sum('going')), label: 'People on the way', icon: 'users' }), stat({ value: num(sum('sent')), label: 'Emails sent', icon: 'send' }), stat({ value: t.lastAt ? ago(t.lastAt) : 'Not yet', label: 'Last look by the timer', icon: 'clock', hint: 'every 15 minutes' })]),
    t.note && h('p', { class: 'note-box' }, icon('clock', 16), h('span', null, t.note)),
    d.journeys.length ? h('div', { class: 'jny-list' }, d.journeys.map(card)) : empty('No journeys yet.', 'The first one could greet people a few days after they join.', button('New journey', 'pri', newOne, 'plus'), 'journeys')];
}
async function remove(j) { if (!await sure({ title: j.ready ? 'Put it back as it came?' : `Delete "${j.name}"?`, text: j.ready ? 'Your changes to it are gone.' : 'It is gone for good, with the list of who was in it.', go: j.ready ? 'Put it back' : 'Delete', kind: 'stop' })) return; await api('journey-remove', { id: j.id }); leaving(null); say(j.ready ? 'It is as it came.' : 'Journey deleted.'); open('journeys'); }
function runs(d, j) {
  const m = drawer(`Who is in "${j.name}"`, 'wide'), at = (id) => { const s = j.steps.find((x) => x.id === id); return s ? stepSays(d, s) : ''; };
  m.show(m.head, later(() => api('journey-runs', { id: j.id }), ({ runs: r }) => (r.length ? dataTable({ rows: r, noun: 'people', free: true, search: (x) => `${x.name} ${x.email}`, searchLabel: 'Find a person', onRow: (x) => { m.close(true); open('users', x.email); },
    columns: [{ label: 'Person', cell: (x) => person(x.name || x.email, x.name ? x.email : '') }, { label: 'State', cell: (x) => pill(x.state === 'going' ? 'building' : x.state === 'done' ? 'done' : 'plain', { going: 'On the way', done: 'Finished', stopped: 'Stopped' }[x.state] || x.state) }, { label: 'Where', cls: 'wrap', cell: (x) => x.why || at(x.step) }, { label: 'Next', cls: 'nw', cell: (x) => (x.dueAt ? when(x.dueAt) : x.at ? ago(x.at) : '') }] }) : empty('Nobody yet.', 'People show here once they come in.', null, 'users')), 'Reading who is in it'));
}

// ---- one journey, as a path ----
function build(d, start) {
  let j = structuredClone(start), dirty = !j.id, picked = 'start', turnN = 0;
  const flow = h('div', { class: 'flow', role: 'list', 'aria-label': 'The journey, from top to bottom' }), side = h('aside', { class: 'flow-side card stack-y' }), state = h('span', { class: 'muted small', role: 'status' });
  const named = () => crumb(j.name, { lede: 'Press a part to change it. Press + to add a step.' });
  const touch = (redraw = true) => { dirty = true; state.textContent = 'Not saved yet'; if (redraw) drawFlow(); };
  const problem = () => { if (j.name.trim().length < 2) return ['Give the journey a name.', 'start']; const tr = d.triggers.find((t) => t.id === j.trigger.type); if (tr?.needs === 'days' && !(j.trigger.days > 0)) return ['Say after how many days it starts.', 'start']; if (tr?.needs === 'label' && !j.trigger.label) return ['Say which label starts it.', 'start']; const c = j.conditions.list.find((x) => x.value === '' || x.value == null); if (c) return ['A condition has no value yet.', 'who'];
    for (const s of j.steps) { if (s.type === 'send' && !d.templates.some((t) => t.id === s.template)) return ['Choose which email to send.', s.id]; if (s.type === 'wait' && !(s.days > 0 || s.hours > 0)) return ['Say how long to wait.', s.id]; if (s.type === 'label' && !String(s.label || '').trim()) return ['Say which label.', s.id]; if (s.type === 'stopif' && (s.value === '' || s.value == null)) return ['Say when to stop.', s.id]; } return null; };
  const save = async () => { const p = problem(); if (p) { pick(p[1]); throw new Error(p[0]); } const at = j.steps.findIndex((s) => s.id === picked), r = (await api('journey-save', shape(j))).journey; j = r; if (at >= 0) picked = r.steps[at]?.id; dirty = false; history.replaceState(null, '', '#journeys/' + encodeURIComponent(j.id)); named(); state.textContent = 'Saved'; drawFlow(); drawSide(); buttons(); return j; };
  const buttons = () => { const sw = toggle(j.on, async (on) => { try { if (dirty) await save(); const r = await turn(d, j, on); if (!r) { buttons(); return false; } j = { ...j, ...r }; buttons(); drawFlow(); } catch (e) { fail(e); buttons(); return false; } }, 'On or off');
    actions(state, h('label', { class: 'on-off' }, h('span', null, j.on ? 'On' : 'Off'), sw), button('Try it', '', () => tryIt(), 'flask'), button('Save', 'pri', async () => { await save(); say('Journey saved.'); }, 'check'), menuButton('More', () => [{ label: 'Who is in it', icon: 'users', off: !j.id, run: () => runs(d, j) }, { label: 'Copy', icon: 'copy', off: !j.id, run: async () => { const r = await api('journey-copy', { id: j.id }); leaving(null); open('journeys', r.journey.id); } }, { label: j.ready ? 'Put it back as it came' : 'Delete', icon: 'trash', danger: true, off: j.on || !j.id, hint: j.on ? 'Turn it off first' : '', run: () => remove(j) }], { icon: 'more', only: true, side: 'end' })); };
  const pick = (id) => { picked = id; drawFlow(); drawSide(); if (matchMedia('(max-width: 960px)').matches) side.scrollIntoView({ block: 'start', behavior: 'smooth' }); };

  // the path
  const plus = (i) => { const full = j.steps.length >= (d.limits?.steps || 20), b = h('button', { type: 'button', class: 'flow-add', 'aria-label': i === 0 ? 'Add the first step' : 'Add a step here', 'data-tip': full ? 'Twenty steps is the most' : 'Add a step', onclick: () => !full && menu(b, Object.entries(STEP).map(([k, [name, ic, hint]]) => ({ label: name, icon: ic, hint, run: () => add(k, i) }))) }, icon('plus', 15)); b.disabled = full; return h('div', { class: 'flow-line' }, b); };
  const add = (type, i) => { const s = { id: 'new' + (++turnN), fresh: true, type, ...({ wait: { days: 3 }, send: { template: '' }, label: { do: 'add', label: '' }, stopif: { field: 'opens', op: 'over', value: 0 } }[type]) }; j.steps.splice(i, 0, s); touch(false); pick(s.id); };
  const shift = (i, by) => { const [s] = j.steps.splice(i, 1); j.steps.splice(i + by, 0, s); touch(); };
  const cut = (i) => { const [s] = j.steps.splice(i, 1); touch(false); pick('start'); undo('Step taken out.', () => { j.steps.splice(i, 0, s); touch(false); pick(s.id); }); };
  const nodeOf = (id, ic, over, title, extra, cls = '', items) => { const el = h('div', { class: `flow-node ${cls}` + (picked === id ? ' picked' : ''), role: 'listitem' }, h('button', { type: 'button', class: 'flow-main', 'aria-pressed': String(picked === id), onclick: () => pick(id) }, h('i', null, icon(ic, 17)), h('span', null, h('small', null, over), h('b', null, title), extra)), items && menuButton('More', items, { icon: 'more', only: true, side: 'end' })); return el; };
  const n = (id) => j.counts?.steps?.[id];
  function drawFlow() {
    const bad = problem(), c = j.counts || {};
    fill(flow, nodeOf('start', TRIG[j.trigger.type] || 'trigger', 'Starts when', starts(d, j.trigger), j.id ? h('em', null, `${num(c.entered)} came in`) : null, 'first'), h('div', { class: 'flow-line plain' }),
      nodeOf('who', 'filter', j.conditions.list.length > 1 ? `Only people who fit ${j.conditions.match === 'any' ? 'any of these' : 'all of these'}` : 'Only people who fit', j.conditions.list.length ? '' : 'Everyone it starts for', j.conditions.list.length ? h('span', { class: 'chips' }, j.conditions.list.map((x) => h('span', { class: 'chip' }, says(d, x)))) : null), plus(0),
      j.steps.flatMap((s, i) => [nodeOf(s.id, STEP[s.type][1], s.type === 'send' ? 'Send' : STEP[s.type][0], s.type === 'wait' ? span(s) : s.type === 'send' ? tplName(d, s.template) : s.type === 'label' ? `${s.do === 'remove' ? 'Take off' : 'Add'} "${s.label || '...'}"` : says(d, s), [s.type === 'send' && s.template && h('span', { class: 'muted' }, d.templates.find((t) => t.id === s.template)?.subject || ''), n(s.id) != null && h('em', null, s.type === 'send' ? `${num(n(s.id))} sent` : `${num(n(s.id))} passed`)], s.type + (bad?.[1] === s.id ? ' bad' : ''), () => [{ label: 'Move up', icon: 'up', off: i === 0, run: () => shift(i, -1) }, { label: 'Move down', icon: 'down', off: i === j.steps.length - 1, run: () => shift(i, 1) }, '-', { label: 'Take it out', icon: 'trash', danger: true, run: () => cut(i) }]), plus(i + 1)]),
      h('div', { class: 'flow-end' }, icon('flag', 14), j.steps.length ? 'The journey ends' : 'Add the first step', j.id ? h('em', null, `${num(c.finished)} finished, ${num(c.stopped)} stopped`) : null));
  }

  // the settings of the picked part
  const numIn = (v, run, o = {}) => { const el = input({ type: 'number', min: o.min ?? 0, max: 365, value: v ?? '', inputmode: 'numeric' }); el.addEventListener('input', () => { run(Math.max(0, Math.round(Number(el.value) || 0))); touch(); }); return el; };
  const ruleEdit = (c, gone) => { const f = fieldOf(d, c.field), ops = f.kind === 'number' ? [['over', 'over'], ['under', 'under']] : [['is', 'is'], ['not', 'is not']]; let val;
    if (f.kind === 'choice') val = select(f.choices.map((x) => [x, CHOICE[x] || x]), c.value, { label: 'Value', wide: true, search: false, onPick: (v) => { c.value = v; touch(); } }); else { val = input({ type: f.kind === 'number' ? 'number' : 'text', value: c.value ?? '', placeholder: f.id === 'country' ? 'IN' : f.kind === 'number' ? '0' : 'waitlist', maxlength: 60, 'aria-label': 'Value' }); val.addEventListener('input', () => { c.value = f.kind === 'number' ? (val.value === '' ? '' : Number(val.value)) : val.value.trim(); touch(); }); }
    return h('div', { class: 'rule' }, h('div', { class: 'rule-top' }, select(d.fields.map((x) => [x.id, x.name]), c.field, { label: 'About', wide: true, onPick: (v) => { const x = fieldOf(d, v); c.field = v; c.op = x.kind === 'number' ? 'over' : 'is'; c.value = x.kind === 'choice' ? x.choices[0] : x.kind === 'number' ? 0 : ''; touch(); drawSide(); } }), gone && iconButton('Take it out', 'close', gone, 'quiet sm')), h('div', { class: 'rule-row' }, seg(ops, c.op, (v) => { c.op = v; touch(); }, 'How'), val)); };
  const head = (ic, title, text) => h('div', { class: 'wr-what' }, h('span', { class: 'panel-ic' }, icon(ic, 17)), h('div', null, h('b', null, title), h('small', null, text)));
  function drawSide() {
    const s = j.steps.find((x) => x.id === picked); if (picked !== 'who' && !s) picked = 'start';
    if (picked === 'start') { const name = input({ value: j.name, maxlength: 80 }), tr = d.triggers.find((t) => t.id === j.trigger.type); name.addEventListener('input', () => { j.name = name.value; touch(false); });
      return fill(side, head('trigger', 'The start', 'What begins it, and what it is'), field('Name', name, 'Only you see it.'), field('Starts when', select(d.triggers.map((t) => [t.id, t.name, TRIG[t.id]]), j.trigger.type, { label: 'Starts when', wide: true, search: false, onPick: (v) => { const x = d.triggers.find((t) => t.id === v); j.trigger = { type: v, ...(x.needs === 'days' ? { days: 7 } : {}), ...(x.needs === 'label' ? { label: '' } : {}) }; touch(); drawSide(); } })),
        tr?.needs === 'days' && field('After how many days', numIn(j.trigger.days, (v) => { j.trigger.days = v; }, { min: 1 })), tr?.needs === 'label' && (() => { const el = input({ value: j.trigger.label || '', maxlength: 40, placeholder: 'early' }); el.addEventListener('input', () => { j.trigger.label = el.value.trim(); touch(); }); return field('Which label or tag', el, { icon: 'tag' }); })(),
        field('What it is', seg(Object.entries(WHY), j.kind, (v) => { j.kind = v; touch(); drawSide(); }, 'What it is'), j.kind === 'marketing' ? 'Goes only to active people who chose the topic below.' : 'Something they need to know. Never sent to anyone who unsubscribed.'), j.kind === 'marketing' && field('Topic they chose', select(d.topics.map((t) => [t, t, 'tag']), j.topic, { label: 'Topic', wide: true, search: false, onPick: (v) => { j.topic = v; touch(); } }))); }
    if (picked === 'who') return fill(side, head('filter', 'Who it is for', 'Looked at when it starts'), j.conditions.list.length > 1 && seg([['all', 'All must be true'], ['any', 'Any is enough']], j.conditions.match, (v) => { j.conditions.match = v; touch(); }, 'How they add up'),
      j.conditions.list.map((c, i) => ruleEdit(c, () => { j.conditions.list.splice(i, 1); touch(); drawSide(); })), !j.conditions.list.length && h('p', { class: 'muted' }, 'No conditions: everyone it starts for goes in.'), j.conditions.list.length < 10 && button('Add a condition', '', () => { j.conditions.list.push({ field: 'plan', op: 'is', value: 'free' }); touch(); drawSide(); }, 'plus'));
    const [name, ic, text] = STEP[s.type];
    if (s.type === 'wait') return fill(side, head(ic, name, text), h('div', { class: 'grid two-up' }, field('Days', numIn(s.days, (v) => { s.days = v; })), field('Hours', numIn(s.hours, (v) => { s.hours = v; }))), h('p', { class: 'muted small' }, 'Counted from the step before. Emails go out within 15 minutes of their time.'));
    if (s.type === 'label') { const el = input({ value: s.label || '', maxlength: 24, placeholder: 'greeted' }); el.addEventListener('input', () => { s.label = el.value.trim(); touch(); }); return fill(side, head(ic, name, text), seg([['add', 'Add'], ['remove', 'Take off']], s.do || 'add', (v) => { s.do = v; touch(); }, 'Add or take off'), field('Label', el, { icon: 'tag' })); }
    if (s.type === 'stopif') return fill(side, head(ic, name, text), ruleEdit(s), h('p', { class: 'muted small' }, 'When it is true, the person leaves here and gets nothing more. Everyone else goes on to the next step.'));
    const t = d.templates.find((x) => x.id === s.template), fits = d.templates.filter((x) => !x.archived || x.id === s.template).sort((a, b) => (b.kind === 'journey') - (a.kind === 'journey'));
    const edit = async (tpl) => { if (dirty) { if (problem()) { if (!await sure({ title: 'Leave this page?', text: 'The journey has changes that cannot be saved yet: ' + problem()[0], go: 'Leave', kind: 'stop' })) return; } else await save(); } dirty = false; const back = () => open('journeys', j.id || ''); leaving(null); editTemplate(d.lists, tpl, { back, backWords: 'Back to the journey' }); };
    return fill(side, head(ic, name, text), field('Which email', select(fits.map((x) => [x.id, x.name, 'mail', x.subject]), s.template, { label: 'Which email', wide: true, onPick: (v) => { s.template = v; touch(); drawSide(); } })), t ? [h('button', { type: 'button', class: 'tpl-pic', 'aria-label': 'Open this email', onclick: () => edit(t).catch(fail) }, mailThumb(async () => (await api('template-look', { id: t.id })).html)), button('Edit this email', '', () => edit(t), 'edit')] : null,
      button('Write a new one', t ? 'quiet' : '', async () => { const n2 = await ask({ title: 'A new email for this journey', label: 'Name', placeholder: 'A week later', go: 'Write it', check: (v) => (v.length < 2 ? 'Give it a name.' : '') }); if (!n2) return; const made = (await api('template-save', { name: n2, kind: 'journey', subject: n2, preheader: '', heading: '', body: 'Hi {first},\n\nWrite here what you want to say.', theme: undefined })).template; d.templates.push(made); s.template = made.id; touch(); await edit(made); }, 'plus'));
  }

  // try it: who it fits today, and what would happen to one person. Nothing is sent.
  function tryIt() {
    const m = drawer('Try it'), who = input({ type: 'email', placeholder: 'asha@example.com', autocomplete: 'off' }), out = h('div', { class: 'stack-y' });
    const look = async () => { const r = await api('journey-try', { journey: shape(j), ...(who.value.trim() ? { email: who.value.trim() } : {}) }), p = r.person;
      fill(out, h('div', { class: 'aud-count' }, h('div', null, h('b', { class: 'aud-n' }, num(r.match)), h('span', { class: 'muted' }, `${r.match === 1 ? 'person fits' : 'people fit'} today`)), r.sample?.length ? h('p', { class: 'muted small' }, 'Such as ' + r.sample.map((x) => x.name || x.email).join(', ') + '.') : null),
        p && [h('h3', null, p.enters ? `${p.email} would go in` : `${p.email} would not go in`), p.why?.length ? h('ul', { class: 'why' }, p.why.map((x) => h('li', null, x))) : null, p.steps?.length ? h('ol', { class: 'timeline' }, p.steps.map((x) => h('li', { class: 'tl-item ' + (x.would ? 'good' : '') }, h('i', null, icon(STEP[x.type]?.[1] || 'info', 15)), h('div', null, h('b', null, x.text), x.at && h('small', null, when(x.at))), !x.would && pill('plain', 'Not this one')))) : null]); };
    who.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); look().catch(fail); } });
    m.show(m.head, h('p', { class: 'muted' }, 'Nothing is sent and nothing is saved.'), field('One person, if you like', who, { icon: 'mail', optional: true, hint: 'We show what each step would do for them.' }), h('div', null, button('Look', 'pri', look, 'flask')), out); who.focus(); look().catch(fail);
  }
  leaving(() => !dirty); named(); buttons(); if (!j.id) state.textContent = 'Not saved yet';
  drawFlow(); drawSide(); paint([h('div', { class: 'flow-page' }, h('div', { class: 'flow-wrap' }, flow), side)]);
}

export default { lede: 'Emails that go out by themselves when something happens.', commands: [['Make a journey', 'New journey', 'plus']], load: async ({ item } = {}) => {
  const [d, t] = await Promise.all([api('journeys'), api('templates')]);
  Object.assign(d, { lists: t, templates: t.custom || [], topics: d.fields.find((f) => f.id === 'topic')?.choices || ['product'] });
  const one = item && d.journeys.find((j) => j.id === item); if (one) { setTimeout(() => build(d, one)); return []; }
  return list(d);
} };
