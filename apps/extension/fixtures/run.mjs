// Runs the packed extension in a real Chrome against the made-up forms in this folder. Every address, the hiring systems' too, is answered
// by this script on this computer, so no company's page is ever opened. Needs openssl and Chrome (CHROME=<path> for another one).
//   scripts/pack-extension.sh https://localhost:8443 && node apps/extension/fixtures/run.mjs
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:https';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const here = import.meta.dirname, dir = mkdtempSync(join(tmpdir(), 'fmw-ext-')), PORT = 8443, APP = `https://localhost:${PORT}`;
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k'), '-out', join(dir, 'c'), '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' });
const FORMS = [[/greenhouse/, 'greenhouse'], [/lever/, 'lever'], [/ashby/, 'ashby'], [/smartrec/, 'smartrecruiters'], [/workable/, 'workable'], [/recruitee|careers\.example/, 'recruitee']];
const server = createServer({ key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }, (q, r) => {
  // as many companies have it: the posting is sent on to their own site, and only the form alone stays
  if (/greenhouse/.test(q.headers.host) && /\/jobs\//.test(q.url)) { r.writeHead(302, { location: 'https://careers.example.com/jobs/1' }); return r.end(); }
  const form = FORMS.find(([re]) => re.test(q.headers.host));
  r.setHeader('content-type', 'text/html'); r.end(form ? readFileSync(join(here, `${form[1]}.html`)) : '<!doctype html><title>The app, made up</title>');
}).listen(PORT);
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${join(dir, 'p')}`, '--no-first-run',
  '--ignore-certificate-errors', `--host-resolver-rules=MAP * 127.0.0.1:${PORT}, EXCLUDE localhost`, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const waits = new Map(); let n = 0, buf = '';
chrome.stdio[4].on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\0')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); const w = waits.get(m.id); if (w) { waits.delete(m.id); if (m.error) w[1](new Error(m.error.message)); else w[0](m.result); } } });
const cdp = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++n; waits.set(id, [ok, no]); chrome.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pages = async () => (await cdp('Target.getTargets')).targetInfos.filter((t) => t.type === 'page');
const attach = async (targetId) => (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId;
const js = async (s, expression) => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, s); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'script'); return r.result.value; };

const UUID = '01234567-89ab-cdef-0123-456789abcdef';
const packet = (url) => ({ v: 1, url, title: 'Platform Engineer', company: 'Example', fields: { firstName: 'Ada', lastName: 'Example', email: 'ada@example.com', phone: '+44 20 7946 0000', city: 'Pune', country: 'India', linkedin: 'https://linkedin.com/in/ada-example', github: 'https://github.com/ada-example', notice: '30 days', payNow: '10', payWanted: '12', permission: 'Citizen', relocate: 'Yes' },
  answers: [{ q: 'Are you authorized to work in India?', a: 'Yes' }, { q: 'Are you open to relocation?', a: 'Yes' }, { q: 'Why do you want to work here?', a: 'I like maps.' }], file: { name: 'Ada-Example.pdf', type: 'application/pdf', data: Buffer.from('%PDF-1.4 made up').toString('base64') } });
const READ = `(() => { const o = {}; for (const e of [...document.querySelectorAll('input,textarea,select'), ...(window.fields || [])]) { const k = e.id || e.name; if (e.type === 'radio') { if (e.checked) o[k] = e.value; else o[k] ??= ''; } else o[k] = e.type === 'file' ? [...e.files].map((f) => f.name + ':' + f.size).join() : e.type === 'checkbox' ? e.checked : e.value; } return { o, sent: window.sent, own: window.own, at: location.href }; })()`;
const FILE = 'Ada-Example.pdf:16';
let bad = 0;
const step = async (name, run) => { try { await run(); console.log('ok  ', name); } catch (e) { bad++; console.log('FAIL', name, '\n', e.message); } };
try {
  // A copy that may also see the made-up company's page: in real life the press on the button gives that, and a script can not press it.
  const copy = join(dir, 'ext'); cpSync(join(process.env.OUT || join(here, '../dist'), 'flexmywork-apply'), copy, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(copy, 'manifest.json'), 'utf8')); manifest.host_permissions.push('https://careers.example.com/*'); writeFileSync(join(copy, 'manifest.json'), JSON.stringify(manifest));
  const { id } = await cdp('Extensions.loadUnpacked', { path: copy });
  console.log('Loaded in', (await cdp('Browser.getVersion')).product);
  const app = await attach((await cdp('Target.createTarget', { url: `${APP}/jobs` })).targetId);
  await sleep(1500);
  const hand = (p, from = app) => js(from, `new Promise((r) => { const t = setTimeout(() => r('silent'), 1500); addEventListener('message', function on(e) { if (e.data?.from === 'fmw-extension' && e.data.kind === 'answer') { clearTimeout(t); removeEventListener('message', on); r(e.data.ok); } }); postMessage({ to: 'fmw-extension', kind: 'packet', packet: ${JSON.stringify(p)} }, location.origin); })`);
  const close = async () => { for (const t of await pages()) if (!t.url.startsWith(APP)) await cdp('Target.closeTarget', { targetId: t.targetId }); await sleep(300); };
  const apply = async (url, wait = 3000) => { await close(); assert.equal(await hand(packet(url)), true); await sleep(wait); const t = (await pages()).find((x) => !x.url.startsWith(APP)); const s = await attach(t.targetId); return { s, ...(await js(s, READ)) }; };
  const like = (got, want) => { for (const [k, v] of Object.entries(want)) assert.deepEqual(got.o[k], v, `${k}: ${JSON.stringify(got.o[k])}`); assert.equal(got.sent, 0, 'something was sent'); };

  await step('says it is here', async () => assert.match(await js(app, `new Promise((r) => { addEventListener('message', (e) => e.data?.kind === 'here' && r(e.data.version)); postMessage({ to: 'fmw-extension', kind: 'hello' }, location.origin); })`), /^\d/));
  await step('greenhouse', async () => like(await apply('https://job-boards.greenhouse.io/example/jobs/1'), { first_name: 'Ada', last_name: 'Example', email: 'ada@example.com', phone: '+44 20 7946 0000', resume: FILE, cover_letter: '', q1: 'https://linkedin.com/in/ada-example', q2: 'Yes', country: '', usa: '', w1: false, w2: false, gender: '', veteran: '', email_confirm_hp: '' }));
  await step('lever', async () => { const g = await apply(`https://jobs.lever.co/example/${UUID}`); assert.ok(g.at.endsWith('/apply')); like(g, { resume: FILE, name: 'Ada Example', email: 'ada@example.com', phone: '+44 20 7946 0000', location: 'Pune, India', org: '', 'urls[GitHub]': 'https://github.com/ada-example', 'cards[a][field0]': '30 days', 'cards[b]': 'Yes', consent: false }); });
  await step('ashby, drawn late', async () => { const g = await apply(`https://jobs.ashbyhq.com/example/${UUID}`, 4500); like(g, { _name: 'Ada Example', _email: 'ada@example.com', x1: '12', x2: '10', x3: 'I like maps.', x4: '' }); assert.equal(g.own._name, 'Ada Example'); });
  await step('smartrecruiters', async () => like(await apply('https://jobs.smartrecruiters.com/Example/1'), { a: 'Ada', b: 'Example', c: 'ada@example.com', d: 'ada@example.com', e: 'Pune', f: '', g: '' }));
  await step('workable, and what was there stays', async () => like(await apply('https://apply.workable.com/example/j/ABC/'), { firstname: 'Ada', lastname: 'Example', email: 'already@example.com', phone: '+44 20 7946 0000', resume: FILE, dis: '' }));
  await step('recruitee', async () => like(await apply('https://example.recruitee.com/o/engineer'), { n: 'Ada Example', m: 'ada@example.com', p: '+44 20 7946 0000', cv: FILE, r: '' }));
  await step('a filled packet is gone: the same page again stays empty', async () => { const t = (await pages()).find((x) => x.url.includes('recruitee')); const s = await attach(t.targetId); await cdp('Page.reload', {}, s); await sleep(2500); like(await js(s, READ), { n: '', m: '', cv: '' }); });
  await step("a company's own page waits for the person", async () => like(await apply('https://careers.example.com/jobs/1'), { n: '', m: '', cv: '' }));
  const said = () => js(app, 'JSON.stringify(window.reports || [])').then(JSON.parse);
  const press = async (agreed) => { const all = await pages(), page = all.find((x) => !x.url.startsWith(APP) && !x.url.startsWith('chrome-extension:')); const small = await cdp('Target.createTarget', { url: `chrome-extension://${id}/popup.html`, background: true }); await sleep(600); await cdp('Target.activateTarget', { targetId: page.targetId }); await sleep(300);
    const s = await attach(small.targetId), out = await js(s, `chrome.runtime.sendMessage({ kind: 'press', agreed: ${JSON.stringify(agreed)} })`); await cdp('Target.closeTarget', { targetId: small.targetId }); await sleep(1800); return { out, ...(await js(await attach(page.targetId), READ)) }; };
  await step('the app hears that the person has to press there, and then how many fields were filled', async () => {
    await js(app, `window.reports = []; addEventListener('message', (e) => { if (e.data?.from === 'fmw-extension' && e.data.kind === 'report') window.reports.push(e.data); }); 1`);
    await apply('https://careers.example.com/jobs/1'); assert.equal((await said()).at(-1)?.state, 'press');
    const g = await press(); assert.deepEqual(g.out, { ok: true }); like(g, { n: 'Ada Example', m: 'ada@example.com', cv: FILE });
    const last = (await said()).at(-1); assert.equal(last.state, 'filled'); assert.ok(last.filled >= 3); assert.deepEqual(Object.keys(last).sort(), ['filled', 'from', 'kind', 'left', 'state']); });
  await step('a page on another site is filled only after a yes to its name', async () => {
    await apply('https://www.example.com/jobs/1', 1200); const t = (await pages()).find((x) => !x.url.startsWith(APP)); await js(await attach(t.targetId), `location.href = 'https://careers.example.com/jobs/1'`); await sleep(1500);
    let g = await press(); assert.deepEqual(g.out, { ask: 'careers.example.com' }); like(g, { n: '', m: '' });
    g = await press('other.example.com'); assert.deepEqual(g.out, { ask: 'careers.example.com' }); like(g, { n: '' });
    g = await press('careers.example.com'); assert.deepEqual(g.out, { ok: true }); like(g, { n: 'Ada Example' }); });
  await step('the page moving on to another company gets nothing', async () => { await close(); await hand(packet('https://careers.example.com/jobs/1')); await sleep(1500); const t = (await pages()).find((x) => !x.url.startsWith(APP)); const s = await attach(t.targetId); await js(s, `location.href = 'https://jobs.lever.co/other/${UUID}/apply'`); await sleep(2500); like(await js(s, READ), { name: '', email: '', resume: '' }); });
  await step('a crooked packet is refused', async () => { assert.equal(await hand({ ...packet('https://jobs.lever.co/a'), url: 'http://jobs.lever.co/a' }), false); assert.equal(await hand({ ...packet('https://jobs.lever.co/a'), fields: { gender: 'x' } }), false); });
  await step('another site can not talk to it', async () => { const s = await attach((await cdp('Target.createTarget', { url: 'https://evil.example/' })).targetId); await sleep(800); assert.equal(await hand(packet('https://jobs.lever.co/a/b'), s), 'silent'); });
  await step('its own small window opens', async () => { const s = await attach((await cdp('Target.createTarget', { url: `chrome-extension://${id}/popup.html` })).targetId); await sleep(800); assert.match(await js(s, 'document.body.innerText'), /Flexmywork Apply/); });
  await step('"Save this job" opens the app with the page filled in, behind the #, and only for a secure page', async () => {
    const s = await attach((await cdp('Target.createTarget', { url: `chrome-extension://${id}/popup.html` })).targetId); await sleep(800);
    const at = (url) => js(s, `(async () => { document.getElementById('save').hidden = true; let made = ''; chrome.tabs.query = async () => [{ url: ${JSON.stringify(url)} }]; chrome.tabs.create = async (t) => { made = t.url; }; window.close = () => {}; await offer(); const shown = !document.getElementById('save').hidden; if (shown) await document.getElementById('keep').onclick(); return JSON.stringify([shown, made]); })()`).then(JSON.parse);
    assert.deepEqual(await at('https://careers.example.com/jobs/1?a=b#c'), [true, `${APP}/jobs?add=link#link=${encodeURIComponent('https://careers.example.com/jobs/1?a=b#c')}`]);
    for (const no of ['http://careers.example.com/1', 'chrome://extensions', `${APP}/jobs`, 'https://a:b@careers.example.com/1', '']) assert.deepEqual(await at(no), [false, ''], no);
  });
  if (process.env.SHOT) { const g = await apply(`https://jobs.lever.co/example/${UUID}`); const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 80 }, g.s); writeFileSync(process.env.SHOT, Buffer.from(data, 'base64'));
    for (const [name, url] of [['none', ''], ['job', 'https://careers.example.com/jobs/1']]) { await close(); if (url) { await hand(packet(url)); await sleep(1500); } const p = await attach((await cdp('Target.createTarget', { url: `chrome-extension://${id}/popup.html` })).targetId); await sleep(900);
      const shot = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 85, clip: { x: 0, y: 0, width: 340, height: 420, scale: 2 } }, p); writeFileSync(process.env.SHOT.replace(/\.jpg$/, `-${name}.jpg`), Buffer.from(shot.data, 'base64')); } }
} finally { chrome.kill(); server.close(); server.closeAllConnections(); await sleep(500); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Chrome is still putting its things away */ } }
console.log(bad ? `${bad} failed` : 'All good'); process.exit(bad ? 1 : 0);
