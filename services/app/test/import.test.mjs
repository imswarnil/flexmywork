// Bringing in a resume: the reader on made-up resumes, the proposal, and read, save, undo through the real handler.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { readResume } from "../src/resume.mjs";
import { propose, kindOf, tagsOf, skillsIn, sameCompany, alreadyIn } from "../src/propose.mjs";
import { anchorOf } from "../src/import.mjs";
import { redactor } from "../src/redact.mjs";
import { sheetOf, weave } from "../src/resume-closer.mjs";
import { rows, asked, fakeTable, jwks, ADA, BOB, bob, AWS_KEY, rowsOf, caller } from "./fake.mjs";
import { SET_A } from "./resumes/set-a.mjs";
import { SET_B } from "./resumes/set-b.mjs";
import { score } from "./resumes/score.mjs";

const log = [];
console.log = (l) => log.push(String(l));
console.error = (...l) => log.push(l.join(" "));
const vectors = [];
const handler = makeHandler({ jwks, embed: async (t) => { vectors.push(t); return Float32Array.from({ length: 512 }, () => 0.1); }, tableFor: async (sub) => fakeTable(sub) });
const call = caller(handler);
const INDIAN = SET_A.find((r) => r.id === "indian-it").text;

/** What the app sends when the person confirms everything that was ticked. */
const confirm = (importId, p, over = {}) => ({
  importId, name: "arvind.pdf", profile: { name: p.profile.name.value, languages: p.languages.map((l) => l.value) },
  jobs: p.jobs.map((j) => (j.savedId ? { key: j.id, savedId: j.savedId } : { key: j.id, name: j.company.value, role: j.title.value, place: j.place.value, start: j.start.value, end: j.end.value })),
  projects: p.projects.map((x) => (x.savedId ? { key: x.id, savedId: x.savedId } : { key: x.id, name: x.name, job: x.job, tech: x.tech })),
  skills: p.skills.filter((s) => s.on).map((s) => ({ name: s.name })),
  entries: p.jobs.flatMap((j) => j.points.filter((x) => x.on).map((x) => ({ text: x.text, kind: x.kind, tags: x.tags, skills: x.skills, job: j.id, project: x.project, from: j.start.value, to: j.end.value }))), ...over,
});

test("the reader gets made-up resumes of many layouts right, field by field", () => {
  assert.ok(SET_A.length + SET_B.length >= 25);
  const a = score(SET_A), b = score(SET_B);
  assert.equal(a.total.right, a.total.of, JSON.stringify(a.misses.slice(0, 3)));
  assert.ok(b.total.right / b.total.of >= 0.96, `kept aside: ${b.total.right} of ${b.total.of}`);
});

test("every part says how sure we are and where it was read", () => {
  const r = readResume("Asha Rao\nPune, India\n\nExperience\nEngineer, Northwind Labs, Pune\nJan 2022 - Present\n• Built the tracker\n\nLake & Co\nBrightwater\n2019 - 2021\n• Kept it going");
  const [a, b] = r.jobs;
  assert.deepEqual([a.title, a.company, a.start], [{ value: "Engineer", sure: "sure", line: 4 }, { value: "Northwind Labs", sure: "sure", line: 4 }, { value: "2022-01", sure: "sure", line: 5 }]);
  assert.deepEqual([b.title.sure, b.start.sure, b.place.sure], ["check", "check", "none"], "two names and only years: to be looked at");
  assert.deepEqual([a.points[0].text, a.points[0].line, r.lines[6]], ["Built the tracker", 6, "• Built the tracker"]);
});

test("odd and hostile text is read quickly and never throws", () => {
  const at = performance.now();
  for (const t of ["", "\n\n", "x".repeat(60000), `a${" ".repeat(59000)}b`, "(".repeat(60000), `Experience\n${"2020 - 2021 ".repeat(5000)}`, `Experience\n${"Engineer, Acme 2020 - 2021\n".repeat(2200)}`, `Skills\n${"a,".repeat(30000)}`, "• ".repeat(30000), "\u0000\ufffd".repeat(1000)]) propose(readResume(t));
  assert.ok(performance.now() - at < 4000, `${Math.round(performance.now() - at)} ms`);
});

test("guesses: kind, tags, skills and the company it could be", () => {
  assert.deepEqual(["Built the tracker", "Mentored three engineers", "Learned Rust on the job", "Completed a course in statistics", "Trained the fraud models", "Trained two graduates"].map((t) => kindOf(t).kind), ["worked", "worked", "learned", "learned", "worked", "worked"]);
  assert.deepEqual(tagsOf("Moved 80 services to Kubernetes and cut the hosting bill"), ["migration", "cost"]);
  const find = skillsIn(["Postgres", "Route planning"]);
  assert.deepEqual(find("Route planning on PostgreSQL with React Native and Go; the rest of the team excel at it"), ["Route planning", "Postgres", "React Native", "Go"]);
  assert.ok(sameCompany("Lumen Freight Pvt. Ltd.", "lumen freight") && !sameCompany("Lumen Freight", "Lumen Foods") && !sameCompany("Ltd", "Inc"));
  const has = alreadyIn([{ id: "1", text: "Cut the nightly report from four hours to twenty minutes by batching." }]);
  assert.deepEqual([has("Cut the nightly report from four hours to twenty minutes, by batching"), has("Cut the weekly report by an hour")], ["1", ""]);
  assert.deepEqual([anchorOf({ dateFrom: "2019-01", dateTo: "2021-02" }), anchorOf({ dateFrom: "2019", dateTo: "2021" }), anchorOf({ dateFrom: "2019-04", dateTo: "" })], ["2021-02-28", "2021-12-31", "2019-04-01"]);
});

test("projects are guessed from headings, from saved ones and from names used twice", () => {
  const p = propose(readResume(`Lee Wong

Experience
Engineer, Acme Labs, Pune
Jan 2020 - Present
• Wrote the first version of Kingfisher in Go
• Moved Kingfisher to two regions
• Built search for the Pelican portal
• Fixed the tracking api at night`), { projects: [{ id: "20260101T000000000Z-aaaaaaaaaaaa", name: "Tracking API", tech: [] }] });
  const name = (x) => p.projects.find((r) => r.id === x.project)?.name;
  assert.deepEqual(p.jobs[0].points.map((x) => [name(x), x.projectSure, x.projectWhy]), [["Kingfisher", "check", "repeated"], ["Kingfisher", "check", "repeated"], ["Pelican", "check", "named"], ["Tracking API", "sure", "saved"]]);
});

let first, importId;
test("import-read proposes and saves nothing", async () => {
  const before = rows.size;
  first = await call("POST", "/api/import-read", { name: "arvind.pdf", text: INDIAN });
  assert.equal(first.status, 200);
  assert.equal(rowsOf(ADA, "IMPORT#").length + rowsOf(ADA, "ENTRY#").length + rowsOf(ADA, "COMPANY#").length + rowsOf(ADA, "RESUME").length, 0, "no row but the day's counts");
  assert.ok(rows.size - before <= 1);
  const { proposal: p } = first;
  assert.deepEqual(p.jobs.map((j) => [j.company.value, j.points.length]), [["Meridian Infotech Pvt. Ltd.", 3], ["Tarang Softworks", 2]]);
  assert.deepEqual(p.projects.map((x) => [x.name, x.tech.slice(0, 2)]), [["Claims Portal", ["Java", "Spring Boot"]], ["Policy Migration", ["Python", "PostgreSQL"]]]);
  importId = first.importId;
  for (const bad of [{}, { text: "  " }, { text: "x".repeat(LIMITS.resumeText + 1) }, { text: `Skills\n${AWS_KEY}` }]) assert.equal((await call("POST", "/api/import-read", bad)).status, 422);
});

test("import-save makes what was confirmed, once, however often it is sent", async () => {
  const body = confirm(importId, first.proposal), out = await call("POST", "/api/import-save", body);
  assert.deepEqual([out.status, out.import.status, out.import.counts], [200, "saved", { companies: 2, projects: 2, skills: 7, entries: 5, profile: 2 }]);
  assert.deepEqual([out.profile.name, out.profile.languages], ["Arvind Kulkarni", ["English", "Hindi", "Marathi"]]);
  const { entries } = await call("GET", "/api/entries"), { companies } = await call("GET", "/api/companies"), { projects } = await call("GET", "/api/projects");
  assert.deepEqual(entries.map((e) => e.text), ["Maintained the billing module", "Handled month end support", "Designed the claims intake service", "Reviewed code for a team of five", "Wrote the scripts that moved 2 million policies"].sort((a, b) => entries.findIndex((e) => e.text === a) - entries.findIndex((e) => e.text === b)));
  const e = entries.find((x) => x.text.startsWith("Designed")), company = companies.find((c) => c.name.startsWith("Meridian")), project = projects.find((x) => x.name === "Claims Portal");
  assert.deepEqual([e.source, e.dateFrom, e.dateTo, e.companyId, e.projectId, project.companyId], ["resume", "2019-08", "", company.id, project.id, company.id]);
  assert.ok([...rowsOf(ADA, "ENTRY#"), ...rowsOf(ADA, "COMPANY#"), ...rowsOf(ADA, "PROJECT#"), ...rowsOf(ADA, "SKILL#")].every((r) => r.importId === importId), "every row says which import made it");
  const size = rows.size, again = await call("POST", "/api/import-save", body);
  assert.deepEqual([again.status, again.again, rows.size], [200, true, size], "sent twice, made once");
  // a save that broke off half way: some rows are missing and the import still says "saving"
  rows.get(`USER#${ADA}|IMPORT#${importId}`).status = "saving";
  const lost = rowsOf(ADA, "ENTRY#").slice(0, 2);
  lost.forEach((r) => rows.delete(`USER#${ADA}|${r.sk}`));
  assert.equal((await call("POST", "/api/import-save", body)).import.status, "saved");
  assert.deepEqual([rowsOf(ADA, "ENTRY#").length, rowsOf(ADA, "COMPANY#").length, rows.size], [5, 2, size]);
});

test("reading it again finds what is already there and leaves it unticked", async () => {
  const { proposal: p } = await call("POST", "/api/import-read", { name: "again.pdf", text: INDIAN });
  assert.ok(p.jobs.every((j) => j.savedId) && p.jobs.flatMap((j) => j.points).every((x) => x.twin && !x.on) && p.projects.every((x) => x.savedId) && p.skills.every((s) => s.have && !s.on));
  assert.deepEqual([p.profile.name.on, p.profile.name.was, p.languages.every((l) => l.have)], [false, "Arvind Kulkarni", true]);
});

test("the days of the log are not touched by an import", async () => {
  const project = (await call("GET", "/api/projects")).projects.find((x) => x.name === "Claims Portal");
  const one = await call("GET", "/api/project", null, undefined, { id: project.id });
  if (one.status === 200) assert.deepEqual([one.entries.count, one.entries.firstDate, one.entries.lastDate], [2, "", ""]);
  const real = await call("POST", "/api/entry", { text: "Wrote this by hand", date: new Date().toISOString().slice(0, 10) });
  assert.equal((await call("GET", "/api/entries")).entries[0].id, real.entry.id, "a real entry stays first");
  const old = (await call("GET", "/api/entries")).entries.find((e) => e.source === "resume");
  const dated = await call("POST", "/api/entry", { id: old.id, date: "2020-02-03" });
  assert.deepEqual([dated.entry.date, dated.entry.dateFrom, dated.entry.dateTo], ["2020-02-03", undefined, undefined], "a real day given by the person replaces the rough time");
});

test("import-undo takes away that import and nothing else", async () => {
  const mine = rowsOf(ADA, "COMPANY#")[0];
  const side = await call("POST", "/api/project", { name: "Made since", companyId: mine.id });
  await call("POST", "/api/me", { headline: "Set by hand" });
  assert.equal((await call("POST", "/api/import-undo", { importId }, bob)).status, 400, "not another person's");
  const out = await call("POST", "/api/import-undo", { importId });
  assert.deepEqual([out.status, out.removed, out.import.status], [200, { entries: 5, projects: 2, companies: 2, skills: 7 }, "undone"]);
  assert.deepEqual(rowsOf(ADA, "ENTRY#").map((e) => e.text), ["Wrote this by hand"]);
  const me = await call("GET", "/api/me");
  assert.deepEqual([me.name, me.languages, me.headline], ["", [], "Set by hand"], "the profile is as it was, and what was changed since stays");
  assert.equal((await call("GET", "/api/projects")).projects.find((x) => x.id === side.project.id).side, true);
  assert.deepEqual((await call("POST", "/api/import-undo", { importId })).removed, { companies: 0, projects: 0, skills: 0, entries: 0 }, "twice is fine");
  assert.equal((await call("POST", "/api/import-save", confirm(importId, first.proposal))).status, 422, "an undone import is not made again by a late repeat");
  assert.deepEqual((await call("GET", "/api/imports")).imports.map((i) => [i.name, i.status]), [["arvind.pdf", "undone"]]);
});

test("a confirmed import can add to a saved company, and hides work at a confidential one", async () => {
  const { company } = await call("POST", "/api/company", { name: "Tarang Softworks", role: "Software Engineer", confidential: true, alias: "a software firm" });
  const { importId: id, proposal: p } = await call("POST", "/api/import-read", { name: "a.pdf", text: INDIAN });
  assert.equal(p.jobs[1].savedId, company.id);
  const out = await call("POST", "/api/import-save", confirm(id, p));
  assert.deepEqual([out.status, out.import.counts.companies], [200, 1]);
  const theirs = rowsOf(ADA, "ENTRY#").filter((r) => r.companyId === company.id);
  assert.ok(theirs.length === 2 && theirs.every((r) => r.embed === undefined), "never sent to the model");
  vectors.length = 0;
  await call("POST", "/api/reindex", {});
  assert.ok(vectors.length > 0 && !vectors.some((t) => /billing module|month end/.test(t)));
  assert.equal(rows.get(`USER#${ADA}|COMPANY#${company.id}`).importId, undefined);
  await call("POST", "/api/import-undo", { importId: id });
  assert.ok(rows.get(`USER#${ADA}|COMPANY#${company.id}`), "a company that was there before stays");
});

test("what an import may hold", async () => {
  const id = (await call("POST", "/api/import-read", { text: INDIAN })).importId, entry = { text: "Did a thing", kind: "shipped", from: "2020" };
  const refused = async (body, status = 422) => { const n = rowsOf(ADA, "ENTRY#").length; const out = await call("POST", "/api/import-save", body); assert.equal(out.status, status, JSON.stringify(body).slice(0, 80)); assert.equal(rowsOf(ADA, "ENTRY#").length, n); return out.error; };
  await refused({ importId: "x", entries: [entry] }, 400);
  await refused({ importId: id }, 400);
  await refused({ importId: id, entries: [{ ...entry, from: "" }] });
  await refused({ importId: id, entries: [{ ...entry, from: "2021", to: "2019" }] });
  await refused({ importId: id, entries: [{ ...entry, kind: "paid" }] });
  await refused({ importId: id, entries: [entry, { ...entry, text: `key ${AWS_KEY}` }] });
  await refused({ importId: id, jobs: [{ key: "j0", role: "No company" }] });
  await refused({ importId: id, jobs: [{ key: "j0", savedId: "20260101T000000000Z-aaaaaaaaaaaa" }] });
  await refused({ importId: id, entries: Array.from({ length: LIMITS.importEntries + 1 }, () => entry) });
  const many = Array.from({ length: 300 }, (_, i) => ({ ...entry, text: `Point number ${i}` }));
  const big = await call("POST", "/api/import-save", { importId: id, entries: many });
  assert.deepEqual([big.status, big.import.counts.entries], [200, 300], "more than a day's hundred, in one call");
  assert.equal((await call("POST", "/api/entry", { text: "And one by hand" })).status, 200, "the day's own allowance is untouched");
  assert.equal((await call("POST", "/api/import-undo", { importId: id })).removed.entries, 300);
});

test("one person's import touches only their rows, and nothing of it is logged", () => {
  assert.equal(rowsOf(BOB, "ENTRY#").length + rowsOf(BOB, "IMPORT#").length, 0);
  assert.ok(asked.every((a) => !a.sub || a.pk === undefined || String(a.pk).includes(a.sub) || String(a.pk).startsWith("HANDLE#")));
  assert.ok(!/Meridian|Kulkarni|claims|arvind/i.test(log.join("\n")));
});

test("lines of work without bullet marks stay lines of work", () => {
  const { jobs } = readResume("Asha Rao\n\nExperience\n\nSenior Software Engineer   May 2026 – Present\nQuillmate Logistics   Lisbon\nFixed an N+1 query behind the shipment list, taking the p95 from\n1.8 s to 240 ms.\nRebuilt the dispatch console map in React to draw 2,000 vehicles\nsmoothly.\nSoftware Engineer   Jul 2022 – Apr 2026\nFernhollow Health   Pune\nOwned the booking service used by the web and phone apps.");
  assert.deepEqual(jobs.map((j) => [j.company.value, j.points.map((p) => p.text)]), [["Quillmate Logistics", ["Fixed an N+1 query behind the shipment list, taking the p95 from 1.8 s to 240 ms.", "Rebuilt the dispatch console map in React to draw 2,000 vehicles smoothly."]], ["Fernhollow Health", ["Owned the booking service used by the web and phone apps."]]]);
});

test("a wide gap in a line reaches the reader, so a town at the right edge is not part of the company", async () => {
  const r = await call("POST", "/api/import-read", { text: "Asha Rao\n\nExperience\nSenior Software Engineer   May 2026 - Present\nQuillmate Logistics        Lisbon\n• Built the tracker" });
  const { jobs } = r.proposal;
  assert.deepEqual([jobs[0].company.value, jobs[0].place.value], ["Quillmate Logistics", "Lisbon"]);
});

const MIXED = "Asha Rao\nasha@example.com | +91 98765 43210\n\nExperience\nEngineer, Northwind Labs, Pune\nJan 2022 - Present\nTracker\n• Built the tracker\n  for three teams\n• Learned Kafka on a course\n\nLead, Lake & Co, Brightwater\n2019 - 2021\n• Kept it going through a hard year";
const ROWS = (r) => r.lines.map((l, n) => [l.trim(), n]), at = (r, words) => ROWS(r).find(([l]) => l.includes(words))[1];
test("a closer reading points at lines: every word still comes from the resume, and what is not on it is dropped", () => {
  const r = readResume(MIXED), n = (w) => at(r, w), sheet = sheetOf(r, { hide: redactor({ companies: [], projects: [], hide: [], given: {} }).mask });
  assert.ok(!/Asha Rao|asha@|98765/.test(sheet.text), "no name and no contact details are sent");
  const said = { jobs: [
    { company: "Northwind Labs", title: "Engineer", place: "Pune", from: "2022-01", to: "now", line: n("Northwind"), projects: [{ name: "Tracker", line: n("Tracker") }, { name: "Invented thing", line: 3 }],
      points: [[n("Built the tracker"), n("for three teams"), "w", 0], [n("Learned"), n("Learned"), "l", -1], [999, 999, "w", 0], [n("Built the tracker"), n("Built the tracker"), "w", 0]] },
    { company: "Lake & Co", title: "Chief of everything", from: "1987", to: "2021", line: n("Lake & Co"), projects: [], points: [[n("Kept it"), n("Kept it"), "c", -1]] } ], projects: [{ name: "Moon base", line: 2, points: [] }] };
  const out = weave(r, said, { sent: sheet.sent }), [a, b] = out.jobs;
  assert.deepEqual(a.points.map((p) => [p.text, p.kind, p.group]), [["Built the tracker for three teams", "worked", 0], ["Learned Kafka on a course", "learned", -1]]);
  assert.deepEqual([a.groups.map((g) => g.name), a.current, a.start], [["Tracker"], true, { value: "2022-01", sure: "sure", line: n("Jan 2022") }]);
  assert.ok(b.title.value !== "Chief of everything" && b.start.value !== "1987", "a title and a year that are not on the page");
  assert.ok(!out.projects.some((p) => p.name.value === "Moon base"));
  const p = propose(out); assert.deepEqual([p.jobs[0].points[1].kind, p.projects[0].name, p.jobs[0].points[0].project], ["learned", "Tracker", p.projects[0].id]);
  assert.equal(weave(r, { jobs: [said.jobs[0]] }, { sent: sheet.sent }), null, "fewer jobs than the rules found: theirs stands");
  for (const bad of [null, {}, { jobs: "x" }, { jobs: [null, 4, { company: {} }] }]) assert.equal(weave(r, bad, {}), null);
});
test("work at a confidential company is never sent for a closer reading, and is still read", () => {
  const r = readResume(MIXED), sheet = sheetOf(r, { secret: ["Lake and Co", "Lake & Co"] });
  assert.ok(!/Lake|Kept it|Brightwater/.test(sheet.text) && /Built the tracker/.test(sheet.text));
  const n = (w) => at(r, w), out = weave(r, { jobs: [{ company: "Northwind Labs", title: "Engineer", from: "2022-01", to: "now", line: n("Northwind"), projects: [], points: [[n("Built the tracker"), n("for three teams"), "w", -1], [n("Learned"), n("Learned"), "l", -1], [n("Kept it"), n("Kept it"), "w", -1]] }] }, { sent: sheet.sent });
  assert.deepEqual(out.jobs.map((j) => [j.company.value, j.points.length]), [["Northwind Labs", 2], ["Lake & Co", 1]]);
});
