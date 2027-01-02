// The next job: what to do now, roles to look for, and places while somebody types.
import { test } from "node:test";
import assert from "node:assert/strict";
import { doNext } from "../src/data/next-job.ts";
import { oneRole, roleIdeas } from "../src/data/role-ideas.ts";
import { findPlaces, lastPart, placesFrom } from "../src/data/find-places.ts";

const NOW = Date.parse("2027-01-20T10:00:00Z"), DAY = 86400000;
const job = (id, status, o = {}) => ({ id, status, title: `Role ${id}`, company: "Acme", updatedAt: new Date(NOW - DAY).toISOString(), ...o });
const facts = (o = {}) => ({ jobs: [], tailored: [], role: "Designer", alerts: 1, watches: 1, now: NOW, ...o });
const ids = (o, most) => doNext(facts(o), most).map((x) => x.id);

test("the nearest thing comes first: an offer, an interview, a quiet application, then resumes", () => {
  const jobs = [job("s", "saved"), job("a", "applied", { appliedAt: new Date(NOW - 9 * DAY).toISOString() }), job("i", "interview"), job("o", "offer"), job("c", "closed")];
  assert.deepEqual(ids({ jobs }), ["offer o", "interview i", "quiet a", "tailor s"]);
  assert.match(doNext(facts({ jobs }))[2].note, /9 days ago/);
  assert.deepEqual(ids({ jobs: [job("a", "applied", { appliedAt: new Date(NOW - 3 * DAY).toISOString() })] }), [], "three days is not quiet yet");
});

test("a saved job with a resume is ready to apply for, one without is to be tailored", () => {
  assert.deepEqual(ids({ jobs: [job("x", "saved"), job("y", "saved")], tailored: ["y"] }), ["apply y", "tailor x"]);
});

test("somebody who starts hears how to start, never more than four things", () => {
  assert.deepEqual(ids({ role: "", alerts: 0, watches: 0 }), ["role", "find", "alert", "dream"]);
  assert.equal(ids({ role: "", alerts: 0, watches: 0, jobs: ["a", "b"].map((i) => job(i, "interview")) }).length, 4);
  assert.deepEqual(ids({ jobs: [job("c", "closed")], plan: { id: "p", title: "Get ready", step: "Learn Go" } }), ["plan p"]);
});

test("role ideas: the one they want, the ones they held, and the ones two of their skills are asked for in", () => {
  const roles = (o) => roleIdeas(o).map((x) => x.role);
  assert.deepEqual(roles({ target: "Staff engineer, platform", held: ["Developer", "developer"] }), ["Staff engineer platform", "Developer"], "one role, though it has a comma");
  assert.deepEqual(roles({ skills: ["React"] }), [], "one skill decides nothing");
  assert.equal(roles({ skills: ["Figma", "User research", "Prototyping"] })[0], "Product Designer");
  assert.equal(roleIdeas({ skills: ["SQL", "Excel", "Python", "Java", "React", "TypeScript", "Docker", "AWS", "Jira", "Scrum", "SEO", "HubSpot"], most: 3 }).length, 3);
  assert.equal(oneRole(" Lead , growth "), "Lead growth");
});

test("places: what starts with the words first, the person's own country before the others", () => {
  const all = placesFrom(["Paris, France", "Parma, Italy", ["Mumbai, India", "Bombay"], "San Jose, United States", "São Paulo, Brazil"]);
  const names = (typed, home) => findPlaces(all, typed, home).map((p) => p.name);
  assert.deepEqual(names("par"), ["Paris, France", "Parma, Italy"]);
  assert.deepEqual(names("par", "italy"), ["Parma, Italy", "Paris, France"]);
  assert.deepEqual(names("bomb"), ["Mumbai, India"]);
  assert.deepEqual(names("sao"), ["São Paulo, Brazil"]);
  assert.deepEqual(names("jose"), ["San Jose, United States"]);
  assert.deepEqual(names("p"), []);
  assert.deepEqual(lastPart("Pune, Mum"), { before: "Pune,", now: "Mum" });
});
