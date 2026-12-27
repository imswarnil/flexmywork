// The Visitors tab: it has a name for everything the API counts, a day with nothing is a bar of nothing, and a comparison
// is only made when there is something to compare with.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEVICES, FROM, OPENS, TOPICS } from '../../../services/app/src/sitestats.mjs';
import { DEVICE_NAME, FROM_NAME, OPEN_NAME, TOPIC_NAME, barsOf, beside, named, namedProjects } from '../src/components/website/visitors-names.ts';

test('every counted name has words', () => {
  for (const [names, words] of [[FROM, FROM_NAME], [DEVICES, DEVICE_NAME], [OPENS, OPEN_NAME], [TOPICS, TOPIC_NAME]]) assert.deepEqual(Object.keys(words).sort(), [...names].sort());
});
const days = [{ day: '2026-02-27', visits: 3, visitors: 2, asks: 1, talks: 0 }];
test('each day of the period has a bar, over the end of a month', () => {
  const bars = barsOf({ start: '2026-02-25', today: '2026-03-03', days }, false);
  assert.deepEqual(bars.map((b) => [b.short, b.value]), [['25 Feb', 0], ['26 Feb', 0], ['27 Feb', 3], ['28 Feb', 0], ['1 Mar', 0], ['2 Mar', 0], ['3 Mar', 0]]);
  assert.equal(bars[2].long, 'Friday 27 Feb');
});
test('by week nothing is lost, and the last week ends today', () => {
  const bars = barsOf({ start: '2025-12-04', today: '2026-03-03', days }, true);
  assert.equal(bars.length, 13);
  assert.equal(bars.reduce((n, b) => n + b.value, 0), 3);
  assert.equal(bars.at(-1).long, '25 Feb to 3 Mar');
});
test('a comparison says so when there is nothing before', () => {
  const t = (visits) => ({ visits }), s = { span: 7, start: '2026-02-25', since: '2026-02-26', now: t(5), before: t(0) }, pick = (x) => x.visits;
  assert.equal(beside(s, pick), 'Nothing before this to compare with');
  assert.equal(beside({ ...s, since: '2026-02-20', before: t(7) }, pick), '2 fewer than the 7 days before');
  assert.equal(beside({ ...s, span: 1, since: '2026-02-20', before: t(5) }, pick), 'The same as yesterday');
});
test('a name we do not know is left out, and a removed project is counted without one', () => {
  assert.deepEqual(named({ linkedin: 1, google: 4, nonsense: 9 }, FROM_NAME).map((r) => r.id), ['google', 'linkedin']);
  assert.deepEqual(namedProjects({ a: 2, b: 1, c: 1 }, [{ id: 'a', name: 'One' }]).map((r) => [r.name, r.value]), [['One', 2], ['Projects you have since removed', 2]]);
});
