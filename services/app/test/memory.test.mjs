// One search over everything, as a connected assistant asks it: what is found, what it costs, and what never leaves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { DIMENSIONS } from "../src/embed.mjs";
import { packSmall, unpackSmall, projectPieces } from "../src/memory.mjs";
import { rows, fakeTable, jwks, ADA, BOB, ada, bob, rowsOf, caller, connected } from "./fake.mjs";

console.log = () => {};
// A small stand-in for the model: words that mean the same share a direction. It notes every text it was given.
const ALIKE = [["faster", "slow", "speed", "latency", "performance", "quick"], ["mentored", "coached", "juniors", "teaching", "guide"], ["payments", "checkout", "invoices", "billing"], ["garden", "birds", "camera"]];
let sent = [], up = true;
const embed = async (text) => {
  sent.push(text);
  if (!up) return null;
  const v = new Float32Array(DIMENSIONS), low = text.toLowerCase();
  ALIKE.forEach((set, i) => { for (const w of set) if (low.includes(w)) v[i] += 1; });
  for (const w of low.match(/[a-z]{5,}/g) || []) v[20 + ([...w].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % (DIMENSIONS - 20))] += 0.12;
  const long = Math.hypot(...v) || 1;
  return v.map((x) => x / long);
};
const handler = makeHandler({ jwks, embed, tableFor: async (sub) => fakeTable(sub) }), app = caller(handler), key = connected(), today = new Date().toISOString().slice(0, 10);
const call = async (name, args = {}, k = key) => {
  const res = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/mcp", headers: { authorization: `Bearer ${k}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) });
  const { result } = JSON.parse(res.body), said = result.content[0].text;
  return { isError: result.isError, said, shaped: result.structuredContent, data: (() => { try { return JSON.parse(said); } catch { return said; } })() };
};
const ok = async (...a) => { const out = await call(...a); assert.equal(out.isError, false, out.said); return out.data; };
const put = async (path, body, k = ada) => { const out = await app("POST", `/api/${path}`, body, k); assert.equal(out.status, 200, `${path}: ${out.error}`); return out; };
const at = {}, memo = () => Object.keys(rows.get(`USER#${ADA}|MEMO`)?.v || {});
const resume = (doc, more) => ({ id: "r", name: "Main resume", header: { name: "Ada Lovelace", title: "", contact: [{ id: "c", text: "+44 20 7946 0958" }] }, design: {}, sections: [], ...doc, ...more });

test("numbers kept small say the same", () => {
  const v = Float32Array.from({ length: DIMENSIONS }, (_, i) => Math.sin(i * 7.3)), long = Math.hypot(...v), w = v.map((x) => x / long), back = unpackSmall(packSmall(w), DIMENSIONS);
  let dot = 0;
  for (let i = 0; i < DIMENSIONS; i++) dot += w[i] * back[i];
  assert.ok(dot > 0.999 && packSmall(w).length < 700, `${dot}`);
  assert.equal(unpackSmall("AAAA", DIMENSIONS), null);
  assert.equal(unpackSmall(undefined, DIMENSIONS), null);
  assert.deepEqual(projectPieces({ id: "p", name: "Empty" }), []);
});

test("a job is held against the log, the projects and the resume in one call", async () => {
  at.secret = (await put("company", { name: "Hushco", role: "Engineer", start: "2021-01", confidential: true })).company;
  at.shop = (await put("project", { name: "Shop", about: "The checkout for small stores.", outcome: "Orders went through without help.", results: [{ label: "Page load", before: "4.1 s", after: "1.2 s" }] })).project;
  at.hidden = (await put("project", { name: "Nightjar", companyId: at.secret.id, about: "Invoices for a bank." })).project;
  at.slow = (await put("entry", { text: "The report page was slow. Brought the latency down.", skills: ["SQL"] })).entry;
  at.taught = (await put("entry", { text: "Coached two new people through their first release." })).entry;
  at.mine = (await put("entry", { text: "Personal: the speed of my manager's answers is a problem.", private: true })).entry;
  at.resume = (await put("resume-doc", { name: "Main resume", doc: resume({ sections: [
    { id: "s", kind: "experience", title: "Experience", text: "", bullets: [], items: [
      { id: "i", title: "Engineer", org: "Shopmakers", start: "2022", end: "", bullets: [{ id: "b1", text: "Ran billing for three stores" }, { id: "b2", text: "From a note kept for myself", from: { id: at.mine.id, date: today } }] },
      { id: "j", title: "Engineer", org: "hushco", start: "2021", end: "2022", bullets: [{ id: "b3", text: "Rebuilt the vault for cash" }] }] },
    { id: "l", kind: "links", title: "Links", text: "ada.example", items: [], bullets: [] }] }) })).resume;
  at.job = (await put("job", { title: "Engineer", company: "Nextco", requirements: ["Make slow pages faster", "Mentored juniors", "Payments and checkout", "Flying aeroplanes"] })).job;
  sent = [];
  const out = await ok("get_evidence", { jobId: at.job.id }), of = (n) => (out.points[n].proof || []).map((p) => p.id);
  assert.equal(out.matchedBy, "meaning");
  assert.deepEqual(out.points.map((p) => p.asked), at.job.requirements);
  assert.equal(of(0)[0], `entry:${at.slow.id}`, "found by what it means: no word is shared with the point");
  assert.equal(of(1)[0], `entry:${at.taught.id}`);
  assert.ok(of(2).includes(`project:${at.shop.id}`) && of(2).includes(`resume:${at.resume.id}`), JSON.stringify(out.points[2]));
  assert.ok(out.points[3].gap && !out.points[3].proof, "nothing is offered where there is nothing");
  assert.equal(new Set(out.things.map((t) => t.id)).size, out.things.length, "each thing once, however many points it answers");
  assert.ok(!out.things.some((t) => t.id.startsWith("job:")), "the job is no proof of itself");
  assert.ok(!/Personal|kept for myself|7946|Lovelace|Hushco/i.test(JSON.stringify(out)));
});

test("what a model was given: nothing Personal, nothing confidential, no phone number, and each text once", async () => {
  const all = sent.join("\n");
  assert.ok(/checkout for small stores/.test(all) && /Ran billing/.test(all) && /4\.1 s to 1\.2 s/.test(all));
  for (const no of ["Hushco", "hushco", "vault", "Nightjar", "Invoices for a bank", "my manager", "kept for myself", "7946", "Lovelace", "ada.example"]) assert.ok(!all.includes(no), no);
  const kept = memo();
  assert.equal(kept.length, 4, "two pieces of the project, one of the resume and the job");
  assert.ok(!JSON.stringify(rows.get(`USER#${ADA}|MEMO`)).match(/checkout|billing|Shop/), "the row holds numbers, no words");
  sent = [];
  await ok("search", { query: "checkout" });
  assert.deepEqual(sent, ["checkout"], "a second search makes one embedding: its own");
});

test("a changed resume is found as it is now, with nothing to press and nothing left of the old line", async () => {
  const before = memo(), { resume: now } = await app("GET", "/api/resume-doc", null, ada, { id: at.resume.id });
  now.doc.sections[0].items[0].bullets[0].text = "Filmed birds with a camera";
  await put("resume-doc", { id: at.resume.id, rev: now.rev, doc: now.doc });
  const { results } = await ok("search", { query: "garden" });
  assert.equal(results[0].id, `resume:${at.resume.id}`);
  assert.equal(memo().length, before.length, "the old line's numbers are gone");
  assert.notDeepEqual(memo(), before);
});

test("search and fetch answer in the shape ChatGPT reads, and every link opens something", async () => {
  const out = await call("search", { query: "slow report page" }), hit = out.shaped.results[0];
  assert.deepEqual(JSON.parse(out.said), out.shaped);
  assert.deepEqual([Object.keys(hit), hit.id, hit.url], [["id", "title", "url"], `entry:${at.slow.id}`, `https://app.flexmywork.com/log?entry=${at.slow.id}`]);
  for (const [id, url, text] of [[`entry:${at.slow.id}`, `log?entry=${at.slow.id}`, /latency/], [`project:${at.shop.id}`, `projects?project=${at.shop.id}`, /checkout/], [`resume:${at.resume.id}`, `resume?open=${at.resume.id}`, /Filmed birds/], [`job:${at.job.id}`, `jobs?job=${at.job.id}`, /Mentored/]]) {
    const one = (await call("fetch", { id })).shaped;
    assert.deepEqual([one.id, one.url], [id, `https://app.flexmywork.com/${url}`]);
    assert.match(one.text, text);
    assert.ok(one.title);
  }
  for (const id of ["", "entry:", "entry:../SITE", `entry:${at.mine.id}`, "MEMO", `file:${at.slow.id}`, 7]) assert.equal((await call("fetch", { id })).isError, true, String(id));
  assert.equal((await call("fetch", { id: `entry:${at.slow.id}` }, connected(BOB))).isError, true, "nobody else's");
});

test("with a part switched off it is not searched, and without the model words decide", async () => {
  await put("claude-settings", { areas: { resumes: false, jobs: false } });
  const seen = (await ok("search", { query: "birds checkout engineer" })).results.map((r) => r.id.split(":")[0]);
  assert.ok(seen.includes("project") && !seen.includes("resume") && !seen.includes("job"));
  assert.ok(memo().length >= 3, "what is switched off for a moment is not forgotten");
  await put("claude-settings", { areas: { resumes: true, jobs: true } });
  up = false;
  const out = await ok("get_evidence", { points: ["checkout", "nothing like it zzz"] });
  up = true;
  assert.deepEqual([out.matchedBy, out.points[0].proof[0].id, out.points[1].gap], ["words", `project:${at.shop.id}`, true]);
  for (const args of [{}, { jobId: at.job.id, points: ["x"] }, { points: [] }, { points: "x" }, { points: ["checkout"], perPoint: 99 }]) assert.equal((await call("get_evidence", args)).isError, true, JSON.stringify(args));
});

test("a copy of a resume for one job: backed line by line, and the first one stays as it is", async () => {
  const before = rows.get(`USER#${ADA}|RBODY#${at.resume.id}`).body, count = () => rowsOf(ADA, "RDOC#").length, had = count(), id = at.resume.id;
  const wrong = [
    [{}, /what should be different/], [{ change: [{ was: "Not there", text: "x" }] }, /Not on this resume/], [{ change: [{ was: "Filmed birds with a camera", text: "Filmed 40 birds with a camera" }] }, /"40" is not in the line/],
    [{ add: [{ under: "Shopmakers", text: "Brought latency down by half", entryId: at.slow.id }] }, /"half"/], [{ add: [{ under: "Shopmakers", text: "Led Kubernetes", entryId: at.slow.id }] }, /kubernetes/i],
    [{ add: [{ under: "Elsewhere", text: "Brought the latency down", entryId: at.slow.id }] }, /no job or project called/], [{ add: [{ under: "Shopmakers", text: "Speed", entryId: at.mine.id }] }, /needs the entry/],
    [{ summary: "Engineer with 12 years of work" }, /"12"/], [{ leaveOut: ["From a note kept for myself"] }, /Not on this resume/], [{ change: "x" }, /is a list/], [{ change: Array(LIMITS.resumeChanges + 1).fill({ was: "a", text: "b" }) }, /up to 30/],
    [{ leaveOut: ["Ran billing"], jobId: "nope" }, /./], [{ summary: "Engineer.", jobId: "0".repeat(24) }, /./],
  ];
  for (const [args, re] of wrong) { const out = await call("save_tailored_resume", { id, ...args }); assert.equal(out.isError, true, JSON.stringify(args)); assert.match(out.said, re); }
  assert.equal(count(), had, "nothing is saved when one line is wrong");
  const made = await ok("save_tailored_resume", { id, jobId: at.job.id, summary: "Engineer who ran work for Shopmakers.", change: [{ was: "filmed birds  with a camera", text: "Filmed birds" }],
    add: [{ under: "Engineer, Shopmakers", text: "Brought the latency of the report page down", entryId: `entry:${at.slow.id}` }], leaveOut: ["Rebuilt the vault for cash"] });
  assert.deepEqual([count(), made.changed, made.added, made.leftOut, made.saved.name], [had + 1, 1, 1, 1, "Main resume for Engineer, Nextco"]);
  assert.equal(made.open, `https://app.flexmywork.com/resume?open=${made.saved.id}`);
  assert.equal(rows.get(`USER#${ADA}|RBODY#${id}`).body, before, "the one it came from is untouched");
  const doc = JSON.parse(rows.get(`USER#${ADA}|RBODY#${made.saved.id}`).body), [summary, work] = doc.sections;
  assert.deepEqual([summary.kind, summary.text, doc.header.name, doc.job.id, doc.name], ["summary", "Engineer who ran work for Shopmakers.", "Ada Lovelace", at.job.id, made.saved.name]);
  assert.deepEqual(work.items[0].bullets.map((b) => b.text), ["Filmed birds", "From a note kept for myself", "Brought the latency of the report page down"], "what Claude may not see is still on it, for the person");
  assert.deepEqual(work.items[0].bullets[2].from, { id: at.slow.id, date: today });
  assert.equal(work.items[1].bullets[0].hidden, true, "left out is hidden, not deleted");
  await put("claude-settings", { write: false });
  assert.match((await call("save_tailored_resume", { id, summary: "Engineer." })).said, /switched this off/);
  await put("claude-settings", { write: true });
});

test("the day's allowance holds, and the row goes with the account and is no secret in the export", async () => {
  rows.get(`USER#${ADA}|COUNT#${today}`).searches = LIMITS.searchesPerDay;
  assert.match((await call("search", { query: "checkout" })).said, /searches today/);
  rows.get(`USER#${ADA}|COUNT#${today}`).searches = 0;
  const out = await app("GET", "/api/export");
  assert.ok(out.status === 200 && !out.raw?.includes("MEMO"));
  assert.ok(memo().length);
  const gone = await app("POST", "/api/account-remove", { confirm: "delete my account" });
  assert.equal(gone.status, 200, gone.error);
  assert.equal(rows.get(`USER#${ADA}|MEMO`), undefined);
});
