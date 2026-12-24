#!/usr/bin/env node
// Look after the wall, from a maintainer's machine.
//   node scripts/wall.mjs list            the notes on the wall, numbered (no email addresses shown)
//   node scripts/wall.mjs remove 3        take note number 3 down (the person stays on the list)
//   node scripts/wall.mjs close | open    stop or allow new notes
import { execFileSync } from 'node:child_process';
const TABLE = 'flexmywork-newsletter', FN = 'flexmywork-subscribe';
const aws = (args) => JSON.parse(execFileSync('aws', [...args, '--profile', 'flexmywork', '--region', 'ap-south-1', '--output', 'json'], { encoding: 'utf8' }) || '{}');
const [cmd, arg] = process.argv.slice(2);

const notes = () => aws(['dynamodb', 'query', '--table-name', TABLE, '--index-name', 'wall-index', '--key-condition-expression', 'wall = :w',
  '--expression-attribute-values', '{":w":{"S":"1"}}', '--no-scan-index-forward']).Items || [];

if (cmd === 'list') {
  notes().forEach((n, i) => console.log(`${i + 1}. ${n.noteAt.S.slice(0, 16)}  ${n.message.S}${n.gif ? `  [GIF ${n.gif.S}]` : ''}`));
} else if (cmd === 'remove') {
  const n = notes()[Number(arg) - 1];
  if (!n) { console.error('no note with that number; run list first'); process.exit(1); }
  aws(['dynamodb', 'update-item', '--table-name', TABLE, '--key', JSON.stringify({ email: n.email }), '--update-expression', 'REMOVE wall, message, gif, noteAt']);
  console.log('Removed.');
} else if (cmd === 'close' || cmd === 'open') {
  const env = aws(['lambda', 'get-function-configuration', '--function-name', FN]).Environment.Variables;
  env.WALL_OPEN = cmd === 'open' ? 'true' : 'false';
  aws(['lambda', 'update-function-configuration', '--function-name', FN, '--environment', JSON.stringify({ Variables: env })]);
  console.log(`The wall is ${cmd === 'open' ? 'open' : 'closed'}.`);
} else {
  console.error('usage: wall.mjs list | remove <number> | close | open'); process.exit(2);
}
