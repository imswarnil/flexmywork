// Plans and limits: what the free plan may add, what Plus and Pro lift, and that nothing a person has is ever taken away.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeHandler } from "../src/handler.mjs";
import { ORDER, PLANS, planOf } from "../src/plan-limits.mjs";
import { forgetPlans } from "../src/plan-gate.mjs";
import { ADA, BOB, ada, bob, caller, fakeFiles, fakePublic, fakeTable, jwks, logged, plans, rows, sitechat, asked } from "./fake.mjs";

let broken = false;
const tableFor = async (sub) => { const t = fakeTable(sub); return { send: async (cmd) => { if (broken && cmd.input.TableName === "flexmywork-billing") throw Object.assign(new Error("x"), { name: broken }); return t.send(cmd); } }; };
const call = caller(makeHandler({ jwks, embed: async () => null, tableFor, publicTable: fakePublic, filesFor: fakeFiles }));
const later = (days) => new Date(Date.now() + days * 86400000).toISOString();
const give = (row, sub = ADA) => { plans.set(`USER#${sub}|PLAN`, { pk: `USER#${sub}`, sk: "PLAN", ...row }); forgetPlans(); };
const paid = { plan: "premium", by: "dodo", env: "test_mode", state: "active", until: later(20), periodEnd: later(15), live: true, renews: true, customerId: "cus_secret", subscriptionId: "sub_secret", email: "ada@example.com" };
const free = () => { plans.clear(); forgetPlans(); };
const full = (r, limit) => { assert.equal(r.status, 422, r.text); assert.deepEqual([r.code, r.limit, r.plan, r.max], ["plan", limit, "free", PLANS.free[limit]]); assert.deepEqual(r.more, { plus: PLANS.plus[limit], pro: PLANS.pro[limit] }); assert.match(r.error, /The free plan has .* Plus has .* Pro has /); assert.ok(!/\u2014|\bAI\b/.test(r.error)); };
const doc = (n) => ({ doc: { name: `Resume ${n}`, blocks: [] }, name: `Resume ${n}` });
beforeEach(() => { rows.clear(); sitechat.clear(); free(); broken = false; process.env.PLAN_LIMITS = "on"; });

test("the prices file shows the limits that are enforced", () => {
  const shown = JSON.parse(readFileSync(new URL("../../../packages/shared/pricing.json", import.meta.url), "utf8")).limits;
  for (const p of ORDER) { const { fileMB, ...rest } = shown[p]; assert.deepEqual({ ...rest, fileBytes: fileMB * 1024 * 1024 }, PLANS[p]); }
});

test("with the switch off nothing is limited by a plan", async () => {
  process.env.PLAN_LIMITS = "off";
  for (let i = 0; i < 3; i += 1) assert.equal((await call("POST", "/api/resume-doc", doc(i))).status, 200);
  assert.equal((await call("GET", "/api/billing")).limitsOn, false);
});

test("resumes: a few on free, more on Pro, and what is over the limit stays the person's own", async () => {
  const few = PLANS.free.resumes;
  for (let i = 0; i < few; i += 1) assert.equal((await call("POST", "/api/resume-doc", doc(`r${i}`))).status, 200);
  full(await call("POST", "/api/resume-doc", doc(2)), "resumes");
  give(paid);
  const second = await call("POST", "/api/resume-doc", doc(2));
  assert.equal(second.status, 200, "Pro lifts it");
  give({ ...paid, until: later(-1) });   // it ran out
  assert.equal((await call("GET", "/api/resumes")).resumes.length, few + 1, "nothing is hidden");
  const { id, rev } = second.resume;
  assert.equal((await call("GET", "/api/resume-doc", null, ada, { id })).status, 200);
  assert.equal((await call("POST", "/api/resume-doc", { ...doc("two, changed"), id, rev })).status, 200, "it can still be changed");
  full(await call("POST", "/api/resume-doc", doc(3)), "resumes");
  assert.equal((await call("GET", "/api/export")).status, 200);
  assert.equal((await call("POST", "/api/resume-doc-remove", { id })).status, 200, "and removed");
});

test("somebody who paid a moment ago is not told no by a plan read earlier", async () => {
  await call("POST", "/api/resume-doc", doc(1));
  plans.set(`USER#${ADA}|PLAN`, { pk: `USER#${ADA}`, sk: "PLAN", ...paid });   // written by the webhook, while the old answer is still kept
  assert.equal((await call("POST", "/api/resume-doc", doc(2))).status, 200);
});

test("dream roles: one on free; those over it can still be read and changed", async () => {
  give(paid);
  const made = [];
  for (let i = 0; i < 5; i += 1) made.push((await call("POST", "/api/watch", { company: `Company ${i}`, titles: ["Engineer"], keywords: [], url: "" })).watch);
  free();
  full(await call("POST", "/api/watch", { company: "One more", titles: ["Engineer"], keywords: [], url: "" }), "dreamRoles");
  assert.equal((await call("GET", "/api/watches")).watches.length, 5);
  assert.equal((await call("POST", "/api/watch", { id: made[0].id, company: "Changed", titles: ["Engineer"], keywords: [], url: "" })).status, 200);
});

test("space for files: little on free, more on Pro", async () => {
  process.env.FILES_BUCKET = "files-test";
  const MB = 1024 * 1024;
  for (let i = 0; i < 2; i += 1) rows.set(`USER#${ADA}|FILE#f${i}`, { pk: `USER#${ADA}`, sk: `FILE#f${i}`, id: `f${i}`, kind: "document", name: "a.pdf", size: 4 * MB, status: "ready", createdAt: new Date().toISOString() });
  const more = { kind: "document", name: "b.pdf", type: "application/pdf", size: 3 * MB };
  full(await call("POST", "/api/file-start", more), "fileBytes");
  const list = await call("GET", "/api/files", null, ada, { kind: "document" });
  assert.deepEqual([list.files.length, list.max.bytes], [2, PLANS.free.fileBytes], "all still listed");
  give(paid);
  assert.equal((await call("POST", "/api/file-start", more)).status, 200);
  assert.equal((await call("GET", "/api/files", null, ada, { kind: "document" })).max.bytes, PLANS.pro.fileBytes);
  delete process.env.FILES_BUCKET;
});

test("a resume read from a file: one a month on free, and the same text again is not another", async () => {
  const text = (n) => `Ada Example\nEngineer number ${n}\nExperience\nNorthwind Labs, Engineer, 2020 to 2022\nBuilt things that work.`;
  assert.equal((await call("POST", "/api/resume", { name: "a.pdf", text: text(1) })).status, 200);
  assert.equal((await call("POST", "/api/resume", { name: "a.pdf", text: text(1) })).status, 200);
  full(await call("POST", "/api/resume", { name: "b.pdf", text: text(2) }), "imports");
  assert.equal((await call("GET", "/api/resume")).resume.name, "a.pdf", "the first one is still there");
  give(paid);
  assert.equal((await call("POST", "/api/resume", { name: "b.pdf", text: text(2) })).status, 200);
});

test("the log itself is never limited by a plan", async () => {
  for (let i = 0; i < 60; i += 1) assert.equal((await call("POST", "/api/entry", { text: `Shipped thing ${i}.` })).status, 200);
  for (const [m, p, b] of [["POST", "/api/company", { name: "Northwind" }], ["POST", "/api/skill", { name: "Go" }], ["POST", "/api/goal", { title: "Learn Go" }], ["POST", "/api/search", { q: "thing" }], ["POST", "/api/ask", { q: "What did I ship?" }], ["GET", "/api/export"]]) assert.equal((await call(m, p, b)).status, 200, p);
});

test("questions on the website: a month's worth on free, more after Pro, and the visitor hears nothing about plans", async () => {
  process.env.SITECHAT_KEY = "a made-up key for the tests";
  const h = makeHandler({ jwks, embed: async () => null, tableFor, publicTable: fakePublic });
  let n = 0;
  const ask = async () => { const r = await h({ requestContext: { http: { method: "POST" } }, headers: { "x-fmw-ip": `192.0.2.${(n += 1)}` }, rawPath: "/api/public-ask", body: JSON.stringify({ handle: "ada-plan", q: "What about Go?" }) }); return { status: r.statusCode, text: r.body }; };
  await call("POST", "/api/me", { name: "Ada Example" });
  await call("POST", "/api/site", { handle: "ada-plan", chat: { ask: true, write: false } });
  assert.equal((await call("POST", "/api/site-publish", { published: true })).status, 200);
  for (let i = 0; i < PLANS.free.siteQuestions; i += 1) assert.equal((await ask()).status, 200);
  const no = await ask();
  assert.equal(no.status, 429);
  assert.ok(!/plan|Pro\b/i.test(no.text));
  const used = async () => (await call("GET", "/api/billing")).limits.find((l) => l.id === "siteQuestions");
  assert.deepEqual([(await used()).used, (await used()).max], [PLANS.free.siteQuestions, PLANS.free.siteQuestions]);
  give(paid);
  await used();   // opening Plan and billing after paying is enough
  assert.equal((await ask()).status, 200);
  delete process.env.SITECHAT_KEY;
});

test("GET billing: the plan and what is used, no ids; only the person's own plan is ever read, and never written", async () => {
  give(paid); give({ plan: "free", by: "owner" }, BOB);
  asked.length = 0;
  const r = await call("GET", "/api/billing");
  assert.deepEqual([r.plan, r.by, r.state, r.renews, r.canManage], ["pro", "dodo", "active", true, true]);
  assert.ok(!/cus_|sub_|@|11111111/.test(r.text));
  assert.deepEqual(r.limits.map((l) => l.id), Object.keys(PLANS.free));
  assert.equal((await call("GET", "/api/billing", null, bob)).plan, "free");
  assert.ok(asked.filter((a) => a.table === "flexmywork-billing").every((a) => a.name === "GetCommand"));
});

test("a plan that cannot be read never stops anyone: they are treated as they last were, or as free", async () => {
  const lines = await logged(async () => {
    broken = "ProvisionedThroughputExceededException";
    assert.equal((await call("POST", "/api/resume-doc", doc(1))).status, 200);
    assert.equal((await call("GET", "/api/billing")).plan, "free");
    broken = false; give(paid); await call("GET", "/api/billing"); broken = "InternalServerError";
    assert.equal((await call("POST", "/api/resume-doc", doc(2))).status, 200, "still Pro");
  });
  assert.ok(lines.length && !/11111111/.test(lines.join()));
  for (const name of ["ResourceNotFoundException", "AccessDeniedException"]) { broken = name; forgetPlans(); assert.equal((await call("GET", "/api/billing")).status, 200, "before payments are set up"); }
});

test("removing the account waits while a subscription would go on charging, and not once it is set to end", async () => {
  give(paid);
  const no = await call("POST", "/api/account-remove", { confirm: "delete my account" });
  assert.deepEqual([no.status, no.code], [422, "subscription"]);
  assert.match(no.error, /Cancel it first/);
  await logged(async () => { broken = "InternalServerError"; assert.equal((await call("POST", "/api/account-remove", { confirm: "delete my account" })).status, 422, "not sure: not now"); broken = false; });
  give({ ...paid, state: "cancelling", renews: false });
  assert.equal((await call("POST", "/api/account-remove", { confirm: "delete my account" })).status, 200);
});

test("what a plan row means: given, given until a day, late, ended, and a test card after going live", () => {
  assert.deepEqual([planOf(undefined).plan, planOf({ plan: "premium", by: "owner", state: "active" }).plan, planOf({ plan: "free", by: "owner", state: "ended" }).plan], ["free", "pro", "free"]);
  assert.equal(planOf({ plan: "premium", by: "owner", periodEnd: later(-1) }).plan, "free");
  assert.deepEqual([planOf({ ...paid, state: "late" }).plan, planOf({ ...paid, state: "late" }).state], ["pro", "late"]);
  assert.deepEqual([planOf({ ...paid, until: later(-1) }).plan, planOf({ ...paid, until: later(-1) }).state], ["free", "ended"]);
  assert.equal(planOf(paid, Date.now(), "live_mode").plan, "free");
  assert.equal(planOf({ plan: "premium" }).plan, "free", "a row nobody signed for gives nothing");
});

test("requests from Claude: a few a day on free, more on Pro", async () => {
  const { used } = await import("../src/mcp/settings.mjs"), ctx = { db: fakeTable(ADA), sub: ADA };
  for (let i = 0; i < PLANS.free.claudeCalls; i += 1) await used(ctx, null);
  await assert.rejects(used(ctx, null), (e) => e.status === 422 && e.more?.code === "plan" && e.more.limit === "claudeCalls");
  give(paid);
  await used(ctx, null);
});

test("a confirmed import counts as the month's one, and trying the same one again does not", async () => {
  const save = (importId) => call("POST", "/api/import-save", { importId, name: "a.pdf", jobs: [], projects: [], skills: [{ name: "Go" }], entries: [] });
  const { newId } = await import("../src/store.mjs"), ids = { a: newId(), b: newId() }, id = (c) => ids[c];
  const first = await save(id("a"));
  assert.equal(first.status, 200, first.text);
  assert.equal((await save(id("a"))).status, 200);
  full(await save(id("b")), "imports");
});

const plus = { ...paid, plan: "plus" };
test("Plus: its own limits, a refusal that names only Pro, and at the top nothing larger is named", async () => {
  give(plus);
  for (let i = 0; i < PLANS.plus.resumes; i += 1) assert.equal((await call("POST", "/api/resume-doc", doc(i))).status, 200);
  const no = await call("POST", "/api/resume-doc", doc(9));
  assert.deepEqual([no.status, no.plan, no.max, no.more], [422, "plus", PLANS.plus.resumes, { pro: PLANS.pro.resumes }]);
  assert.ok(no.error.startsWith(`Plus has ${PLANS.plus.resumes} saved resumes. Pro has ${PLANS.pro.resumes} saved resumes.`), no.error);
  give(paid);
  for (let i = PLANS.plus.resumes; i < PLANS.pro.resumes; i += 1) assert.equal((await call("POST", "/api/resume-doc", doc(i))).status, 200);
  const top = await call("POST", "/api/resume-doc", doc(99));
  assert.deepEqual([top.plan, top.more], ["pro", {}]); assert.match(top.error, /what Pro holds.*Remove something first/);
  give(plus);   // moved down: more are there than are allowed
  assert.equal((await call("GET", "/api/resumes")).resumes.length, PLANS.pro.resumes, "all still theirs");
  const r = await call("GET", "/api/billing");
  assert.deepEqual([r.plan, r.limits.find((l) => l.id === "resumes").used, r.limits.find((l) => l.id === "resumes").max], ["plus", PLANS.pro.resumes, PLANS.plus.resumes]);
});

test("job links and careers pages share one number a month, and a page that could not be read is not counted", async () => {
  let works = true;
  const page = "<html><title>Engineer</title><body><h1>Engineer</h1><p>Build things that work with us.</p></body></html>";
  const go = caller(makeHandler({ jwks, embed: async () => null, tableFor, publicTable: fakePublic, filesFor: fakeFiles,
    fetchPage: async (url) => { if (!works) throw Object.assign(new Error("x"), { name: "Down" }); return { url, html: page }; }, fetchBoard: async () => ({ text: "" }) }));
  const read = () => go("POST", "/api/link", { url: "https://example.com/job" }), used = async () => (await go("GET", "/api/billing")).limits.find((l) => l.id === "pagesRead").used;
  works = false; await logged(read); assert.equal(await used(), 0);
  works = true;
  const { watch } = await go("POST", "/api/watch", { company: "Northwind", titles: ["Engineer"], keywords: [], url: "https://example.com/careers" });
  assert.equal((await go("POST", "/api/watch-check", { id: watch.id })).status, 200);
  for (let i = 1; i < PLANS.free.pagesRead; i += 1) { assert.equal((await read()).status, 200); for (const r of rows.values()) if (r.sk.startsWith("COUNT#")) delete r.links; }   // as on other days: a day has a number of its own
  assert.equal(await used(), PLANS.free.pagesRead);
  full(await read(), "pagesRead"); full(await go("POST", "/api/watch-check", { id: watch.id }), "pagesRead");
  give(plus); assert.equal((await read()).status, 200);
});

test("credits are shown as not open while nothing asks a model, and what a row says about the next plan", async () => {
  give({ ...paid, next: { plan: "plus", period: "monthly", at: later(15) } });
  const r = await call("GET", "/api/billing");
  assert.deepEqual([r.creditsOpen, r.limits.find((l) => l.id === "credits").used, r.next.plan, r.next.period], [false, 0, "plus", "monthly"]);
  assert.equal(planOf({ ...paid, renews: false, next: { plan: "plus" } }).next, null, "a cancelled one has no next plan");
  assert.deepEqual([planOf({ ...plus }).plan, planOf({ plan: "gold", by: "owner" }).plan, planOf({ plan: "toString", by: "owner" }).plan], ["plus", "free", "free"]);
});
