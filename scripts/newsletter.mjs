#!/usr/bin/env node
// Send an email to the guestlist, by hand, from a maintainer's machine.
//
//   node scripts/newsletter.mjs preview update            write the email to /tmp and print the path
//   node scripts/newsletter.mjs test update you@mail.com  send it to one address
//   node scripts/newsletter.mjs send update               show how many people would get it (dry run)
//   node scripts/newsletter.mjs send update --yes         really send, to every active guest
//   node scripts/newsletter.mjs send welcome --missing --yes   only to guests who never got the welcome email
//
// "update" is a file in services/api/src/emails/ (update.mjs). Copy it to write a new one.
// Uses the `flexmywork` AWS profile. Sending is slow on purpose: one email a second.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TABLE = 'flexmywork-guestlist', SITE = 'https://www.flexmywork.com', FROM = 'Flexmywork <admin@flexmywork.com>';
const [cmd, name, ...rest] = process.argv.slice(2);
if (!['preview', 'test', 'send'].includes(cmd) || !/^[a-z0-9-]+$/.test(name || '')) {
  console.error('usage: newsletter.mjs preview|test|send <email-file> [address] [--yes]'); process.exit(2);
}
const aws = (args, input) => JSON.parse(execFileSync('aws', [...args, '--profile', 'flexmywork', '--region', 'ap-south-1', '--output', 'json'], { input, encoding: 'utf8', maxBuffer: 64e6 }) || '{}');

const mod = await import(pathToFileURL(join(ROOT, 'services/api/src/emails', `${name}.mjs`)).href);
const render = Object.values(mod).find((f) => typeof f === 'function');
const unsubLink = (email, token) => `${SITE}/unsubscribe?e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}`;

const sendOne = (email, token) => {
  const unsubscribeUrl = unsubLink(email, token);
  const { subject, html, text } = render({ siteUrl: SITE, unsubscribeUrl });
  const content = { Simple: {
    Subject: { Data: subject, Charset: 'UTF-8' },
    Body: { Html: { Data: html, Charset: 'UTF-8' }, Text: { Data: text, Charset: 'UTF-8' } },
    Headers: [{ Name: 'List-Unsubscribe', Value: `<${unsubscribeUrl}>, <mailto:admin@flexmywork.com?subject=unsubscribe>` }],
  } };
  aws(['sesv2', 'send-email', '--from-email-address', FROM, '--destination', JSON.stringify({ ToAddresses: [email] }), '--content', JSON.stringify(content)]);
};

if (cmd === 'preview') {
  const { subject, html } = render({ siteUrl: SITE, unsubscribeUrl: unsubLink('you@example.com', 'preview') });
  const file = join(tmpdir(), `flexmywork-${name}.html`);
  writeFileSync(file, html);
  console.log(`Subject: ${subject}\nPreview written to ${file}`);
} else if (cmd === 'test') {
  const to = rest[0];
  if (!to || !to.includes('@')) { console.error('give the address to send the test to'); process.exit(2); }
  sendOne(to, 'test');
  console.log('Test sent.');
} else {
  // every active guest, read in pages
  const guests = [];
  let start;
  do {
    const page = aws(['dynamodb', 'scan', '--table-name', TABLE, '--filter-expression', '#s = :a', '--projection-expression', 'email, #t, welcomeSentAt',
      '--expression-attribute-names', '{"#s":"status","#t":"token"}', '--expression-attribute-values', '{":a":{"S":"active"}}',
      ...(start ? ['--exclusive-start-key', JSON.stringify(start)] : [])]);
    for (const it of page.Items || []) if (!rest.includes('--missing') || !it.welcomeSentAt) guests.push({ email: it.email.S, token: it.token?.S || '' });
    start = page.LastEvaluatedKey;
  } while (start);
  const quota = aws(['sesv2', 'get-account']).SendQuota || {};
  const room = Math.floor((quota.Max24HourSend ?? 0) - (quota.SentLast24Hours ?? 0));
  console.log(`${guests.length} active guests. SES allows ${room} more emails in the next 24 hours.`);
  if (!rest.includes('--yes')) { console.log('Dry run. Add --yes to send.'); process.exit(0); }
  if (guests.length > room) { console.error('That is more than SES allows today. Not sending.'); process.exit(1); }
  let ok = 0, failed = 0;
  for (const g of guests) {
    try {
      sendOne(g.email, g.token); ok++;   // addresses are never printed
      if (name === 'welcome') aws(['dynamodb', 'update-item', '--table-name', TABLE, '--key', JSON.stringify({ email: { S: g.email } }),
        '--update-expression', 'SET welcomeSentAt = :t', '--expression-attribute-values', JSON.stringify({ ':t': { S: new Date().toISOString() } })]);
    } catch { failed++; }
    await new Promise((r) => setTimeout(r, 1100));
  }
  console.log(`Sent ${ok}, failed ${failed}.`);
}
