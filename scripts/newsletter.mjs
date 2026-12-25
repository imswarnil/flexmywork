#!/usr/bin/env node
// Send an email to the newsletter list, by hand, from a maintainer's machine.
//
//   node scripts/newsletter.mjs preview update            write the email to /tmp and print the path
//   node scripts/newsletter.mjs test update you@mail.com  send it to one address
//   node scripts/newsletter.mjs send update               show how many people would get it (dry run)
//   node scripts/newsletter.mjs send update --yes         really send, to every active guest
//   node scripts/newsletter.mjs send welcome --missing --yes   only to guests who never got the welcome email
//   node scripts/newsletter.mjs send update --topic tips --yes     only to people who chose that topic
//   node scripts/newsletter.mjs send update --segment wall --yes   only to people we labelled that way
//
//   node scripts/newsletter.mjs count                         how many people per topic and segment (no addresses)
//   node scripts/newsletter.mjs label paid you@mail.com       put a segment on one person
//   node scripts/newsletter.mjs unlabel paid you@mail.com     take it off
//
// Topics and segments are listed in services/api/src/topics.mjs. Without --topic, an email goes to the
// topic its file names (`export const topic = "product"`), and the welcome email goes to everyone active.
//
// "update" is a file in services/api/src/emails/ (update.mjs). Copy it to write a new one.
// Uses the `flexmywork` AWS profile. Sending is slow on purpose: one email a second.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TABLE = 'flexmywork-newsletter', SITE = 'https://flexmywork.com', FROM = 'Flexmywork <admin@flexmywork.com>';
const [cmd, name, ...rest] = process.argv.slice(2);
if (!['preview', 'test', 'send', 'count', 'label', 'unlabel'].includes(cmd) || (cmd !== 'count' && !/^[a-z0-9-]+$/.test(name || ''))) {
  console.error('usage: newsletter.mjs preview|test|send <email-file> [address] [--yes]  |  count  |  label|unlabel <segment> <address>'); process.exit(2);
}
const aws = (args, input) => JSON.parse(execFileSync('aws', [...args, '--profile', 'flexmywork', '--region', 'ap-south-1', '--output', 'json'], { input, encoding: 'utf8', maxBuffer: 64e6 }) || '{}');

const { ALL_TOPICS, ALL_SEGMENTS } = await import(pathToFileURL(join(ROOT, 'services/api/src/topics.mjs')).href);

if (cmd === 'count') {
  const tally = { active: 0, unsubscribed: 0 }, by = {};
  let from;
  do {
    const page = aws(['dynamodb', 'scan', '--table-name', TABLE, '--projection-expression', '#s, topics, #g', '--expression-attribute-names', '{"#s":"status","#g":"segments"}',
      '--filter-expression', 'attribute_exists(#s)', ...(from ? ['--exclusive-start-key', JSON.stringify(from)] : [])]);
    for (const it of page.Items || []) {
      tally[it.status.S] = (tally[it.status.S] || 0) + 1;
      if (it.status.S === 'active') for (const k of [...(it.topics?.SS || []).map((t) => `topic ${t}`), ...(it.segments?.SS || []).map((g) => `segment ${g}`)]) by[k] = (by[k] || 0) + 1;
    }
    from = page.LastEvaluatedKey;
  } while (from);
  console.log(`active ${tally.active}, unsubscribed ${tally.unsubscribed}`);
  for (const k of Object.keys(by).sort().reverse()) console.log(`  ${k}: ${by[k]}`);
  process.exit(0);
}
if (cmd === 'label' || cmd === 'unlabel') {
  const who = (rest[0] || '').trim().toLowerCase();
  if (!ALL_SEGMENTS.includes(name) || !who.includes('@')) { console.error(`give a segment (${ALL_SEGMENTS.join(', ')}) and an address`); process.exit(2); }
  try {
    aws(['dynamodb', 'update-item', '--table-name', TABLE, '--key', JSON.stringify({ email: { S: who } }), '--condition-expression', 'attribute_exists(email)',
      '--update-expression', `${cmd === 'label' ? 'ADD' : 'DELETE'} #g :g`, '--expression-attribute-names', '{"#g":"segments"}', '--expression-attribute-values', JSON.stringify({ ':g': { SS: [name] } })]);
    console.log(cmd === 'label' ? 'Labelled.' : 'Label removed.');
  } catch { console.error('That address is not on the list.'); process.exit(1); }
  process.exit(0);
}

const mod = await import(pathToFileURL(join(ROOT, 'services/api/src/emails', `${name}.mjs`)).href);
const render = Object.values(mod).find((f) => typeof f === 'function' && /^render/.test(f.name));
// words changed in the admin console for this email (row `#email#<name>`), if any
let saved;
const savedWords = () => {
  if (saved !== undefined) return saved;
  const it = aws(['dynamodb', 'get-item', '--table-name', TABLE, '--key', JSON.stringify({ email: { S: `#email#${name}` } })]).Item;
  const s = (k) => it?.[k]?.S || '', l = (k) => (it?.[k]?.L || []).map((x) => x.S).filter(Boolean);
  return (saved = it ? { subject: s('subject'), preheader: s('preheader'), heading: s('heading'), buttonLabel: s('buttonLabel'), paragraphs: l('paragraphs'), noteParagraphs: l('noteParagraphs') } : null);
};
const flag = (n) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : undefined);
const topic = flag('--topic') ?? (name === 'welcome' ? undefined : mod.topic ?? 'product'), segment = flag('--segment');
if ((topic && !ALL_TOPICS.includes(topic)) || (segment && !ALL_SEGMENTS.includes(segment))) { console.error(`unknown topic or segment. Topics: ${ALL_TOPICS.join(', ')}. Segments: ${ALL_SEGMENTS.join(', ')}.`); process.exit(2); }
const unsubLink = (email, token) => `${SITE}/unsubscribe?e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}`;

const sendOne = (email, token) => {
  const unsubscribeUrl = unsubLink(email, token);
  const { subject, html, text } = render({ siteUrl: SITE, unsubscribeUrl, edit: savedWords() });
  const content = { Simple: {
    Subject: { Data: subject, Charset: 'UTF-8' },
    Body: { Html: { Data: html, Charset: 'UTF-8' }, Text: { Data: text, Charset: 'UTF-8' } },
    Headers: [{ Name: 'List-Unsubscribe', Value: `<${unsubscribeUrl}>, <mailto:admin@flexmywork.com?subject=unsubscribe>` }],
  } };
  aws(['sesv2', 'send-email', '--from-email-address', FROM, '--destination', JSON.stringify({ ToAddresses: [email] }), '--content', JSON.stringify(content)]);
};

if (cmd === 'preview') {
  const { subject, html } = render({ siteUrl: SITE, unsubscribeUrl: unsubLink('you@example.com', 'preview'), edit: savedWords() });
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
    const page = aws(['dynamodb', 'scan', '--table-name', TABLE, '--projection-expression', 'email, #t, welcomeSentAt',
      '--filter-expression', '#s = :a' + (topic ? ' AND contains(topics, :tp)' : '') + (segment ? ' AND contains(#g, :sg)' : ''),
      '--expression-attribute-names', JSON.stringify({ '#s': 'status', '#t': 'token', ...(segment ? { '#g': 'segments' } : {}) }),   // "segments" is a reserved word
      '--expression-attribute-values', JSON.stringify({ ':a': { S: 'active' }, ...(topic ? { ':tp': { S: topic } } : {}), ...(segment ? { ':sg': { S: segment } } : {}) }),
      ...(start ? ['--exclusive-start-key', JSON.stringify(start)] : [])]);
    for (const it of page.Items || []) if (!rest.includes('--missing') || !it.welcomeSentAt) guests.push({ email: it.email.S, token: it.token?.S || '' });
    start = page.LastEvaluatedKey;
  } while (start);
  const quota = aws(['sesv2', 'get-account']).SendQuota || {};
  const room = Math.floor((quota.Max24HourSend ?? 0) - (quota.SentLast24Hours ?? 0));
  console.log(`${guests.length} active guests${topic ? `, topic ${topic}` : ''}${segment ? `, segment ${segment}` : ''}. SES allows ${room} more emails in the next 24 hours.`);
  if (!rest.includes('--yes')) { console.log('Dry run. Add --yes to send.'); process.exit(0); }
  // the admin console can stop all email (the `#settings` row); a send by hand obeys it too
  const stopped = aws(['dynamodb', 'get-item', '--table-name', TABLE, '--key', '{"email":{"S":"#settings"}}']).Item?.emailsOff?.BOOL === true;
  if (stopped) { console.error('Email is stopped in the admin console. Start it there first. Not sending.'); process.exit(1); }
  if (guests.length > room) { console.error('That is more than SES allows today. Not sending.'); process.exit(1); }
  let ok = 0, failed = 0;
  for (const g of guests) {
    try {
      sendOne(g.email, g.token); ok++;   // addresses are never printed
      // remember what each person was last sent: useful later for "has not heard from us in a while"
      aws(['dynamodb', 'update-item', '--table-name', TABLE, '--key', JSON.stringify({ email: { S: g.email } }),
        '--update-expression', `SET lastSentAt = :t, lastEmail = :e${name === 'welcome' ? ', welcomeSentAt = :t' : ''} ADD sentCount :one`,
        '--expression-attribute-values', JSON.stringify({ ':t': { S: new Date().toISOString() }, ':e': { S: name }, ':one': { N: '1' } })]);
    } catch { failed++; }
    await new Promise((r) => setTimeout(r, 1100));
  }
  console.log(`Sent ${ok}, failed ${failed}.`);
}
