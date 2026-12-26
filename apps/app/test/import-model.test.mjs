// The review of an imported resume as plain data: changing, splitting, merging, and what would be saved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readResume } from "../../../services/app/src/resume.mjs";
import { propose } from "../../../services/app/src/propose.mjs";
import * as m from "../src/components/import/model.ts";

const TEXT = `Asha Rao
Pune, India

Experience
Senior Engineer, Northwind Labs, Pune
Jan 2022 - Present
• Built the tracker in Go. Wrote its guide.
• Mentored three engineers

Engineer, Northwind Labs, Pune
2019 - 2021
• Fixed the slowest pages

Skills
Go, SQL`;
const fresh = (have) => propose(readResume(TEXT), have);

test("what is confirmed is only what is ticked, with the months of the job", () => {
  let p = fresh();
  p = m.setPoint(p, "p1", { on: false });
  p = m.setSkill(p, "SQL", false);
  const c = m.confirmed(p, "id", "a.pdf", { name: "", headline: "" });
  assert.deepEqual(c.entries.map((e) => [e.text, e.job, e.from, e.to]), [["Built the tracker in Go. Wrote its guide.", "j0", "2022-01", ""], ["Fixed the slowest pages", "j1", "2019", "2021"]]);
  assert.deepEqual([c.skills, c.profile, c.jobs.length], [[{ name: "Go" }], { name: "Asha Rao", place: "Pune, India" }, 2]);
  assert.deepEqual(m.counts(c, []), { entries: 2, companies: 2, merged: 0, projects: 0, skills: 1, profile: 2 });
  assert.equal(m.confirmed(m.takeJob(p, "j0", false), "id", "", { name: "", headline: "" }).entries.length, 1, "a job left out takes its points with it");
});

test("a point can be cut in two and put together again", () => {
  const p = fresh(), parts = m.halves("Built the tracker in Go. Wrote its guide.");
  assert.deepEqual(parts, ["Built the tracker in Go.", "Wrote its guide."]);
  assert.deepEqual(m.halves("Cut the bill by half and trained two engineers"), ["Cut the bill by half", "Trained two engineers"]);
  assert.equal(m.halves("Built search"), null);
  const two = m.splitPoint(p, "p0", parts);
  assert.deepEqual(two.jobs[0].points.map((x) => x.id), ["p0", "p0b", "p1"]);
  const one = m.mergeNext(two, "p0");
  assert.deepEqual([one.jobs[0].points.length, one.jobs[0].points[0].text], [2, "Built the tracker in Go. Wrote its guide."]);
  assert.equal(m.mergeNext(p, "p1").jobs[0].points.length, 2, "the last one has nothing after it");
});

test("projects: made once, found by name, filed under", () => {
  let p = fresh(), key;
  [p, key] = m.addProject(p, "Tracker", "j0");
  p = m.fileUnder(p, ["p0", "p1"], key);
  const [same, again] = m.addProject(p, " tracker ", "j1");
  assert.deepEqual([again, same.projects.length], [key, 1]);
  const c = m.confirmed(p, "id", "", { name: "", headline: "" });
  assert.deepEqual([c.projects.map((x) => [x.name, x.job]), c.entries.map((e) => e.project)], [[["Tracker", "j0"]], [key, key, ""]]);
  const off = m.confirmed(m.setProject(p, key, { on: false }), "id", "", { name: "", headline: "" });
  assert.deepEqual([off.projects.length, off.entries[0].project], [0, ""], "a project left out is not named by a point");
});

test("the whole job at once, and what must be put right first", () => {
  let p = m.toAll(fresh(), "j0", { kind: "learned", tag: "go" });
  assert.deepEqual(p.jobs[0].points.map((x) => [x.kind, x.tags.includes("go")]), [["learned", true], ["learned", true]]);
  p = m.toAll(p, "j0", { on: false });
  assert.equal(m.taken(p).length, 1);
  p = m.setJob(m.setJob(p, "j1", "start", ""), "j1", "end", "");
  assert.match(m.problems(p)[0].text, /roughly when/);
  p = m.setJob(p, "j1", "company", "");
  assert.equal(m.problems(p).length, 2);
  assert.equal(m.swap(fresh(), "j0").jobs[0].company.value, "Senior Engineer");
});

test("a profile already filled is not changed unless asked, and lists are added to", () => {
  const now = { name: "Asha R.", headline: "", links: ["a.example"], education: [] };
  let p = fresh({ profile: now });
  assert.equal(m.profileOf(p, now).name, undefined);
  p = m.takePerson(p, "name", true);
  assert.equal(m.profileOf(p, now).name, "Asha Rao");
  p = { ...p, links: [{ value: "a.example", on: true }, { value: "b.example", on: true }] };
  assert.deepEqual(m.profileOf(p, now).links, ["a.example", "b.example"]);
});

test("without projects: points stay under their job, and only a project the resume writes about is kept", () => {
  let p = fresh(), key;
  [p, key] = m.addProject(p, "Guessed Thing", "j0");
  p = m.fileUnder(p, ["p0"], key);
  const plain = m.withoutProjects(p), c = m.confirmed(plain, "id", "", { name: "", headline: "" });
  assert.ok(!c.projects.some((x) => x.name === "Guessed Thing"));
  assert.ok(c.entries.length > 0 && c.entries.every((e) => e.project === "" && e.job));
  assert.equal(p.jobs[0].points[0].project, key, "the review itself is not changed, so the switch can go back");
  const own = { ...p, projects: [{ ...p.projects.find((x) => x.id === key), job: "", about: "A tool I built" }] };
  assert.equal(m.withoutProjects(own).projects.length, 1);
});
