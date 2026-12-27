// Prepare: the next interview, the one thing to do now, and the story in a project.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inDays, nextJob, nextThing, questionsOf, storiesOf, whole } from "../src/data/prepare-next.ts";

const TODAY = "2026-12-28";
const theme = (id, o = {}) => ({ id, kind: "skill", title: id, question: `Tell me about a time you used ${id}.`, evidence: [{ entry: { id: "e", text: "x", projectId: "p1" }, score: 1 }], note: "", ready: false, ...o });
const prep = (o = {}) => ({ date: "2027-01-05", themes: [theme("Go"), theme("Kafka", { evidence: [] })], gaps: ["Kafka"], common: [{ id: "about:self", question: "Tell me about yourself.", note: "", ready: false }], ask: "", after: "", ...o });

test("the page opens on the soonest interview that is still ahead", () => {
  const jobs = [{ id: "a", status: "saved" }, { id: "b", status: "interview" }, { id: "c", status: "applied" }];
  assert.equal(nextJob(jobs, { a: "2027-02-01", c: "2027-01-02", b: "2026-12-01" }, TODAY).id, "c");
  assert.equal(nextJob(jobs, { a: "2026-12-01" }, TODAY).id, "b", "one that is over does not count");
  assert.equal(nextJob([jobs[0]], {}, TODAY).id, "a");
  assert.equal(nextJob([], {}, TODAY), undefined);
  assert.deepEqual([0, 1, 6, -1, -3].map(inDays), ["today", "tomorrow", "in 6 days", "yesterday", "3 days ago"]);
});

test("there is one thing to do, and it follows what is there", () => {
  const next = (o, practised = 1) => nextThing(prep(o), practised, TODAY);
  assert.equal(next({}, 0).go, "practice");
  assert.deepEqual([next({}).part, next({}).id], ["Questions", "Kafka"], "a gap comes before the rest");
  const done = { themes: [theme("Go", { ready: true })], gaps: [] };
  assert.equal(next(done).id, "about:self");
  const all = { ...done, common: [] };
  assert.equal(next(all).part, "Ask them");
  assert.equal(next({ ...all, ask: "Who would I work with?" }).go, "practice");
  assert.equal(next({ date: "2026-12-20" }).part, "After");
  assert.equal(next({ date: "2026-12-20", after: "Fine." }, 0).go, "practice");
  assert.match(next({ date: TODAY }).what, /today/);
  assert.deepEqual(questionsOf(prep()).map((q) => q.id), ["Kafka", "Go", "about:self"]);
});

test("a story is what the person wrote, and says what is not written", () => {
  const p = (o) => ({ id: "p1", name: "Atlas", problem: "", highlights: [], outcome: "", ...o });
  const [a, b] = storiesOf([p({ id: "p2", name: "Birch", problem: "Slow", highlights: ["Did it"], outcome: "Fast" }), p({}), p({ id: "p3", name: "Empty" })], [{ text: "Wrote the import", projectId: "p1" }], [theme("Go")]);
  assert.deepEqual([a.name, a.did, a.fits, whole(a)], ["Atlas", ["Wrote the import"], 1, false], "asked for by the posting comes first");
  assert.deepEqual([b.name, whole(b)], ["Birch", true]);
});
