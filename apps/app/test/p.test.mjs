// The public page's plain functions (public/p/model.js): the handle in an address, which links are used,
// how dates read, and the page made from the API's answer. The file is a browser script, so it is
// run here in an empty sandbox with no page in it. Run with `pnpm --filter @flexmywork/app test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const box = { URL };
const read = (file) => readFileSync(new URL(`../public/p/${file}`, import.meta.url), 'utf8');
for (const file of ['design.js', 'model.js', 'window.js', 'p.js', 'chat.js']) vm.runInNewContext(read(file), box);
const { FIRST } = box.FmwDesign;
const { handleFrom, keyFrom, talkFrom, safeLink, media, when, between, day, toModel, find, sayFor, THEMES, ACCENTS, VERSION } = box.FmwPage;
const plain = (x) => JSON.parse(JSON.stringify(x));

test('the handle is the address, and the older address still works', () => {
  assert.equal(handleFrom('/asha', ''), 'asha');
  assert.equal(handleFrom('/Asha-Rao/', ''), 'asha-rao');
  assert.equal(handleFrom('/p/asha', ''), 'asha');
  assert.equal(handleFrom('/p/asha/tracking-api', ''), 'asha');
  assert.equal(handleFrom('/p/', '?h=asha'), 'asha');
  assert.equal(handleFrom('/p/index.html', '?x=1&h=asha'), 'asha');
  assert.equal(handleFrom('/asha', '?h=other'), 'asha');
});

test('a handle that cannot be one is no handle', () => {
  for (const [path, search] of [['/', ''], ['/p/', ''], ['/asha/tool', ''], ['/p/asha/tool/more', '?h=asha'], ['/ab', ''], ['/-asha', ''], ['/a--b', ''], ['/a_b', ''], ['/%3Cscript%3E', ''], ['/%E0%A4%A', ''], ['/p/', '?h=../me'], ['/' + 'a'.repeat(31), '']]) {
    assert.equal(handleFrom(path, search), '', `${path}${search}`);
  }
});

test('what is after the # opens a window, the chat, or nothing', () => {
  for (const key of ['project-tracking-api', 'job-engineer-northwind', 'certificate-go', 'ask', 'write']) assert.equal(keyFrom(`#${key}`), key);
  for (const bad of ['', '#', '#about', '#project-', '#project-<b>', '#project-..%2Fx', '#talk=x', '#other-thing', null]) assert.equal(keyFrom(bad), '', String(bad));
  assert.equal(talkFrom(`#talk=${'a'.repeat(43)}`), 'a'.repeat(43));
  assert.equal(talkFrom('#talk=short'), '');
});

test('only web addresses become links, always https', () => {
  assert.deepEqual(plain(safeLink('https://example.com/asha')), { href: 'https://example.com/asha', label: 'example.com/asha' });
  assert.deepEqual(plain(safeLink('http://www.example.com/')), { href: 'https://www.example.com/', label: 'example.com' });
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
  assert.equal(between('2021-04', '2024-01'), 'Apr 2021 to Jan 2024');
  assert.equal(between('2021', ''), '2021 to now');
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
  assert.deepEqual(m.experience[0], { title: 'Engineer', company: 'Northwind', industry: 'Payments', place: 'Pune', when: '2022 to now', dates: 'Jan 2022 to now', key: 'job-engineer-northwind', projects: [{ name: 'Ledger', about: 'x', tech: ['Go'], links: [{ href: 'https://example.com/l', label: 'example.com/l' }] }] });
  assert.equal(m.projects.length, 1);
  assert.equal(m.projects[0].name, '<img src=x onerror=alert(1)>'); // kept as text; the page sets it with textContent
  assert.deepEqual(m.skills, [{ name: 'Go', level: 'Strong' }]);
  assert.deepEqual(m.entries, [{ date: '3 Mar 2026', machineDate: '2026-03-03', text: 'Shipped the ledger.', kind: 'Shipped', project: 'Ledger', tags: ['a', 'b', 'c', 'd'] }]);
  assert.equal(m.title, 'Asha Rao · Builds billing systems');
  assert.match(m.description, /^Asha Rao\. Builds billing systems\./);
  assert.deepEqual(m.nav.map((n) => n.id), ['about', 'experience', 'projects', 'log', 'skills']);
  assert.equal('extra' in m, false);
  assert.equal('handle' in m, false);
});

const OURS = '/p/media/0123456789abcdef/0123456789abcdef01234567.png';
test('the drawn sample pictures show in the preview only', () => {
  const drawn = 'data:image/svg+xml;utf8,%3Csvg%3E';
  assert.equal(media(drawn), '');
  assert.equal(media(drawn, true), drawn);
});
test('a picture is one of ours, and the preview may also show the person their own file', () => {
  assert.equal(media(OURS), OURS);
  assert.equal(media(OURS.replace('.png', '.pdf')), '', 'a file to download is not a picture');
  assert.equal(media(OURS.replace('.png', '.pdf'), false, 'pdf'), OURS.replace('.png', '.pdf'));
  const signed = 'https://files-bucket.s3.ap-south-1.amazonaws.com/users/x/avatar/y.png?X-Amz-Signature=z';
  for (const bad of [signed, 'https://example.com/x.png', '//example.com/x.png', '/p/media/../x.png', '/api/me', 'data:image/svg+xml,<svg>', 'javascript:alert(1)', '', null, {}]) assert.equal(media(bad), '', String(bad));
  assert.equal(media(signed, true), signed);
  for (const bad of ['https://example.com/x.png', 'javascript:alert(1)', 'data:text/html,x', '//example.com/x.png']) assert.equal(media(bad, true), '', bad);
});

test('projects that open in full', () => {
  const tool = { name: 'Tracking API', slug: 'tracking-api', about: 'What customers use.', role: 'Lead', summary: 'One line.', highlights: ['Webhooks', 7], outcome: 'Fewer calls.', start: '2025-01', end: '', status: 'building', teamSize: 4, cover: OURS, images: [{ src: OURS, caption: 'A screen' }, { src: 'https://example.com/x.png' }], tech: ['Go'], links: ['https://example.com/a', 'javascript:x', 'https://example.com/b'], linkNames: ['Code', '', 'Site'] };
  const m = plain(toModel({ name: 'Asha R.', experience: [{ company: 'Quillmate', role: 'Lead', start: '2024', projects: [tool, { name: 'Plain one' }] }], projects: [{ name: 'Side', slug: 'side' }, { name: 'Small' }] }));
  assert.deepEqual(m.cards.map((c) => c.name), ['Tracking API', 'Side', 'Small'], 'each once: the ones from a job, then the rest');
  const f = find(m, 'project-tracking-api'), c = f.item;
  assert.deepEqual([f.kind, f.at, f.all.length], ['project', 0, 2]);
  assert.deepEqual([c.at, c.role, c.when, c.dates, c.status, c.team, c.cover, c.highlights, c.images], ['Quillmate', 'Lead', '2025 to now', 'Jan 2025 to now', 'Being built', '4 people', OURS, ['Webhooks'], [{ src: OURS, caption: 'A screen', alt: '' }]]);
  assert.deepEqual(c.links.map((l) => l.label), ['Code', 'Site']);
  for (const none of ['project-nope', '', 'ask', 'constructor-x', 'project-small']) assert.equal(find(m, none), null, none);
  assert.equal('key' in m.cards[2], false);
  assert.equal('key' in toModel({ projects: [{ name: 'x', slug: '../me' }] }).cards[0], false);
});

test('the cover is the first picture, and two of one name have two addresses', () => {
  const other = OURS.replace('.png', '.jpg');
  const m = plain(toModel({ projects: [{ name: 'A', slug: 'a', cover: OURS, images: [{ src: other, caption: 'B' }, { src: OURS, caption: 'A' }] }], experience: [{ company: 'X', role: 'Lead' }, { company: 'X', role: 'Lead' }], certificates: [{ name: '\u65e5\u672c', date: '2020-05-01' }] }));
  assert.deepEqual(m.cards[0].images.map((i) => i.caption), ['A', 'B']);
  assert.deepEqual(m.experience.map((j) => j.key), ['job-lead-x', 'job-lead-x-2']);
  assert.deepEqual(m.certificates[0], { title: '\u65e5\u672c', when: '2020', date: '1 May 2020', key: 'certificate-one' });
  assert.equal(find(m, 'job-lead-x-2').at, 1);
});

test('sections come in the chosen order, and only the ones with something in them', () => {
  const page = { name: 'A', about: 'x', skills: [{ name: 'Go' }], education: [{ school: 'S', degree: 'D', start: '2014', end: '2018' }], certificates: [{ name: 'C', date: '2020-05-01' }], contact: true };
  assert.deepEqual(plain(toModel({ ...page, order: ['contact', 'skills', 'nope', 'skills'] }).nav.map((n) => n.id)), ['contact', 'skills', 'about', 'education', 'certificates']);
  assert.deepEqual(plain(toModel(page).nav.map((n) => n.id)), ['about', 'skills', 'education', 'certificates', 'contact']);
  assert.deepEqual(plain(toModel(page).education), [{ title: 'D', at: 'S', when: '2014 to 2018' }]);
  assert.deepEqual([toModel({ ...page, find: true }).find, toModel(page).find, toModel({ ...page, find: true }, true).find], [true, false, false], 'search engines only when the person said so');
  assert.deepEqual(plain(toModel({ open: { looking: 'A role' } }).open), { looking: 'A role' });
  assert.equal(toModel({}).open, null);
});

test('every look the page can be given is in the style sheet, and nothing in the page is inline', () => {
  const css = read('themes.css');
  for (const t of FIRST.filter((x) => x !== 'paper')) assert.ok(css.includes(`.ws-t-${t} {`), t);   // the others: design.test.mjs
  for (const file of ['index.html', 'preview.html']) {
    const html = read(file);
    assert.equal(/<script(?![^>]*src=)|<style|\sstyle=|\son\w+=/i.test(html), false, file);
    assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
    assert.deepEqual([...new Set([...html.matchAll(/\/p\/[\w.]+(\?v=\d+)?/g)].map((m) => m[1]))], [`?v=${VERSION}`], `${file}: the numbers move together`);
  }
  assert.equal(/unsafe|amazonaws|data:|blob:|robots/.test(read('index.html')), false, 'the public one allows nothing but our own files');
  for (const file of ['design.js', 'model.js', 'window.js', 'p.js', 'chat.js']) assert.equal(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|localStorage|sessionStorage|document\.cookie|\.style\b|setAttribute\('style'/.test(read(file).replace('sheet.cssRules[0].style;', '')), false, file);   // that one is a rule of a sheet made in design.js, not an element's
  for (const file of ['p.css', 'themes.css', 'window.css', 'chat.css', 'layout.css']) assert.equal(/gradient\(|@import|https?:/.test(read(file)), false, file);
});

test('each of the first eight themes with every named colour can be read, in the light and in the dark', () => {
  const css = read('themes.css'), vars = (sel) => [...css.matchAll(/^([^\n{}]+)\{([^}]*)\}/gm)].filter((m) => m[1].trim() === sel).flatMap((m) => [...m[2].matchAll(/(--ws-[\w-]+):\s*([^;]+);/g)].map((v) => [v[1], v[2]]));
  const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const t of FIRST) for (const a of ACCENTS) for (const dark of [false, true]) {
    if ((t === 'ink' && !dark) || (t === 'poster' && dark)) continue;
    const all = Object.fromEntries([...vars('.ws'), ...vars(`.ws-t-${t}`), ...vars(`.ws-a-${a}`), ...(t === 'poster' ? [...vars(".ws-t-poster[class*='ws-a-']"), ...vars(`.ws-t-poster.ws-a-${a}`)] : [])]);
    const c = (k) => { const m = /^light-dark\((#\w{6}), (#\w{6})\)$/.exec(all[k]); return m ? m[dark ? 2 : 1] : all[k]; };
    for (const [on, under] of [['ink', 'bg'], ['soft', 'bg'], ['accent', 'bg'], ['ink', 'card'], ['soft', 'card'], ['accent', 'card'], ['on', 'solid'], ['band-on', 'band']]) {
      const got = ratio(c(`--ws-${on}`), c(`--ws-${under}`));
      assert.ok(got >= 4.5, `${t}, ${a}, ${dark ? 'dark' : 'light'}: ${on} on ${under} is ${got.toFixed(2)}`);
    }
  }
});

const { parts, sourceOf, clock, wrong, sectionOf, asText } = box.FmwChat;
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
test('a quote leads to its section, and is copied with where it is from', () => {
  assert.deepEqual(['entry', 'project', 'job', 'skill', 'prepared', 'constructor'].map((k) => sectionOf(k)).slice(0, 5), ['log', 'projects', 'experience', 'skills', '']);
  assert.equal(asText([{ kind: 'project', title: 'Tracking API', where: 'Quillmate', text: 'What customers use.' }, { kind: 'prepared', text: 'Thirty days.' }], day, 'https://flexmywork.com/asha'), 'What customers use.\n(Tracking API · Quillmate)\n\nThirty days.\n\nFrom https://flexmywork.com/asha');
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
  assert.equal(sayFor(400, 'asha').title, 'There is no page here.');
  assert.match(sayFor(400, 'asha').text, /flexmywork\.com\/asha\. /);
  assert.equal(sayFor(400).again, false);
  for (const status of [429, 500, 0]) assert.equal(sayFor(status).again, true);
});
