// Writing made easy: several days at once, a reminder in the person's own calendar, and the week as a note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, kindOf, split, tagsOf, MOST } from '../src/data/catch-up.ts';
import { googleOf, icsOf } from '../src/data/remind.ts';
import { weekNote } from '../src/data/week-note.ts';

const NOW = new Date(2026, 11, 28, 15, 0);   // a Monday

test('the words for a day', () => {
  for (const [said, day] of [['today', '2026-12-28'], ['Yesterday', '2026-12-27'], ['Mon', '2026-12-28'], ['last Monday', '2026-12-21'], ['friday', '2026-12-25'], ['Thurs', '2026-12-24'], ['Tues', '2026-12-22'], ['22 Dec', '2026-12-22'], ['Dec 22nd', '2026-12-22'], ['Tue 22 Dec 2026', '2026-12-22'], ['30 Dec', '2025-12-30'], ['2026-12-01', '2026-12-01']]) assert.equal(dayOf(said, NOW), day, said);
  for (const none of ['monitor', 'fixed it', '31 Feb', '2027-01-02', '3 Jan 2027', '12/11', 'may', '']) assert.equal(dayOf(none, NOW), '', none);
});

test('pasted notes become entries with a day each', () => {
  assert.deepEqual(split('Monday\n- Fixed the export\n* [x] Reviewed two designs\n\n**Friday:** Shipped the new page\nHelped Priya\'s team: moved their data\n24 Dec - Wrote the handbook\n\nok', NOW), [
    { date: '2026-12-28', text: 'Fixed the export' }, { date: '2026-12-28', text: 'Reviewed two designs' }, { date: '2026-12-25', text: 'Shipped the new page' },
    { date: '2026-12-25', text: "Helped Priya's team: moved their data" }, { date: '2026-12-24', text: 'Wrote the handbook' }]);
  assert.deepEqual(split('Cut the time from 40 s to 6 s', NOW), [{ date: '2026-12-28', text: 'Cut the time from 40 s to 6 s' }]);
  assert.equal(split('A line\n'.repeat(100), NOW).length, MOST);
});

test('the kind of a line and its tags', () => {
  assert.deepEqual(['Helped Sam', 'Read about queues', 'Readied the launch', 'Stuck on the login bug'].map(kindOf), ['worked', 'learned', 'worked', 'challenge']);
  assert.deepEqual(tagsOf('Reviewed two designs #Design for #1204'), { text: 'Reviewed two designs for #1204', tags: ['design'] });
  assert.deepEqual(tagsOf('#go'), { text: '#go', tags: ['go'] });
});

test('the reminder starts on the next chosen day and names nobody', () => {
  const r = { days: [1, 2, 3, 4, 5], time: '17:30' }, ics = icsOf(r, NOW);
  assert.match(ics, /DTSTART:20261228T173000\r\n/); assert.match(ics, /BYDAY=MO,TU,WE,TH,FR\r\n/);
  assert.match(icsOf({ days: [5], time: '09:00' }, NOW), /DTSTART:20270101T090000/);
  assert.match(icsOf({ days: [1], time: '09:00' }, NOW), /DTSTART:20270104T090000/, 'nine has gone by today');
  const url = new URL(googleOf(r, NOW));
  assert.deepEqual([url.host, url.searchParams.get('dates'), url.searchParams.get('recur')], ['calendar.google.com', '20261228T173000/20261228T174000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR']);
});

test('the week as a note: their own words, by project, without what is private', () => {
  const e = (id, daysAgo, text, more = {}) => ({ id, daysAgo, text, time: '', kind: 'shipped', tags: [], ...more });
  const out = weekNote([e('1', 0, 'Shipped it', { project: 'Portal' }), e('2', 3, 'Wrote  the plan', { project: 'Portal' }), e('3', 2, 'Helped a team'), e('4', 1, 'Secret', { sensitive: true }), e('5', 9, 'Old'), e('6', 0, 'From a resume', { span: { from: '2020-01', to: '' } })], 7, (x) => x.project ?? '');
  assert.deepEqual(out, { count: 3, hidden: 1, text: 'Portal:\n- Wrote the plan\n- Shipped it\n\nOther work:\n- Helped a team' });
});
