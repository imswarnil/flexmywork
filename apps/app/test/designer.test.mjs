// The designer of the Website page: how a section moves, where one can be put, and which are on the page.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { drawn, gapsOf, nearest, putBefore, rowsOf, step } from '../src/components/website/designer/moves.ts';

const ORDER = ['about', 'experience', 'projects', 'log', 'skills', 'education', 'contact'];
const box = (x, y, w, h) => ({ x, y, w, h });

test('a section moves past the ones that are shown, and the hidden ones stay where they are', () => {
  const shown = ['about', 'projects', 'contact'];
  assert.deepEqual(step(ORDER, shown, 'projects', -1).filter((p) => shown.includes(p)), ['projects', 'about', 'contact']);
  assert.deepEqual(step(ORDER, shown, 'projects', 1).filter((p) => shown.includes(p)), ['about', 'contact', 'projects']);
  assert.deepEqual(step(ORDER, shown, 'about', 1).filter((p) => shown.includes(p)), ['projects', 'about', 'contact']);
  assert.deepEqual(step(ORDER, shown, 'about', -1), ORDER, 'the first cannot go up');
  assert.deepEqual(step(ORDER, shown, 'contact', 1), ORDER, 'the last cannot go down');
  for (const by of [-1, 1]) assert.deepEqual([...step(ORDER, shown, 'projects', by)].sort(), [...ORDER].sort(), 'nothing is lost');
  assert.deepEqual(putBefore(ORDER, 'skills', 'skills'), ORDER);
  assert.equal(putBefore(ORDER, 'about', null).at(-1), 'about');
});

test('two sections side by side are one row, with one place above and one under it', () => {
  const spots = [{ id: 'top', box: box(0, 0, 1000, 400) }, { id: 'about', box: box(0, 400, 1000, 200) }, { id: 'skills', box: box(0, 600, 500, 300) }, { id: 'education', box: box(500, 600, 500, 260) }, { id: 'contact', box: box(0, 900, 1000, 100) }];
  assert.deepEqual(rowsOf(spots).map((r) => r.map((s) => s.id)), [['about'], ['skills', 'education'], ['contact']]);
  const gaps = gapsOf(spots);
  assert.deepEqual(gaps.map((g) => [g.y, g.before]), [[400, 'about'], [600, 'skills'], [900, 'contact'], [1000, null]]);
  assert.equal(nearest(gaps, 640).before, 'skills');
  assert.equal(nearest(gaps, 5000).before, null);
  assert.deepEqual(gapsOf([spots[0]]), []);
});

test('what we say is on the page is what the page draws', () => {
  const root = {}; for (const f of ['design.js', 'model.js']) vm.runInNewContext(readFileSync(new URL(`../public/p/${f}`, import.meta.url), 'utf8'), root);
  const bare = { name: 'Ada', about: '', experience: [], projects: [], entries: [], skills: [], education: [], certificates: [], contact: false, order: ORDER };
  const job = (slug) => ({ company: 'Paper Co', role: 'Engineer', projects: [{ name: 'Billing', about: '', tech: [], links: [], ...(slug ? { slug } : {}) }] });
  for (const page of [bare, { ...bare, about: 'Hello', contact: true }, { ...bare, experience: [job()] }, { ...bare, experience: [job('billing')] }, { ...bare, certificates: [{ name: 'One', date: '2026-01-01' }], entries: [{ date: '2026-01-01', text: 'Did it', kind: 'work' }] }]) {
    const nav = [...new Set([...root.FmwPage.toModel(page, true).nav].map((n) => (n.id === 'certificates' ? 'education' : n.id)))];
    assert.deepEqual(drawn(page, ORDER), nav);
  }
});

test('nothing of the designer is in the files of the published page', () => {
  for (const f of ['index.html', 'p.js', 'design.js', 'model.js', 'window.js', 'p.css']) assert.equal(/contenteditable|\/designer\/|data-write/i.test(readFileSync(new URL(`../public/p/${f}`, import.meta.url), 'utf8')), false, f);
});
