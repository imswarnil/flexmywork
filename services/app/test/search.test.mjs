// The log as memory: an embedding made on save (never in the way of the save), search by meaning blended
// with words, a words-only fallback, and what is never sent to the model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { makeEmbed, pack, unpack, cosine, wordScore, DIMENSIONS } from "../src/embed.mjs";
import { rows, fakeTable, jwks, ADA, BOB, bob, AWS_KEY, rowsOf, caller, logged } from "./fake.mjs";

console.log = () => {};
// A toy model: words that mean the same thing share a direction, so "billing" finds "invoices".
const IDEAS = [["invoice", "invoices", "billing", "payments", "paid"], ["mentored", "coached", "teaching", "onboarding"], ["dashboard", "report", "reports", "chart"], ["outage", "incident", "downtime"]];
const sent = [];
let model = "on";
const embed = async (text) => {
  if (model === "off") return null;
  if (model === "broken") throw new Error("the model fell over");
  sent.push(text);
  const v = new Float32Array(DIMENSIONS);
  for (const w of text.toLowerCase().match(/[a-z]+/g) || []) { const idea = IDEAS.findIndex((i) => i.includes(w)); if (idea >= 0) v[idea] += 1; }
  const size = Math.hypot(...v) || 1;
  return v.map((x) => x / size);
};
const handler = makeHandler({ jwks, embed, tableFor: async (sub) => fakeTable(sub) });
const call = caller(handler);
const row = (e) => rows.get(`USER#${ADA}|ENTRY#${e.id}`);
const counter = () => rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`);

test("the call to Bedrock asks for a small normalised vector, and any failure is only a missing vector", async () => {
  const asked = [];
  const good = makeEmbed(async (modelId, body) => { asked.push([modelId, JSON.parse(body)]); return JSON.stringify({ embedding: Array.from({ length: 512 }, (_, n) => (n === 3 ? 1 : 0)) }); });
  const v = await good("x".repeat(LIMITS.embedText + 500));
  assert.deepEqual([asked[0][0], asked[0][1].dimensions, asked[0][1].normalize, asked[0][1].inputText.length], ["amazon.titan-embed-text-v2:0", 512, true, LIMITS.embedText]);
  assert.ok(v instanceof Float32Array && v.length === 512 && v[3] === 1);
  const back = unpack(pack(v));
  assert.deepEqual([pack(v).length, back.length, back[3], cosine(v, back)], [2732, 512, 1, 1], "kept as base64 of a Float32Array");
  assert.deepEqual([unpack("AAAA"), unpack(undefined), unpack(7)], [null, null, null]);
  for (const bad of [async () => { throw Object.assign(new Error("Private words in the message"), { name: "AccessDeniedException" }); }, async () => "not json", async () => JSON.stringify({ embedding: [1, 2] }), async () => JSON.stringify({ embedding: Array(512).fill("x") }), async () => JSON.stringify({})]) {
    let out;
    const lines = await logged(async () => { out = await makeEmbed(bad)("Private words"); });
    assert.equal(out, null);
    assert.ok(lines.every((l) => /^embed error \w+$/.test(l)), "the log has the error's name only");
  }
  assert.ok(wordScore("settlement job", "Rebuilt the settlement job.") > wordScore("settlement job", "Wrote the settlement doc.") && wordScore("kafka", "Nothing alike") === 0);
});

let invoices, mentoring, secretOne, confidential, hub;
test("an entry is embedded when saved, unless it is private or its company is confidential", async () => {
  const acme = (await call("POST", "/api/company", { name: "Acme Freight", confidential: true, alias: "a global freight firm" })).company;
  hub = (await call("POST", "/api/project", { name: "Dashboard Hub", companyId: acme.id })).project;
  invoices = (await call("POST", "/api/entry", { text: "Fixed the rounding bug in invoices, with help from the Acme Freight team.", tags: ["finance"] })).entry;
  mentoring = (await call("POST", "/api/entry", { text: "Mentored two new joiners through their first week.", kind: "helped", date: "2026-11-02" })).entry;
  secretOne = (await call("POST", "/api/entry", { text: "Got paid a bonus, kept quiet about the invoices.", private: true })).entry;
  confidential = (await call("POST", "/api/entry", { text: "Built the outage report for the carrier.", projectId: hub.id })).entry;
  assert.deepEqual([invoices, mentoring].map((e) => [typeof row(e).vec, row(e).embed]), [["string", undefined], ["string", undefined]]);
  assert.deepEqual([secretOne, confidential].map((e) => [row(e).vec, row(e).embed]), [[undefined, undefined], [undefined, undefined]], "no vector, and not waiting for one");
  assert.equal(sent.length, 2, "the private entry and the confidential company's entry were never sent to the model");
  assert.ok(!sent.join("\n").includes("Acme Freight") && sent[0].includes("a global freight firm"), "a confidential name inside another entry is replaced before it leaves");
  assert.ok(sent[0].includes("finance"));
  assert.equal(counter().embeds, 2);
  for (const e of [invoices, secretOne]) assert.ok(!("vec" in e) && !("embed" in e));
  assert.ok(!(await call("GET", "/api/entries")).text.includes(row(invoices).vec.slice(0, 40)), "a vector is never in an answer");
});

test("an edit embeds again only when the words changed, and making an entry private takes its vector away", async () => {
  const before = row(invoices).vec;
  await call("POST", "/api/entry", { id: invoices.id, kind: "learned", gif: "" });
  assert.deepEqual([sent.length, row(invoices).vec], [2, before], "nothing that matters to the meaning changed");
  await call("POST", "/api/entry", { id: mentoring.id, text: "Coached two new joiners through onboarding." });
  assert.deepEqual([sent.length, sent[2], typeof row(mentoring).vec], [3, "Coached two new joiners through onboarding.", "string"]);
  await call("POST", "/api/entry", { id: mentoring.id, private: true });
  assert.deepEqual([sent.length, row(mentoring).vec, row(mentoring).embed], [3, undefined, undefined]);
  await call("POST", "/api/entry", { id: mentoring.id, private: false });
  assert.deepEqual([sent.length, typeof row(mentoring).vec], [4, "string"]);
  await call("POST", "/api/entry", { id: mentoring.id, projectId: hub.id });
  assert.deepEqual([sent.length, row(mentoring).vec], [4, undefined], "moved under a confidential company");
  await call("POST", "/api/entry", { id: mentoring.id, projectId: "" });
  assert.equal(typeof row(mentoring).vec, "string");
});

test("search finds by meaning, blended with words, and never returns a vector", async () => {
  const out = await call("POST", "/api/search", { q: "billing" });
  assert.deepEqual([out.status, out.mode, out.results.map((r) => r.entry.id)], [200, "meaning", [invoices.id]], "no word in common, found by meaning; the private entry about pay is not");
  assert.ok(out.results[0].score > 0.5 && !out.text.includes('"vec"') && !out.text.includes(row(invoices).vec.slice(0, 40)));
  assert.equal(sent.at(-1), "billing");

  const own = await call("POST", "/api/search", { q: "kept quiet invoices" });
  assert.deepEqual(own.results.map((r) => r.entry.id).sort(), [invoices.id, secretOne.id].sort(), "a person's own search finds their private entry, by its words");
  assert.equal((await call("POST", "/api/search", { q: "downtime" })).results.length, 0, "the confidential entry has no vector to match");
  assert.deepEqual((await call("POST", "/api/search", { q: "outage report" })).results.map((r) => r.entry.id), [confidential.id], "but its words still find it, for the person themself");

  assert.deepEqual((await call("POST", "/api/search", { q: "onboarding", kind: "shipped" })).results, []);
  assert.deepEqual((await call("POST", "/api/search", { q: "onboarding", kind: "helped", from: "2026-11-01", to: "2026-11-30" })).results.map((r) => r.entry.id), [mentoring.id]);
  assert.deepEqual((await call("POST", "/api/search", { q: "onboarding", from: "2026-12-01" })).results, []);
  assert.deepEqual((await call("POST", "/api/search", { q: "", tag: "#Finance" })).results.map((r) => r.entry.id), [invoices.id], "no question: a filter, newest first");
  assert.deepEqual((await call("POST", "/api/search", { projectId: hub.id })).results.map((r) => r.entry.id), [confidential.id]);
  assert.equal((await call("POST", "/api/search", { q: "new joiners invoices report", limit: 2 })).results.length, 2);
  for (const bad of [{ q: 5 }, { q: "x".repeat(LIMITS.searchQuery + 1) }, { q: "a", kind: "boasted" }, { q: "a", from: "last week" }, { q: "a", limit: 0 }, { q: "a", limit: 51 }, { q: "a", projectId: "PROFILE" }, { q: `find ${AWS_KEY}` }]) {
    assert.equal((await call("POST", "/api/search", bad)).status, 422, JSON.stringify(bad).slice(0, 40));
  }
  assert.deepEqual((await call("POST", "/api/search", { q: "invoices billing" }, bob)).results, [], "Bob finds nothing of Ada's");
  assert.equal((await call("POST", "/api/search", { q: "invoices" }, null)).status, 401);
});

test("when embeddings do not work, saving still works and search falls back to words", async () => {
  model = "off";
  const n = sent.length;
  const saved = await call("POST", "/api/entry", { text: "Wrote the chart of payments by month." });
  assert.deepEqual([saved.status, row(saved.entry).vec, row(saved.entry).embed], [200, undefined, "todo"], "saved, and marked to be filled in later");
  model = "broken";
  let other;
  const lines = await logged(async () => { other = await call("POST", "/api/entry", { text: "Ran the incident review." }); });
  assert.deepEqual([other.status, row(other.entry).embed, lines], [200, "todo", ["index error Error"]], "even a model that throws cannot fail a save");
  model = "off";
  const out = await call("POST", "/api/search", { q: "billing" });
  assert.deepEqual([out.status, out.mode, out.results], [200, "words", []], "no word in common, and no meaning to go by");
  const words = await call("POST", "/api/search", { q: "payments chart" });
  assert.deepEqual([words.mode, words.results[0].entry.id], ["words", saved.entry.id]);
  assert.equal(sent.length, n);

  // reindex fills what is missing, a little at a time, and clears what should not be there
  assert.deepEqual(await call("POST", "/api/reindex", {}).then((r) => [r.filled, r.left]), [0, 2], "still off: nothing filled, and it stops asking after the first");
  model = "on";
  rows.get(`USER#${ADA}|ENTRY#${confidential.id}`).vec = row(invoices).vec;   // as if the company was made confidential after the entry was embedded
  const fixed = await call("POST", "/api/reindex", {});
  assert.deepEqual([fixed.status, fixed.filled, fixed.cleared, fixed.left], [200, 2, 1, 0]);
  assert.deepEqual([typeof row(saved.entry).vec, row(saved.entry).embed, row(confidential).vec], ["string", undefined, undefined]);
  assert.deepEqual((await call("POST", "/api/search", { q: "billing" })).results.map((r) => r.entry.id).sort(), [invoices.id, saved.entry.id].sort());
  assert.deepEqual(await call("POST", "/api/reindex", {}).then((r) => [r.filled, r.cleared, r.left]), [0, 0, 0]);

  const size = LIMITS.reindex; LIMITS.reindex = 2;
  try {
    for (const r of rowsOf(ADA, "ENTRY#")) { if (r.vec) { delete r.vec; r.embed = "todo"; } }
    const part = await call("POST", "/api/reindex", {});
    assert.deepEqual([part.filled, part.left], [2, 2], "two a call here, the rest next time");
  } finally { LIMITS.reindex = size; }
});

test("embeddings and searches are counted per person per day", async () => {
  const n = sent.length;
  counter().embeds = LIMITS.embedsPerDay;
  const saved = await call("POST", "/api/entry", { text: "Paid the invoices early." });
  assert.deepEqual([saved.status, row(saved.entry).embed, sent.length], [200, "todo", n], "over the allowance: saved without a vector, nothing sent");
  assert.equal((await call("POST", "/api/search", { q: "billing" })).mode, "words");
  assert.deepEqual(await call("POST", "/api/reindex", {}).then((r) => [r.filled, r.left > 0]), [0, true]);
  assert.equal(counter().embeds, LIMITS.embedsPerDay, "a refused one is not counted");
  counter().searches = LIMITS.searchesPerDay;
  const over = await call("POST", "/api/search", { q: "billing" });
  assert.deepEqual([over.status, /200 searches today/.test(over.error)], [429, true]);
  assert.equal((await call("POST", "/api/search", { q: "billing" }, bob)).status, 200, "Bob has his own count");
  assert.equal(rowsOf(BOB, "ENTRY#").length, 0);
});

test("a question finds an entry that says it with another ending, and its asking words do not count", () => {
  const entry = "Cut the slowest report from 40 seconds to 3 by adding one index and dropping a join.";
  for (const q of ["reports", "What did I do about reports?", "How did I speed up reporting?", "joining", "indexes"]) assert.ok(wordScore(q, entry) > 0, q);
  assert.ok(wordScore("report", entry) > wordScore("reports", entry), "the word as it was written comes first");
  assert.equal(wordScore("What did I do about the garden?", entry), 0, "asking words find nothing by themselves");
});
