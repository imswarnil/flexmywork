import test from 'node:test';
import assert from 'node:assert/strict';
import { makeReads, FRESH_MS, KEEP_MS } from '../src/lib/reads.ts';

const make = () => { const s = { n: 0, t: 0, asked: [] }; s.reads = makeReads(async (p) => { s.asked.push(p); await null; return { p, n: ++s.n }; }, () => s.t); return s; };
const soon = () => new Promise((r) => setTimeout(r, 5));

test('the same thing is asked for once, and again only when it is old', async () => {
  const s = make();
  const [a, b] = await Promise.all([s.reads.get('/jobs'), s.reads.get('/jobs')]);
  assert.deepEqual(a, b); await s.reads.get('/jobs'); assert.equal(s.asked.length, 1);
  s.t = FRESH_MS + 1; let told = ''; s.reads.onNewer((p) => { told = p; });
  assert.equal((await s.reads.get('/jobs')).n, 1); await soon();   // the old one at once, the newer one behind it
  assert.equal(told, '/jobs'); assert.equal((await s.reads.get('/jobs')).n, 2); assert.equal(s.asked.length, 2);
  s.t += KEEP_MS + 1; assert.equal((await s.reads.get('/jobs')).n, 3);
});
test('a write makes old what it touched, and a read under way at that moment is not kept', async () => {
  const s = make(); await s.reads.get('/chats'); await s.reads.get('/jobs');
  s.reads.wrote('/chat-ask'); await s.reads.get('/jobs'); assert.equal(s.asked.length, 2); await s.reads.get('/chats'); assert.equal(s.asked.length, 3);
  const slow = s.reads.get('/goals'); s.reads.wrote('/goal'); await slow; await s.reads.get('/goals'); assert.equal(s.asked.filter((p) => p === '/goals').length, 2);
  s.reads.wrote('/signal'); await s.reads.get('/goals'); assert.equal(s.asked.filter((p) => p === '/goals').length, 2);
});
test('nothing of one person is given to the next, not even an answer still on its way', async () => {
  const s = make(); s.reads.belongsTo('ada'); await s.reads.get('/jobs'); const late = s.reads.get('/goals');
  s.reads.belongsTo('bob'); await late; await s.reads.get('/goals'); await s.reads.get('/jobs'); assert.equal(s.asked.length, 4);
});
test('news is always asked for, a failure is not kept, and picture addresses are never handed out late', async () => {
  const s = make(); await s.reads.get('/notifications'); await s.reads.get('/notifications'); assert.equal(s.asked.length, 2);
  await s.reads.get('/projects'); s.t = FRESH_MS + 1; assert.equal((await s.reads.get('/projects')).n, 4);
  let fail = true; const r = makeReads(async () => { if (fail) throw new Error('no'); return 1; });
  await assert.rejects(r.get('/jobs')); fail = false; assert.equal(await r.get('/jobs'), 1);
});
test('a copy: changing what one page got changes nothing for another', async () => { const s = make(); await s.reads.get('/jobs'); (await s.reads.get('/jobs')).p = 'x'; assert.equal((await s.reads.get('/jobs')).p, '/jobs'); });
