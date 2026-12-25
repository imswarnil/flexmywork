// The person: the wider profile, the imported resume, the copy of everything, and removing it all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { rows, asked, fakeTable, jwks, ADA, BOB, bob, AWS_KEY, rowsOf, caller } from "./fake.mjs";
import { MAYA } from "./samples.mjs";

console.log = () => {};
const vector = Float32Array.from({ length: 512 }, (_, n) => (n === 0 ? 1 : 0));
const handler = makeHandler({ jwks, embed: async () => vector, tableFor: async (sub) => fakeTable(sub) });
const call = caller(handler);

test("the profile holds a place, links, an about text and the role wanted", async () => {
  const saved = await call("POST", "/api/me", { name: "Ada L.", place: " Pune,  India ", about: "I write things down.\r\n\r\n\r\n\r\nThen I ship them.  ", targetRole: "Staff Engineer", links: ["https://example.com/ada", " https://example.com/ada ", "github.com/ada-example"], plan: "paid", email: "ada@example.com" });
  assert.equal(saved.status, 200);
  assert.deepEqual([saved.place, saved.about, saved.targetRole, saved.links], ["Pune, India", "I write things down.\n\nThen I ship them.", "Staff Engineer", ["https://example.com/ada", "github.com/ada-example"]]);
  assert.deepEqual(Object.keys(rows.get(`USER#${ADA}|PROFILE`)).sort(), ["about", "createdAt", "links", "name", "pk", "place", "sk", "targetRole", "updatedAt"]);
  const me = await call("GET", "/api/me");
  assert.deepEqual([me.name, me.headline, me.place, me.targetRole, me.links.length, me.counts.entries], ["Ada L.", "", "Pune, India", "Staff Engineer", 2, 0]);
  assert.deepEqual([(await call("POST", "/api/me", { place: "", links: [] })).place, (await call("GET", "/api/me")).links], ["", []], "a field can be emptied");
  for (const bad of [{ about: "x".repeat(LIMITS.about + 1) }, { links: "one" }, { links: Array.from({ length: LIMITS.profileLinks + 1 }, (_, n) => `https://example.com/${n}`) }, { targetRole: 5 }, { about: `my key ${AWS_KEY}` }, { links: [`https://example.com/?k=${AWS_KEY}`] }]) {
    assert.equal((await call("POST", "/api/me", bad)).status, 422, JSON.stringify(bad).slice(0, 40));
  }
  assert.equal((await call("GET", "/api/me", null, bob)).targetRole, "", "another person has their own");
});

test("a resume's text is saved, parsed, read back, and its parts can be applied", async () => {
  assert.deepEqual([(await call("GET", "/api/resume")).resume, (await call("GET", "/api/resume")).parsed], [null, null]);
  const saved = await call("POST", "/api/resume", { name: "maya.pdf", text: MAYA, file: "ignored" });
  assert.equal(saved.status, 200);
  assert.deepEqual([saved.resume.name, saved.resume.chars > 500, saved.parsed.name, saved.parsed.experience.length, saved.parsed.skills.length], ["maya.pdf", true, "Maya Okafor", 2, 7]);
  const read = await call("GET", "/api/resume");
  assert.deepEqual([read.resume.name, read.resume.text.startsWith("Maya Okafor"), read.parsed.experience[0].company], ["maya.pdf", true, "Northwind Labs"]);
  assert.equal((await call("GET", "/api/resume", null, bob)).resume, null, "Bob sees no resume");
  for (const bad of [{}, { name: "x.pdf", text: "   " }, { name: "x.pdf", text: 5 }, { name: "x.pdf", text: "x".repeat(LIMITS.resumeText + 1) }, { name: "x.pdf", text: `Skills\n${AWS_KEY}` }]) assert.equal((await call("POST", "/api/resume", bad)).status, 422);
  assert.equal((await call("POST", "/api/resume", { name: "x", text: "y".repeat(LIMITS.bodyBytesFor.resume) })).status, 400, "too large a request");
  assert.equal((await call("POST", "/api/resume", { name: "second.docx", text: "Second\nSkills\nGo" })).parsed.skills[0], "Go");
  assert.equal(rowsOf(ADA, "RESUME").length, 1, "a new one replaces the old");

  const jobs = saved.parsed.experience.map((j) => ({ name: j.company, role: j.title, start: j.start, end: j.end, place: j.place, bullets: j.bullets }));
  const applied = await call("POST", "/api/resume-apply", { companies: jobs, skills: ["Python", "Go", "python"] });
  assert.deepEqual([applied.status, applied.companies.map((c) => [c.name, c.role, c.start, c.end, c.place]), applied.skills.map((s) => s.name), applied.skipped],
    [200, [["Northwind Labs", "Senior Software Engineer", "2022-01", "", "Pune"], ["Lumen Freight Pvt. Ltd.", "Software Engineer", "2018-06", "2021-12", ""]], ["Python", "Go"], 1]);
  assert.ok(!("bullets" in rows.get(`USER#${ADA}|COMPANY#${applied.companies[0].id}`)), "only the fields of a company are kept");
  const again = await call("POST", "/api/resume-apply", { companies: jobs, skills: ["Go", "SQL"] });
  assert.deepEqual([again.companies.length, again.skills.map((s) => s.name), again.skipped], [0, ["SQL"], 3], "what is already there is left alone");
  assert.equal((await call("GET", "/api/companies")).companies.length, 2);
  for (const bad of [{ companies: "all" }, { companies: [{ role: "No name" }] }, { companies: [null] }, { skills: [5] }, { skills: Array.from({ length: LIMITS.applySkills + 1 }, (_, n) => `s${n}`) },
    { companies: Array.from({ length: LIMITS.applyCompanies + 1 }, (_, n) => ({ name: `c${n}` })) }, { companies: [{ name: `k ${AWS_KEY}` }] }]) {
    assert.equal((await call("POST", "/api/resume-apply", bad)).status, 422, JSON.stringify(bad).slice(0, 40));
  }
  assert.equal((await call("POST", "/api/resume-apply", { companies: Array.from({ length: 20 }, (_, n) => ({ name: `a${n}` })) })).status, 200);
  assert.equal((await call("POST", "/api/resume-apply", { companies: Array.from({ length: 20 }, (_, n) => ({ name: `b${n}` })) })).status, 200);
  const full = await call("POST", "/api/resume-apply", { companies: Array.from({ length: 20 }, (_, n) => ({ name: `c${n}` })) });
  assert.deepEqual([full.status, /up to 50 companies/.test(full.error), rowsOf(ADA, "COMPANY#").length], [422, true, 42], "over the limit: none of that call is made");
  assert.equal(rowsOf(BOB, "COMPANY#").length + rowsOf(BOB, "SKILL#").length, 0);
});

test("education is part of the profile", async () => {
  const saved = await call("POST", "/api/me", { education: [{ school: " Riverbend  Institute of Technology ", degree: "B.Tech in Computer Science", start: "2014", end: "2018", grade: "9.1" }, { degree: "Diploma in Design" }] });
  assert.deepEqual([saved.status, saved.education], [200, [{ school: "Riverbend Institute of Technology", degree: "B.Tech in Computer Science", start: "2014", end: "2018" }, { school: "", degree: "Diploma in Design", start: "", end: "" }]]);
  assert.deepEqual([(await call("GET", "/api/me")).education.length, (await call("GET", "/api/me")).name, (await call("GET", "/api/me", null, bob)).education], [2, "Ada L.", []]);
  for (const bad of [{ education: "MIT" }, { education: [{}] }, { education: [null] }, { education: [{ school: "A", start: "March" }] }, { education: [{ school: `A ${AWS_KEY}` }] }, { education: Array.from({ length: LIMITS.education + 1 }, () => ({ school: "A" })) }]) {
    assert.equal((await call("POST", "/api/me", bad)).status, 422, JSON.stringify(bad).slice(0, 40));
  }
  assert.deepEqual((await call("POST", "/api/me", { education: [] })).education, []);
});

test("a resume can fill the profile and make projects, only from what the person ticked", async () => {
  const before = rowsOf(ADA, "COMPANY#").length;
  const out = await call("POST", "/api/resume-apply", {
    profile: { name: "Maya Okafor", headline: "Backend engineer", place: "Pune, India", about: "Backend engineer with six years of building payment systems.", links: ["linkedin.com/in/maya-example"],
      education: [{ school: "Riverbend Institute of Technology", degree: "B.Tech in Computer Science", start: "2014", end: "2018" }], email: "maya@example.com", plan: "paid" },
    companies: [{ name: "Harbor Health", role: "Engineer", start: "2016" }, { name: "Harbor Health", role: "Lead", start: "2020-03" }],
    projects: [{ name: "Booking flow", about: "The redesign.", tech: ["Go", "Postgres"], links: ["https://example.com/booking"], company: "harbor health", bullets: ["ignored"] },
      { name: "Trail maps", company: "Nobody Inc" }, { name: "Bird cam" }, { name: "booking FLOW" }],
    skills: ["Figma"],
  });
  assert.equal(out.status, 200);
  assert.deepEqual([out.profile.name, out.profile.headline, out.profile.place, out.profile.links, out.profile.education.length, out.profile.targetRole], ["Maya Okafor", "Backend engineer", "Pune, India", ["linkedin.com/in/maya-example"], 1, "Staff Engineer"], "what was not sent is left alone");
  assert.ok(!("email" in rows.get(`USER#${ADA}|PROFILE`)) && !("plan" in rows.get(`USER#${ADA}|PROFILE`)));
  const lead = out.companies.find((c) => c.role === "Lead");
  assert.deepEqual(out.projects.map((p) => [p.name, p.companyId, p.tech]), [["Booking flow", lead.id, ["Go", "Postgres"]], ["Trail maps", undefined, []], ["Bird cam", undefined, []]], "tied to the company of that name that started last; no match is a side project");
  assert.deepEqual([out.companies.length, out.skills.map((s) => [s.name, s.icon]), out.skipped, rowsOf(ADA, "COMPANY#").length], [2, [["Figma", "figma"]], 1, before + 2]);
  assert.ok(!("bullets" in rows.get(`USER#${ADA}|PROJECT#${out.projects[0].id}`)) && !("company" in rows.get(`USER#${ADA}|PROJECT#${out.projects[0].id}`)));
  const again = await call("POST", "/api/resume-apply", { projects: [{ name: "Bird cam" }], profile: { place: "" } });
  assert.deepEqual([again.projects, again.skipped, again.profile.place, again.profile.name], [[], 1, "", "Maya Okafor"]);
  assert.equal((await call("POST", "/api/resume-apply", {})).status, 400, "nothing to do");
  for (const bad of [{ profile: "Maya" }, { profile: [] }, { profile: { name: 5 } }, { profile: { about: `k ${AWS_KEY}` } }, { projects: [{}] }, { projects: [{ name: "X", company: 5 }] }, { projects: [{ name: "X", about: `k ${AWS_KEY}` }] },
    { projects: Array.from({ length: LIMITS.applyProjects + 1 }, (_, n) => ({ name: `p${n}` })) }]) {
    assert.equal((await call("POST", "/api/resume-apply", bad)).status, 422, JSON.stringify(bad).slice(0, 40));
  }
  assert.equal((await call("POST", "/api/resume-apply", { profile: {} })).status, 400);
  assert.equal(rowsOf(BOB, "PROJECT#").length, 0);
  await call("POST", "/api/me", { name: "Ada L." });
});

test("the export is everything of that person, without vectors or keys", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  for (let n = 0; n < 45; n++) { t.mock.timers.tick(1000); assert.equal((await call("POST", "/api/entry", { text: `Entry ${n} about invoices` })).status, 200); }
  await call("POST", "/api/entry", { text: "Bob's own entry" }, bob);
  await call("POST", "/api/job", { title: "Engineer", text: "The whole posting." });
  assert.ok(rowsOf(ADA, "ENTRY#").every((r) => typeof r.vec === "string"), "the entries do have vectors at rest");
  const out = await call("GET", "/api/export");
  assert.equal(out.status, 200);
  assert.deepEqual([out.profile.name, out.entries.length, out.companies.length, out.skills.length, out.jobs[0].text, out.resume.name, out.next], ["Ada L.", 45, 44, 4, "The whole posting.", "second.docx", null]);
  assert.deepEqual([out.folders, out.docs, out.watches, out.planDone, out.prepare, out.support, out.site.handle, out.projects.length, out.profile.education.length], [[], [], [], {}, [], [], "", 3, 1]);
  assert.equal(out.entries[0].text, "Entry 44 about invoices", "newest first, read over more than one page");
  for (const leak of ["vec", "embed", "USER#", ADA, "Bob's own", '"pk"', '"sk"']) assert.ok(!out.text.includes(leak), leak);
  assert.equal((await call("GET", "/api/export", null, bob)).entries.length, 1);

  const room = LIMITS.exportChars, size = LIMITS.exportPage; LIMITS.exportChars = 2000; LIMITS.exportPage = 10;   // a very large log comes in parts
  try {
    const one = await call("GET", "/api/export");
    assert.ok(one.entries.length < 45 && one.next === one.entries.at(-1).id);
    const got = [...one.entries];
    for (let next = one.next, calls = 0; next; calls++) {
      assert.ok(calls < 10);
      const more = await call("GET", "/api/export", null, undefined, { before: next });
      assert.equal(more.profile, undefined, "the later parts hold entries only");
      got.push(...more.entries); next = more.next;
    }
    assert.deepEqual([got.length, new Set(got.map((e) => e.id)).size], [45, 45], "no entry twice, none missed");
  } finally { LIMITS.exportChars = room; LIMITS.exportPage = size; }
  assert.equal((await call("GET", "/api/export", null, undefined, { before: "PROFILE" })).status, 400);
});

test("removing the account deletes every row of that person, and only theirs", async () => {
  for (const confirm of [undefined, "", "yes", "DELETE MY ACCOUNT", true]) assert.equal((await call("POST", "/api/account-remove", { confirm })).status, 422, String(confirm));
  const mine = rowsOf(ADA, "").length, bobs = JSON.stringify(rowsOf(BOB, ""));
  assert.ok(mine > 90, "profile, entries, companies, skills, a job, a resume and a counter");
  const out = await call("POST", "/api/account-remove", { confirm: "delete my account", sub: BOB, userId: BOB });
  assert.deepEqual([out.status, out.done, out.next], [200, true, "sign-out"]);
  assert.equal(rowsOf(ADA, "").length, 0);
  assert.equal(JSON.stringify(rowsOf(BOB, "")), bobs, "Bob's rows are exactly as they were");
  assert.ok(asked.every((a) => a.pk === `USER#${a.sub}`));
  assert.deepEqual([(await call("GET", "/api/me")).name, (await call("GET", "/api/entries")).entries.length], ["", 0], "signing in again finds an empty space");

  // a very large log may need more than one call
  for (let n = 0; n < 250; n++) rows.set(`USER#${ADA}|ENTRY#x${n}`, { pk: `USER#${ADA}`, sk: `ENTRY#x${n}` });
  const time = LIMITS.removeMs; LIMITS.removeMs = -1;
  try {
    const part = await call("POST", "/api/account-remove", { confirm: "delete my account" });
    assert.deepEqual([part.done, part.next, rowsOf(ADA, "").length > 0], [false, "again", true]);
  } finally { LIMITS.removeMs = time; }
  assert.equal((await call("POST", "/api/account-remove", { confirm: "delete my account" })).done, true);
  assert.equal(rowsOf(ADA, "").length, 0);
});
