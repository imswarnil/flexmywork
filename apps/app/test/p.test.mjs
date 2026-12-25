// The public page's plain functions (public/p/p.js): the handle in an address, which links are used,
// how dates read, and the page made from the API's answer. The file is a browser script, so it is
// run here in an empty sandbox with no page in it. Run with `pnpm --filter @flexmywork/app test`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const box = { URL };
vm.runInNewContext(readFileSync(new URL('../public/p/p.js', import.meta.url), 'utf8'), box);
const { handleFrom, safeLink, when, day, toModel, sayFor } = box.FmwPage;
const plain = (x) => JSON.parse(JSON.stringify(x));

test('the handle comes from the path, then from ?h=', () => {
  assert.equal(handleFrom('/p/asha', ''), 'asha');
  assert.equal(handleFrom('/p/asha/', ''), 'asha');
  assert.equal(handleFrom('/p/Asha-Rao', ''), 'asha-rao');
  assert.equal(handleFrom('/p/', '?h=asha'), 'asha');
  assert.equal(handleFrom('/p/index.html', '?x=1&h=asha'), 'asha');
  assert.equal(handleFrom('/p/asha', '?h=other'), 'asha');
});

test('a handle that cannot be one is no handle', () => {
  for (const [path, search] of [['/p/', ''], ['/p/asha/more', ''], ['/p/asha/more', '?h=asha'], ['/p/ab', ''], ['/p/-asha', ''], ['/p/a--b', ''], ['/p/a_b', ''], ['/p/%3Cscript%3E', ''], ['/p/%E0%A4%A', ''], ['/p/', '?h=../me'], ['/p/' + 'a'.repeat(31), ''], ['/log', '']]) {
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
  assert.deepEqual(m.nav.map((n) => n.id), ['work', 'projects', 'skills', 'log']);
  assert.equal('extra' in m, false);
  assert.equal('handle' in m, false);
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
