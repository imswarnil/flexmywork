// The public page's plain functions (public/p/p.js): the handle in an address, which links are used,
// how dates read, and the page made from the API's answer. The file is a browser script, so it is
// run here in an empty sandbox with no page in it. Run with `pnpm --filter @flexmywork/app test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const box = { URL };
const read = (file) => readFileSync(new URL(`../public/p/${file}`, import.meta.url), 'utf8');
for (const file of ['p.js', 'chat.js']) vm.runInNewContext(read(file), box);
const { handleFrom, projectFrom, safeLink, media, when, day, toModel, caseOf, sayFor, THEMES, VERSION } = box.FmwPage;
const plain = (x) => JSON.parse(JSON.stringify(x));

test('the handle comes from the path, then from ?h=', () => {
  assert.equal(handleFrom('/p/asha', ''), 'asha');
  assert.equal(handleFrom('/p/asha/', ''), 'asha');
  assert.equal(handleFrom('/p/Asha-Rao', ''), 'asha-rao');
  assert.equal(handleFrom('/p/', '?h=asha'), 'asha');
  assert.equal(handleFrom('/p/index.html', '?x=1&h=asha'), 'asha');
  assert.equal(handleFrom('/p/asha', '?h=other'), 'asha');
});

test('a project has an address of its own under the handle', () => {
  assert.equal(handleFrom('/p/asha/tracking-api', ''), 'asha');
  assert.equal(projectFrom('/p/asha/tracking-api', ''), 'tracking-api');
  assert.equal(projectFrom('/p/asha/Tracking-API/', ''), 'tracking-api');
  assert.equal(projectFrom('/p/', '?h=asha&project=pagewatch'), 'pagewatch');
  for (const path of ['/p/asha', '/p/asha/', '/p/asha/%3Cb%3E', '/p/asha/..%2Fx', '/p/asha/-x']) assert.equal(projectFrom(path, ''), '', path);
});

test('a handle that cannot be one is no handle', () => {
  for (const [path, search] of [['/p/', ''], ['/p/asha/tool/more', ''], ['/p/asha/tool/more', '?h=asha'], ['/p/ab', ''], ['/p/-asha', ''], ['/p/a--b', ''], ['/p/a_b', ''], ['/p/%3Cscript%3E', ''], ['/p/%E0%A4%A', ''], ['/p/', '?h=../me'], ['/p/' + 'a'.repeat(31), ''], ['/log', '']]) {
    assert.equal(handleFrom(path, search), '', `${path}${search}`);
  }
});

test('only web addresses become links', () => {
  assert.deepEqual(plain(safeLink('https://example.com/asha')), { href: 'https://example.com/asha', label: 'example.com/asha' });
  assert.deepEqual(plain(safeLink('http://www.example.com/')), { href: 'http://www.example.com/', label: 'example.com' });
  assert.deepEqual(plain(safeLink('example.com/asha')), { href: 'https://example.com/asha', label: 'example.com/asha' });
  for (const bad of ['javascript:alert(1)', 'JaVaScript:alert(1)', ' javascript:alert(1)', 'mailto:someone@example.com', 'tel:+15550100', 'data:text/html,hi', 'ftp://example.com/x', 'file:///etc/hosts', '//example.com', 'https://', 'https://someone:secret@example.com', 'https://localhost/x', 'example', 'https://example.com/"onmouseover="x', 'https://example.com/ a', '', null, 42, {}]) {
    assert.equal(safeLink(bad), null, String(bad));
  }
});

test('dates read plainly', () => {
  assert.equal(when('2021-04', '2024-01'), '2021 to 2024');
  assert.equal(when('2021-04', ''), '2021 to now');
  assert.equal(when('2021', '2021-12'), '2021');
  assert.equal(when('', '2024'), '');
  assert.equal(day('2026-03-03'), '3 Mar 2026');
  assert.equal(day('2026-12-25'), '25 Dec 2026');
  assert.equal(day('2026-13-01'), '2026-13-01');
  assert.equal(day('last week'), 'last week');
  assert.equal(day(undefined), '');
});

test('the answer becomes a page with only safe parts', () => {
  const m = plain(toModel({
    handle: 'asha', theme: 'ink', name: ' Asha Rao ', headline: 'Builds billing systems', place: 'Pune', about: 'I like plain tools.',
    links: ['https://example.com/asha', 'javascript:alert(1)', 'https://example.com/asha', 'example.org'],
    experience: [{ company: 'Northwind', role: 'Engineer', industry: 'Payments', place: 'Pune', start: '2022-01', end: '', projects: [{ name: 'Ledger', about: 'x', tech: ['Go', 7, ''], links: ['mailto:a@example.com', 'https://example.com/l'] }] }, null, {}],
    projects: [{ name: '<img src=x onerror=alert(1)>', about: '', tech: [], links: [] }, 'nope'],
    skills: [{ name: 'Go', level: 'Strong', icon: 'go' }, { name: '' }, 'x'],
    entries: [{ date: '2026-03-03', text: 'Shipped the ledger.', kind: 'shipped', tags: ['a', 'b', 'c', 'd', 'e'], skills: [], project: 'Ledger' }, { date: '2026-03-04', text: '', kind: 'learned', tags: [] }],
    publishedAt: '2026-03-05T00:00:00Z', extra: 'ignored',
  }));
  assert.equal(m.theme, 'ink');
  assert.equal(m.name, 'Asha Rao');
  assert.deepEqual(m.links.map((l) => l.href), ['https://example.com/asha', 'https://example.org/']);
  assert.equal(m.experience.length, 1);
  assert.deepEqual(m.experience[0], { title: 'Engineer, Northwind', meta: 'Payments · Pune', when: '2022 to now', projects: [{ name: 'Ledger', about: 'x', tech: ['Go'], links: [{ href: 'https://example.com/l', label: 'example.com/l' }] }] });
  assert.equal(m.projects.length, 1);
  assert.equal(m.projects[0].name, '<img src=x onerror=alert(1)>'); // kept as text; the page sets it with textContent
  assert.deepEqual(m.skills, [{ name: 'Go', level: 'Strong' }]);
  assert.deepEqual(m.entries, [{ date: '3 Mar 2026', machineDate: '2026-03-03', text: 'Shipped the ledger.', kind: 'Shipped', project: 'Ledger', tags: ['a', 'b', 'c', 'd'] }]);
  assert.equal(m.title, 'Asha Rao · Builds billing systems');
  assert.match(m.description, /^Asha Rao\. Builds billing systems\./);
  assert.deepEqual(m.nav.map((n) => n.id), ['experience', 'projects', 'log', 'skills']);
  assert.equal('extra' in m, false);
  assert.equal('handle' in m, false);
});

const OURS = '/p/media/0123456789abcdef/0123456789abcdef01234567.png';
test('a picture is one of ours, and the preview may also show the person their own file', () => {
  assert.equal(media(OURS), OURS);
  assert.equal(media(OURS.replace('.png', '.pdf')), '', 'a file to download is not a picture');
  assert.equal(media(OURS.replace('.png', '.pdf'), false, 'pdf'), OURS.replace('.png', '.pdf'));
  const signed = 'https://files-bucket.s3.ap-south-1.amazonaws.com/users/x/avatar/y.png?X-Amz-Signature=z';
  for (const bad of [signed, 'https://example.com/x.png', '//example.com/x.png', '/p/media/../x.png', '/api/me', 'data:image/svg+xml,<svg>', 'javascript:alert(1)', '', null, {}]) assert.equal(media(bad), '', String(bad));
  assert.equal(media(signed, true), signed);
  for (const bad of ['https://example.com/x.png', 'javascript:alert(1)', 'data:text/html,x', '//example.com/x.png']) assert.equal(media(bad, true), '', bad);
});

test('projects with a page of their own', () => {
  const tool = { name: 'Tracking API', slug: 'tracking-api', about: 'What customers use.', role: 'Lead', summary: 'One line.', highlights: ['Webhooks', 7], outcome: 'Fewer calls.', start: '2025-01', end: '', status: 'building', teamSize: 4, cover: OURS, images: [{ src: OURS, caption: 'A screen' }, { src: 'https://example.com/x.png' }], tech: ['Go'], links: ['https://example.com/a', 'javascript:x', 'https://example.com/b'], linkNames: ['Code', '', 'Site'] };
  const m = plain(toModel({ name: 'Asha R.', experience: [{ company: 'Quillmate', role: 'Lead', start: '2024', projects: [tool, { name: 'Plain one' }] }], projects: [{ name: 'Side', slug: 'side' }, { name: 'Small' }] }));
  assert.deepEqual(m.cards.map((c) => c.name), ['Tracking API', 'Side', 'Small'], 'each once: the ones with a page, then the rest');
  const c = caseOf(m, 'tracking-api');
  assert.deepEqual([c.at, c.role, c.when, c.status, c.team, c.cover, c.highlights, c.images], ['Quillmate', 'Lead', '2025 to now', 'Being built', '4 people', OURS, ['Webhooks'], [{ src: OURS, caption: 'A screen' }]]);
  assert.deepEqual(c.links.map((l) => l.label), ['Code', 'Site']);
  assert.equal(caseOf(m, 'nope'), null);
  assert.equal(caseOf(m, ''), null);
  assert.equal('slug' in m.cards[2], false);
  assert.equal(caseOf(toModel({ projects: [{ name: 'x', slug: '../me' }] }), '../me'), null);
});

test('sections come in the chosen order, and only the ones with something in them', () => {
  const page = { name: 'A', about: 'x', skills: [{ name: 'Go' }], education: [{ school: 'S', degree: 'D', start: '2014', end: '2018' }], certificates: [{ name: 'C', date: '2020-05-01' }], contact: true };
  assert.deepEqual(plain(toModel({ ...page, order: ['contact', 'skills', 'nope', 'skills'] }).sections), ['contact', 'skills', 'about', 'education']);
  assert.deepEqual(plain(toModel(page).sections), ['about', 'skills', 'education', 'contact']);
  assert.deepEqual(plain(toModel(page).education), [{ title: 'D', at: 'S', when: '2014 to 2018' }]);
  assert.deepEqual([toModel({ ...page, find: true }).find, toModel(page).find, toModel({ ...page, find: true }, true).find], [true, false, false], 'search engines only when the person said so');
  assert.deepEqual(plain(toModel({ open: { looking: 'A role' } }).open), { looking: 'A role' });
  assert.equal(toModel({}).open, null);
});

test('every look the page can be given is in the style sheet, and nothing in the page is inline', () => {
  const css = read('p.css'), html = read('index.html');
  for (const t of THEMES.filter((x) => x !== 'paper')) assert.ok(css.includes(`.ws-t-${t} {`), t);
  assert.equal(/<script(?![^>]*src=)|<style|\sstyle=|\son\w+=/i.test(html), false);
  assert.match(html, /Content-Security-Policy/);
  assert.deepEqual([...html.matchAll(/\?v=(\d+)/g)].map((m) => m[1]), [VERSION, VERSION], 'the numbers move together');
  for (const file of ['p.js', 'chat.js']) assert.equal(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|localStorage|sessionStorage|document\.cookie/.test(read(file)), false, file);
});

const { parts, sourceOf, clock, wrong } = box.FmwChat;
test('in a talk only plain web addresses become links', () => {
  const cut = (t) => plain(parts(t, safeLink));
  assert.deepEqual(cut('See https://example.com/a. Thanks'), [{ text: 'See ' }, { text: 'example.com/a', href: 'https://example.com/a' }, { text: '. Thanks' }]);
  for (const t of ['javascript:alert(1)', '<a href=x>', 'https://x', 'https://me:pw@example.com', 'plain']) assert.deepEqual(cut(t), [{ text: t }], t);
  assert.deepEqual(cut(null), []);
});
test('an answer says where it is from', () => {
  assert.equal(sourceOf({ kind: 'entry', date: '2026-03-03', where: 'Ledger' }, day), '3 Mar 2026 · Ledger');
  assert.equal(sourceOf({ kind: 'project', title: 'Tracking API', where: 'Quillmate' }, day), 'Tracking API · Quillmate');
  assert.equal(sourceOf({ kind: 'skill' }, day), 'Skill');
  assert.equal(clock('nope', day), '');
  assert.match(clock('2026-03-03T10:05:00Z', day), /^\d{1,2} Mar 2026, \d\d:\d\d$/);
});
test('the form says what is missing', () => {
  const f = { name: 'Rae', email: 'rae@example.com', text: 'Hello' };
  assert.equal(wrong(f), '');
  for (const bad of [{ name: ' ' }, { email: 'x' }, { email: 'a@b, c@d.co' }, { text: '' }]) assert.notEqual(wrong({ ...f, ...bad }), '');
});

test('an unknown theme is paper, and a broken answer is an empty page', () => {
  assert.equal(toModel({ theme: 'x" onload="y' }).theme, 'paper');
  for (const bad of [null, undefined, 'x', 7, []]) {
    const m = toModel(bad);
    assert.equal(m.name, '');
    assert.equal(m.experience.length + m.projects.length + m.skills.length + m.entries.length + m.links.length, 0);
  }
});

test('what is said when there is no page', () => {
  assert.equal(sayFor(400), 'There is no page here.');
  assert.equal(sayFor(429), 'Try again in a minute.');
  assert.equal(sayFor(500), 'Try again in a minute.');
  assert.equal(sayFor(0), 'Try again in a minute.');
});
