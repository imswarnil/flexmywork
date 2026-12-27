// Companies, projects, skills and saved jobs, and what an entry may point at: each person's own, each capped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { rows, asked, fakeTable, jwks, ADA, BOB, bob, AWS_KEY, rowsOf, caller, logged } from "./fake.mjs";

console.log = () => {};
const searches = [];
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub),
  gifSearch: async (key, q) => { searches.push([key, q]); if (q === "down") throw Object.assign(new Error("x"), { name: "GiphyBusy" }); return [{ gif: "https://media.giphy.com/media/abcd1234EFGH/giphy.gif", small: "https://media.giphy.com/media/abcd1234EFGH/100w.gif", title: "Yes" }]; } });
const call = caller(handler);
const ID = /^\d{8}T\d{9}Z-[0-9a-f]{12}$/;

let acme, hub, side;
test("a company is made, edited and listed, with only the fields we name", async () => {
  const made = await call("POST", "/api/company", { name: "  Acme   Freight ", industry: "Logistics", role: "Engineer", start: "2022-03", end: "", place: "Pune", confidential: true, alias: "a global freight firm", pk: `USER#${BOB}`, owner: BOB });
  assert.equal(made.status, 200);
  acme = made.company;
  assert.match(acme.id, ID);
  assert.deepEqual([acme.name, acme.industry, acme.role, acme.start, acme.end, acme.place, acme.confidential, acme.alias], ["Acme Freight", "Logistics", "Engineer", "2022-03", "", "Pune", true, "a global freight firm"]);
  assert.deepEqual(Object.keys(rows.get(`USER#${ADA}|COMPANY#${acme.id}`)).sort(), ["alias", "confidential", "createdAt", "id", "industry", "name", "pk", "place", "role", "sk", "start", "updatedAt"]);
  const edited = await call("POST", "/api/company", { id: acme.id, end: "2024", role: "Senior Engineer" });
  assert.deepEqual([edited.company.end, edited.company.role, edited.company.name], ["2024", "Senior Engineer", "Acme Freight"]);
  await call("POST", "/api/company", { name: "Older Co", start: "2019" });
  assert.deepEqual((await call("GET", "/api/companies")).companies.map((c) => c.name), ["Acme Freight", "Older Co"], "latest start first");
  for (const bad of [{}, { name: " " }, { name: "x".repeat(LIMITS.companyName + 1) }, { name: "A", start: "2024-13" }, { name: "A", start: "March 2024" }, { name: "A", start: "2024-05", end: "2023" },
    { name: "A", confidential: "yes" }, { name: "A", alias: 5 }, { name: `Key ${AWS_KEY}` }, { name: "A", alias: `the one with ${AWS_KEY}` }]) {
    assert.equal((await call("POST", "/api/company", bad)).status, 422, JSON.stringify(bad).slice(0, 50));
  }
  assert.equal((await call("POST", "/api/company", { id: acme.id })).status, 400, "nothing to save");
  assert.equal((await call("POST", "/api/company", { id: "20200101T000000000Z-000000000000", name: "Ghost" })).status, 400, "an id that does not exist is not made");
  assert.equal((await call("POST", "/api/company", { id: "PROFILE", name: "Ghost" })).status, 400);
  assert.equal(rowsOf(ADA, "COMPANY#").length, 2);
});

test("a project belongs to one of the person's own companies, or to none", async () => {
  const made = await call("POST", "/api/project", { name: "Dashboard Hub", companyId: acme.id, about: "Reports for carriers.\n\n\n\nWeekly.", links: ["https://example.com/hub"], tech: ["Go", "go", "Postgres"] });
  assert.equal(made.status, 200);
  hub = made.project;
  assert.deepEqual([hub.name, hub.companyId, hub.about, hub.links, hub.tech], ["Dashboard Hub", acme.id, "Reports for carriers.\n\nWeekly.", ["https://example.com/hub"], ["Go", "Postgres"]]);
  side = (await call("POST", "/api/project", { name: "Bird feeder cam" })).project;
  assert.equal(side.companyId, undefined, "a side project");
  assert.deepEqual((await call("GET", "/api/projects")).projects.map((p) => p.name), ["Bird feeder cam", "Dashboard Hub"]);
  assert.equal((await call("POST", "/api/project", { name: "X", companyId: "20200101T000000000Z-000000000000" })).status, 422, "a company that is not there");
  assert.equal((await call("POST", "/api/project", { name: "X", companyId: "PROFILE" })).status, 422);
  assert.equal((await call("POST", "/api/project", { name: "X", tech: Array.from({ length: LIMITS.tech + 1 }, (_, n) => `t${n}`) })).status, 422);
  assert.equal((await call("POST", "/api/project", { name: "X", about: `token ${AWS_KEY}` })).status, 422);
  assert.equal((await call("POST", "/api/project", { id: side.id, companyId: acme.id })).project.companyId, acme.id);
  assert.equal((await call("POST", "/api/project", { id: side.id, companyId: "" })).project.companyId, undefined, "and a side project again");
});

test("a skill is known by its name, whatever the capitals", async () => {
  const one = (await call("POST", "/api/skill", { name: "TypeScript", level: "advanced" })).skill;
  assert.match(one.id, /^[0-9a-f]{16}$/);
  const again = (await call("POST", "/api/skill", { name: "typescript", wantToLearn: true })).skill;
  assert.deepEqual([again.id, again.name, again.level, again.wantToLearn], [one.id, "typescript", undefined, true]);   // learning takes the level off
  await call("POST", "/api/skill", { name: "Go" });
  assert.deepEqual((await call("GET", "/api/skills")).skills.map((s) => s.name), ["Go", "Postgres", "typescript"], "with the tech of the project made above, which joined the list");
  assert.equal((await call("POST", "/api/skill", { name: "Go", level: "" })).skill.level, undefined);
  for (const bad of [{}, { name: "" }, { name: "Go", level: "wizard" }, { name: "Go", wantToLearn: 1 }, { name: "s".repeat(LIMITS.skillName + 1) }]) assert.equal((await call("POST", "/api/skill", bad)).status, 422);
  assert.equal((await call("POST", "/api/skill-remove", { id: one.id })).status, 200);
  assert.equal((await call("POST", "/api/skill-remove", { id: "PROFILE" })).status, 400);
  assert.deepEqual((await call("GET", "/api/skills")).skills.map((s) => s.name), ["Go", "Postgres"]);
});

let entry;
test("an entry can carry a project, skills and one GIF", async () => {
  const made = await call("POST", "/api/entry", { text: "Shipped the weekly report.", projectId: hub.id, project: "Hub", skills: ["Go", " go ", "SQL"], gif: "https://giphy.com/gifs/happy-dance-abcd1234EFGH" });
  assert.equal(made.status, 200);
  entry = made.entry;
  assert.deepEqual([entry.projectId, entry.project, entry.skills, entry.gif], [hub.id, "Hub", ["Go", "SQL"], "https://media.giphy.com/media/abcd1234EFGH/giphy.gif"]);
  assert.ok(!("vec" in entry) && !("embed" in entry), "nothing about the embedding in the answer");
  for (const gif of ["https://evil.example/x.gif", "http://media.giphy.com/media/abcd1234EFGH/giphy.gif", "javascript:alert(1)", 7, "https://media.giphy.com/media/abcd1234EFGH/giphy.gif.exe"]) {
    assert.equal((await call("POST", "/api/entry", { text: "x", gif })).status, 422, String(gif));
  }
  assert.equal((await call("POST", "/api/entry", { text: "x", projectId: "20200101T000000000Z-000000000000" })).status, 422, "a project that is not there");
  assert.equal((await call("POST", "/api/entry", { text: "x", projectId: acme.id })).status, 422, "a company's id is not a project");
  assert.equal((await call("POST", "/api/entry", { text: "x", skills: Array.from({ length: LIMITS.entrySkills + 1 }, (_, n) => `s${n}`) })).status, 422);
  const cleared = await call("POST", "/api/entry", { id: entry.id, gif: "", projectId: "" });
  assert.deepEqual([cleared.entry.gif, cleared.entry.projectId, cleared.entry.project], [undefined, undefined, "Hub"]);
  entry = (await call("POST", "/api/entry", { id: entry.id, projectId: hub.id })).entry;
});

test("GIF search needs a key, is capped per person per day, and says so", async () => {
  delete process.env.GIPHY_KEY;
  const off = await call("POST", "/api/gifs", { q: "yes" });
  assert.deepEqual([off.status, off.error], [422, "GIF search is not switched on yet."]);
  process.env.GIPHY_KEY = "test-key";
  const found = await call("POST", "/api/gifs", { q: "  happy   dance " });
  assert.deepEqual([found.status, found.gifs.length, found.gifs[0].title], [200, 1, "Yes"]);
  assert.deepEqual(searches.at(-1), ["test-key", "happy dance"]);
  assert.ok(!found.text.includes("test-key"), "the key never leaves");
  assert.equal((await call("POST", "/api/gifs", {})).status, 422);
  assert.equal((await call("POST", "/api/gifs", { q: "q".repeat(LIMITS.gifQuery + 1) })).status, 422);
  let down;
  const lines = await logged(async () => { down = await call("POST", "/api/gifs", { q: "down" }); });
  assert.deepEqual([down.status, down.error, lines], [422, "GIF search is resting. Try again in a while.", ["gif error GiphyBusy"]]);
  const counter = rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`);
  assert.equal(counter.gifs, 2, "only real searches are counted");
  counter.gifs = LIMITS.gifsPerDay;
  const over = await call("POST", "/api/gifs", { q: "one more" });
  assert.deepEqual([over.status, /20 GIF searches today/.test(over.error)], [429, true]);
  assert.equal((await call("POST", "/api/gifs", { q: "mine" }, bob)).status, 200, "Bob has his own count");
});

let job;
test("a job is saved, listed without its text, read with it, and moved along", async () => {
  const made = await call("POST", "/api/job", { title: "Senior Engineer", company: "Northwind", place: "Remote", url: "https://example.com/jobs/42", text: "We are hiring.\r\n\r\n\r\n\r\nApply.", requirements: ["Five years of Go", "Clear writing"], notes: "Asked Priya" });
  assert.equal(made.status, 200);
  job = made.job;
  assert.deepEqual([job.status, job.text, job.requirements.length, job.hasText], ["saved", "We are hiring.\n\nApply.", 2, true]);
  const list = await call("GET", "/api/jobs");
  assert.deepEqual([list.jobs.length, list.jobs[0].text, list.jobs[0].hasText, list.jobs[0].title], [1, undefined, true, "Senior Engineer"]);
  assert.equal((await call("GET", "/api/job", null, undefined, { id: job.id })).job.text, "We are hiring.\n\nApply.");
  assert.equal((await call("POST", "/api/job", { id: job.id, status: "interview" })).job.status, "interview");
  for (const bad of [{}, { title: "T", status: "won" }, { title: "T", url: "ftp://x" }, { title: "T", url: "not a link" }, { title: "T", text: "x".repeat(LIMITS.pageText + 1) },
    { title: "T", requirements: Array.from({ length: LIMITS.requirements + 1 }, (_, n) => `r${n}`) }, { title: "T", notes: `pw ${AWS_KEY}` }]) {
    assert.equal((await call("POST", "/api/job", bad)).status, 422, JSON.stringify(bad).slice(0, 40));
  }
  assert.equal((await call("GET", "/api/job", null, undefined, { id: "PROFILE" })).status, 400);
  assert.equal((await call("GET", "/api/job")).status, 400);
  assert.equal((await call("POST", "/api/job", { title: "Big", text: "x ".repeat(5500) })).status, 200, "a job may be larger than other requests");
});

test("none of it can be read, changed or removed by another person, even with its id", async () => {
  const before = JSON.stringify([...rows.entries()].filter(([k]) => k.startsWith(`USER#${ADA}`) && !k.includes("COUNT#")));
  for (const route of ["companies", "projects", "skills", "jobs"]) assert.deepEqual((await call("GET", `/api/${route}`, null, bob))[route], [], route);
  assert.equal((await call("GET", "/api/job", null, bob, { id: job.id })).status, 400, "to Bob, Ada's job does not exist");
  assert.equal((await call("POST", "/api/company", { id: acme.id, name: "Bob's now", sub: ADA }, bob)).status, 400);
  assert.equal((await call("POST", "/api/project", { id: hub.id, name: "Bob's now" }, bob)).status, 400);
  assert.equal((await call("POST", "/api/job", { id: job.id, notes: "Bob was here" }, bob)).status, 400);
  assert.equal((await call("POST", "/api/project", { name: "Mine", companyId: acme.id }, bob)).status, 422, "Ada's company is not there for Bob");
  assert.equal((await call("POST", "/api/entry", { text: "Mine", projectId: hub.id }, bob)).status, 422, "nor her project");
  for (const [route, id] of [["company-remove", acme.id], ["project-remove", hub.id], ["job-remove", job.id], ["skill-remove", rowsOf(ADA, "SKILL#")[0].id]]) {
    assert.equal((await call("POST", `/api/${route}`, { id, userId: ADA }, bob)).status, 200, route);
  }
  assert.equal(JSON.stringify([...rows.entries()].filter(([k]) => k.startsWith(`USER#${ADA}`) && !k.includes("COUNT#"))), before, "everything of Ada's is untouched");
  assert.equal(rowsOf(BOB, "").filter((r) => !r.sk.startsWith("COUNT#")).length, 0, "and nothing was made for Bob");
  assert.ok(asked.every((a) => a.pk === `USER#${a.sub}`), "no request ever named a partition that was not its own");
});

test("removing a project or a company deletes no entry", async () => {
  const entries = rowsOf(ADA, "ENTRY#").length;
  await call("POST", "/api/project", { id: side.id, companyId: acme.id });
  const gone = await call("POST", "/api/company-remove", { id: acme.id });
  assert.deepEqual([gone.status, gone.projects], [200, 2]);
  assert.deepEqual((await call("GET", "/api/projects")).projects.map((p) => [p.name, p.companyId]), [["Bird feeder cam", undefined], ["Dashboard Hub", undefined]], "its projects are kept as side projects");
  assert.equal((await call("POST", "/api/project-remove", { id: hub.id })).status, 200);
  assert.equal((await call("POST", "/api/project-remove", { id: hub.id })).status, 200, "removing twice is fine");
  assert.equal(rowsOf(ADA, "ENTRY#").length, entries);
  assert.equal((await call("GET", "/api/entries")).entries.find((e) => e.id === entry.id).projectId, hub.id, "the entry keeps its pointer, which now names nothing");
  assert.equal((await call("POST", "/api/job-remove", { id: job.id })).status, 200);
  for (const route of ["company-remove", "project-remove", "job-remove"]) assert.equal((await call("POST", `/api/${route}`, { id: "PROFILE" })).status, 400);
  assert.ok(rows.has(`USER#${ADA}|ENTRY#${entry.id}`));
});

test("each kind stops at its limit", async () => {
  for (const [route, prefix, max, body] of [["company", "COMPANY#", LIMITS.companies, { name: "One more" }], ["project", "PROJECT#", LIMITS.projects, { name: "One more" }],
    ["job", "JOB#", LIMITS.jobs, { title: "One more" }], ["skill", "SKILL#", LIMITS.skills, { name: "One more" }]]) {
    for (let n = rowsOf(ADA, prefix).length; n < max; n++) rows.set(`USER#${ADA}|${prefix}filler${n}`, { pk: `USER#${ADA}`, sk: `${prefix}filler${n}`, id: `filler${n}`, name: `f${n}`, title: `f${n}` });
    const over = await call("POST", `/api/${route}`, body);
    assert.deepEqual([over.status, /up to \d+/.test(over.error)], [422, true], route);
    assert.equal(rowsOf(ADA, prefix).length, max);
    assert.equal((await call("POST", `/api/${route}`, body, bob)).status, 200, `Bob is not held back (${route})`);
  }
  assert.equal((await call("POST", "/api/skill", { name: "f3", level: "expert" })).status, 422, "still a new name");
});

test("a skill: last used, hands-on, and no level while it is being learned", async () => {
  const save = (b) => call("POST", "/api/skill", { name: "Terraform", ...b });
  for (const k of [...rows.keys()]) if (k.includes("SKILL#")) rows.delete(k);   // an earlier test fills the list
  const one = (await save({ level: "advanced", handsOn: true, lastUsed: "2024-03" })).skill;
  assert.deepEqual([one.level, one.handsOn, one.lastUsed, one.wantToLearn], ["advanced", true, "2024-03", false]);
  const learning = (await save({ wantToLearn: true })).skill;
  assert.deepEqual([learning.level, learning.handsOn, learning.lastUsed], [undefined, true, "2024-03"]);
  assert.equal((await save({ level: "expert" })).status, 422);
  assert.equal((await save({ level: "expert", wantToLearn: true })).status, 422);
  assert.equal((await save({ level: "expert", wantToLearn: false })).skill.level, "expert");
  assert.equal((await save({ lastUsed: "" })).skill.lastUsed, "");
  for (const lastUsed of ["2999", "1200", "2024-13", "yesterday", 2024, "2024-03-01", `${new Date().getFullYear() + 1}-06`]) assert.equal((await save({ lastUsed })).status, 422, String(lastUsed));
  assert.equal((await save({ handsOn: "yes" })).status, 422);
});

test("a project as a case study: kind, problem, features, what was learned and an icon, all optional", async () => {
  for (const k of [...rows.keys()]) if (/PROJECT#|COMPANY#|SKILL#/.test(k)) rows.delete(k);
  const save = (b) => call("POST", "/api/project", b);
  const plain = (await save({ name: "Old one" })).project;
  assert.deepEqual([plain.kind, plain.problem, plain.features, plain.learned, plain.icon, plain.iconImage], ["", "", [], "", "", ""], "one saved before reads the same");
  const one = (await save({ id: plain.id, kind: "open-source", problem: "Nobody knew\n\n\n\nit was down.", features: ["Checks", " checks ", "", "Alerts"], learned: "Start small.", icon: "globe" })).project;
  assert.deepEqual([one.kind, one.problem, one.features, one.learned, one.icon], ["open-source", "Nobody knew\n\nit was down.", ["Checks", "Alerts"], "Start small.", "globe"]);
  for (const bad of [{ kind: "hobby" }, { icon: "<svg>" }, { icon: "data:image/png;base64,AA" }, { features: "x" }, { features: Array.from({ length: LIMITS.projectFeatures + 1 }, (_, n) => `f${n}`) }, { problem: "x".repeat(LIMITS.projectStory + 1) }, { learned: `key ${AWS_KEY}` }, { iconImage: "20200101T000000000Z-000000000000" }, { iconImage: 5 }]) assert.equal((await save({ id: plain.id, ...bad })).status, 422, JSON.stringify(bad).slice(0, 60));
  assert.equal((await save({ id: plain.id, kind: "", icon: "" })).project.kind, "");
});

test("an entry can stand under a company alone, and a project says which company it is", async () => {
  const co = (await call("POST", "/api/company", { name: "Solo Co" })).company, p = (await call("POST", "/api/project", { name: "Thing" })).project;
  const e = (await call("POST", "/api/entry", { text: "Helped the team", companyId: co.id })).entry;
  assert.equal(e.companyId, co.id);
  assert.equal((await call("POST", "/api/entry", { id: e.id, projectId: p.id })).entry.companyId, undefined);
  assert.equal((await call("POST", "/api/entry", { id: e.id, companyId: "20200101T000000000Z-000000000000" })).status, 422);
  assert.equal((await call("POST", "/api/entry", { text: "Mine", companyId: co.id }, bob)).status, 422, "Ada's company is not there for Bob");
});
