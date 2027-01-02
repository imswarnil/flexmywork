#!/usr/bin/env node
// Reads the planning board of the console (services/admin/src/planning.mjs) on a maintainer's machine. It changes nothing.
//   node scripts/plan.mjs             what is open, under its epics, the most urgent first
//   node scripts/plan.mjs next        the ten to do next
//   node scripts/plan.mjs polish      what was built and is not good enough yet
//   node scripts/plan.mjs show 12     one card with all of it
//   node scripts/plan.mjs all         the done ones too
import { execFileSync } from 'node:child_process';

const PRIORITY = ['urgent', 'high', 'normal', 'low'], STATUS = ['doing', 'review', 'ready', 'inbox', 'done'];
const aws = (args) => JSON.parse(execFileSync('aws', [...args, '--profile', 'flexmywork', '--region', 'ap-south-1', '--output', 'json'], { encoding: 'utf8', maxBuffer: 64e6 }) || '{}');
const plain = (v) => ('S' in v ? v.S : 'N' in v ? Number(v.N) : 'BOOL' in v ? v.BOOL : 'L' in v ? v.L.map(plain) : 'M' in v ? Object.fromEntries(Object.entries(v.M).map(([k, x]) => [k, plain(x)])) : null);
const [cmd = 'open', arg] = process.argv.slice(2);
if (!['open', 'next', 'polish', 'show', 'all'].includes(cmd) || (cmd === 'show' && !/^(FMW-)?\d+$/i.test(arg || ''))) { console.error('usage: plan.mjs [next | polish | show <number> | all]'); process.exit(2); }

// the AWS command line follows the pages of a scan by itself
const rows = aws(['dynamodb', 'scan', '--table-name', 'flexmywork-newsletter', '--filter-expression', 'begins_with(email, :p)', '--expression-attribute-values', '{":p":{"S":"#issue#"}}']).Items || [];
const all = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, plain(v)]))).map(({ email, ...i }) => ({ id: email.slice('#issue#'.length), ...i }));
const rank = (i) => [PRIORITY.indexOf(i.priority), STATUS.indexOf(i.status), i.rank ?? 0];
all.sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
const say = (i) => `  FMW-${i.id}  ${i.priority}, ${i.status}, ${i.type}${i.area ? `, ${i.area}` : ''}${i.polish ? ', needs polish' : ''}  ${i.title}`;

if (cmd === 'show') {
  const i = all.find((x) => x.id === arg.replace(/^FMW-/i, ''));
  if (!i) { console.error('No card with that number.'); process.exit(1); }
  const epic = all.find((x) => x.id === i.epic);
  console.log([say(i).trim(), epic && `Epic: ${epic.title}`, i.from && `Asked by: ${i.from}`, i.details && `\n${i.details}`, i.checks?.length && `\nDone when:\n${i.checks.map((c) => `  [${c.done ? 'x' : ' '}] ${c.text}`).join('\n')}`,
    i.notes?.length && `\nHistory:\n${i.notes.map((n) => `  ${n.at.slice(0, 10)}  ${n.what}${n.text ? `: ${n.text}` : ''}`).join('\n')}`].filter(Boolean).join('\n'));
} else {
  const cards = all.filter((i) => i.type !== 'epic' && (cmd === 'all' || i.status !== 'done') && (cmd !== 'polish' || i.polish));
  if (!cards.length) console.log('Nothing here.');
  else if (cmd === 'next' || cmd === 'polish') cards.slice(0, cmd === 'next' ? 10 : undefined).forEach((i) => console.log(say(i)));
  else for (const e of [...all.filter((i) => i.type === 'epic'), { id: '', title: 'No epic' }]) {
    const mine = cards.filter((i) => (i.epic || '') === e.id || (!e.id && !all.some((x) => x.id === i.epic)));
    if (mine.length) console.log(`\n${e.id ? `FMW-${e.id}  ` : ''}${e.title}\n${mine.map(say).join('\n')}`);
  }
}
