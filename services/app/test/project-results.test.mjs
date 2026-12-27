// The problem a project solved and what it changed in figures: written by its person, shown where they choose, cleaned like the rest.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { holdsFigure, resultLine } from "../src/results.mjs";
import { rows, fakeTable, fakePublic, jwks, caller } from "./fake.mjs";

console.log = () => {};
const call = caller(makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic }));
const post = (route, body) => call("POST", `/api/${route}`, body);
beforeEach(() => rows.clear());

test("which entries hold a figure, and a result in one line", () => {
  for (const yes of ["Cut load time by 38%", "Moved 40 million rows", "From 4.1 s to 1.2 s", "Trained 12 people", "Saved ₹2 lakh", "Now under 250 ms", "2x faster"]) assert.ok(holdsFigure(yes), yes);
  for (const no of ["Upgraded to Postgres 16", "Started in 2024", "Wrote the runbook", "", undefined]) assert.ok(!holdsFigure(no), no);
  assert.equal(resultLine({ label: "Page load", before: "4.1 s", after: "1.2 s" }), "Page load: 4.1 s to 1.2 s");
  assert.equal(resultLine({ label: "Tables moved", value: "212" }), "Tables moved: 212");
});

test("results are kept as written, checked, and point only at the person's own entries", async () => {
  const p = (await post("project", { name: "Cam" })).project;
  assert.deepEqual([p.problem, p.outcome, p.results], ["", "", []], "one saved before reads the same");
  const e = (await post("entry", { text: "Made the page 38% faster", kind: "shipped", projectId: p.id })).entry, save = (results) => post("project", { id: p.id, results });
  await post("entry", { text: "Wrote the notes", kind: "shipped", projectId: p.id });
  const one = (await save([{ label: "Page load", before: "4.1 s", after: "1.2 s", how: "Median of a week", entryId: e.id }, { label: "Shops using it", value: "14" }])).project;
  assert.deepEqual(one.results[0], { label: "Page load", value: "", before: "4.1 s", after: "1.2 s", how: "Median of a week", entryId: e.id });
  const full = await call("GET", "/api/project", null, undefined, { id: p.id });
  assert.deepEqual(full.entries.figures.map((x) => x.id), [e.id], "only the entry with a figure is suggested, and nothing is filled in");
  for (const bad of ["x", [{}], [{ label: "Load" }], [{ label: "Load", before: "4 s" }], [{ value: "3" }], [{ label: "Load", value: "1", after: "2" }], [{ label: "Load", value: "1", entryId: "20260101T000000000Z-000000000000" }], Array.from({ length: 7 }, (_, i) => ({ label: `r${i}`, value: "1" }))])
    assert.equal((await save(bad)).status, 422, JSON.stringify(bad));
  await post("entry-remove", { id: e.id });
  assert.equal((await save(one.results)).project.results[0].entryId, "", "the figure stays when its entry is gone");
});

test("on a public page only with the story, with confidential names replaced and nothing of the entry behind it", async () => {
  await post("company", { name: "Acme Freight", confidential: true, alias: "a freight firm" });
  const e = (await post("entry", { text: "Secret notes, 10% better", kind: "shipped" })).entry;
  await post("project", { name: "Cam", problem: "Acme Freight lost parcels.", outcome: "Fewer lost.", results: [{ label: "Lost at Acme Freight", before: "9%", after: "2%", entryId: e.id }] });
  const read = async () => (await call("GET", "/api/public", null, null, { handle: "ada-results" }));
  await post("site", { handle: "ada-results", sections: { cases: { show: true } } }); await post("site-publish", { published: true });
  assert.equal((await read()).page.projects[0].results, undefined);
  await post("site", { sections: { cases: { show: true, story: true } } });
  const out = await read();
  assert.deepEqual(out.page.projects[0].results, [{ label: "Lost at a freight firm", before: "9%", after: "2%" }]);
  assert.ok(!out.text.includes(e.id) && !/Acme|Secret/.test(out.text));
});

test("in Prepare a project that says problem and change is a story, when the job names what it was built with", async () => {
  await post("project", { name: "Cam", tech: ["Docker"], problem: "Slow.", results: [{ label: "Load", value: "1 s" }] });
  await post("project", { name: "Other", tech: ["Docker"] });
  await post("project", { name: "Far", tech: ["Excel"], problem: "Slow.", outcome: "Fast." });
  const job = (await post("job", { title: "Engineer", company: "Acme", requirements: ["Docker"] })).job;
  const { prepare } = await call("GET", "/api/prepare", null, undefined, { jobId: job.id });
  assert.deepEqual(prepare.stories.map((s) => [s.name, s.skills, s.results[0].label]), [["Cam", ["Docker"], "Load"]]);
});
