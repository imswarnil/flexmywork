import assert from 'node:assert/strict';
import { test } from 'node:test';

import { countLine, goesLine, grouped } from '../src/components/ask/model.ts';

const now = new Date(2026, 11, 27, 9, 0);
const chat = (id, updatedAt, more = {}) => ({ id, title: id, count: 1, createdAt: updatedAt, updatedAt, goesAt: '', over: false, ...more });
const back = (days) => new Date(2026, 11, 27 - days, 8, 0).toISOString();

test('chats stand under the day they were last used, and an empty group is not shown', () => {
  const groups = grouped([chat('a', back(0)), chat('b', back(1)), chat('c', back(7)), chat('d', back(40))], now);
  assert.deepEqual(groups.map((g) => [g.title, g.chats.map((c) => c.id)]), [['Today', ['a']], ['Previous 7 days', ['b', 'c']], ['Older', ['d']]]);
  assert.deepEqual(grouped([], now), []);
});

test('the day a chat goes is shown when the plan keeps fewer, or when it is near', () => {
  const far = new Date(2027, 1, 20).toISOString(), near = new Date(2026, 11, 30).toISOString();
  assert.equal(goesLine(chat('a', back(0), { goesAt: far }), now), '');
  assert.match(goesLine(chat('a', back(0), { goesAt: far, over: true }), now), /^Goes on 20 February/);
  assert.match(goesLine(chat('a', back(0), { goesAt: near }), now), /^Goes on 30 December/);
});

test('questions are counted only near the limit', () => {
  assert.equal(countLine(3, 20), '');
  assert.equal(countLine(12, 20), '12 of 20 questions');
});
