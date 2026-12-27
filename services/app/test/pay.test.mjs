// Pay: only the person's own, checked, in their export, gone with the account, and out of reach of every tool, page and answer.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { statedPay } from "../src/pay-text.mjs";
import { rows, fakeTable, fakePublic, jwks, ADA, ada, bob, rowsOf, caller, connected } from "./fake.mjs";

const said = [];
console.log = (...a) => { said.push(a.join(" ")); };
const embedded = [], handler = makeHandler({ jwks, embed: async (t) => { embedded.push(t); return null; }, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic, signalsTable: () => ({ send: async () => ({}) }) });
const call = caller(handler);
const get = (route, who = ada) => call("GET", `/api/${route}`, null, who), post = (route, body, who = ada) => call("POST", `/api/${route}`, body, who);
beforeEach(() => { rows.clear(); said.length = 0; });
const PAY = { since: "2026-04-01", role: "Software Engineer", country: "IN", currency: "INR", per: "year", fixed: 1912345, bonus: 187654, stock: null };

test("pay: made, changed, listed newest first, removed, and never another person's", async () => {
  const one = (await post("pay", { ...PAY, owner: "x" })).pay;
  assert.deepEqual([one.fixed, one.bonus, one.stock, "owner" in one], [1912345, 187654, null, false]);
  await post("pay", { ...PAY, since: "2024-01-01", fixed: 1200000 });
  assert.deepEqual((await get("pay")).pays.map((p) => p.fixed), [1912345, 1200000]);
  assert.equal((await post("pay", { id: one.id, bonus: null })).pay.bonus, null);
  assert.deepEqual((await get("pay", bob)).pays, []);
  assert.equal((await post("pay", { id: one.id, fixed: 1 }, bob)).status, 400);
  for (const bad of [{}, { ...PAY, fixed: "19 lakh" }, { ...PAY, fixed: null }, { ...PAY, fixed: -1 }, { ...PAY, currency: "rupees" }, { ...PAY, per: "week" }, { ...PAY, since: "2026-02-31" }, { ...PAY, country: "India" }, { ...PAY, family: "DROP#" }]) assert.equal((await post("pay", bad)).status, 422, JSON.stringify(bad));
  assert.equal((await post("pay", { id: one.id, fixed: null })).status, 422);
  await post("pay-remove", { id: one.id });
  assert.equal(rowsOf(ADA, "PAY#").length, 1);
});

test("the next package: in order, with figures that say where they are from", async () => {
  const n = await post("pay-next", { role: "Staff Engineer", country: "IN", currency: "INR", aim: 4000000, low: 3400000, walk: 3000000, found: [{ label: "A salary report", url: "https://example.com/report", currency: "INR", per: "year", low: 3000000, high: 5000000 }] });
  assert.deepEqual([n.next.aim, n.next.walk, n.next.found.length], [4000000, 3000000, 1]);
  assert.match((await post("pay-next", { walk: 9000000 })).error, /go up/);
  assert.equal((await post("pay-next", { low: null })).next.low, null);
  for (const url of ["", "http://example.com", "javascript:alert(1)"]) assert.equal((await post("pay-next", { found: [{ label: "x", url, currency: "INR", per: "year", low: 1 }] })).status, 422, url);
});

test("an offer belongs to a saved job and goes with it; a posting's stated pay is read, not guessed", async () => {
  const job = (await post("job", { title: "Engineer", company: "Acme", text: "The salary range for this role is $120,000 - $150,000 per year. We build things.", status: "offer" })).job;
  await post("job", { title: "Other", text: "We raised $20M." });
  assert.equal((await post("pay-offer", { jobId: job.id, currency: "USD", per: "year", fixed: 140000, joining: 10000, answerBy: "2027-01-20" })).status, 200);
  const page = await get("pay");
  assert.deepEqual([page.jobs.length, page.jobs[0].offer.joining, page.jobs[0].stated.low, page.jobs[0].stated.currency, page.jobsRead], [1, 10000, 120000, "$", 2]);
  assert.equal((await post("pay-offer", { jobId: job.id, currency: "USD", per: "year", fixed: 1 }, bob)).status, 400);
  await post("job-remove", { id: job.id });
  assert.equal(rowsOf(ADA, "PAYJOB#").length, 0);
});

test("stated pay: only a range that is plainly pay", () => {
  const of = (t) => { const p = statedPay(t); return p && [p.currency, p.per, p.low, p.high]; };
  assert.deepEqual(of("Compensation: $150K – $190K USD annually"), ["USD", "year", 150000, 190000]);
  assert.deepEqual(of("CTC 12-18 LPA"), ["INR", "year", 1200000, 1800000]);
  assert.deepEqual(of("Salary: ₹12,00,000 to ₹18,50,000 per annum"), ["INR", "year", 1200000, 1850000]);
  assert.deepEqual(of("Pay is £45 - £60 per hour"), ["GBP", "hour", 45, 60]);
  assert.deepEqual(of("Base salary EUR 60.000 - 75.000 per year"), ["EUR", "year", 60000, 75000]);
  for (const none of ["", "We saved customers $10,000 - $50,000 a year", "Salary: 5 - 7 years of experience", "Salary $100,000 - $120,000", "A budget of $1 - $900 a year, great pay", "Salary up to $100,000 a year", "3-5 years, competitive salary per year"]) assert.equal(of(none), null, none);
});

test("points for the talk are the person's own words, since the last change of pay, without private ones", async () => {
  await post("pay", PAY);
  const say = (text, date, more) => post("entry", { text, kind: "shipped", date, ...more });
  await say("Cut the nightly job from 40 minutes to 6", "2026-06-02"); await say("Shipped an old thing with 9 parts", "2025-06-02"); await say("Fixed 3 secret things", "2026-06-03", { private: true }); await say("Sat in meetings", "2026-06-04");
  await post("project", { name: "Billing", outcome: "Refunds take one day, not five." });
  const p = await get("pay-points");
  assert.deepEqual(p.points.map((x) => x.text), ["Refunds take one day, not five.", "Cut the nightly job from 40 minutes to 6"]);
  assert.equal(p.points[1].date, "2026-06-02");
});

test("nobody else ever gets it: not a tool, a page, a chat, a search or a log. The export has it and removing the account takes it", async () => {
  const job = (await post("job", { title: "Engineer", company: "Acme", status: "offer" })).job;
  await post("pay", { ...PAY, note: "Paylinenote" }); await post("pay-next", { currency: "INR", aim: 4445556 }); await post("pay-offer", { jobId: job.id, currency: "INR", per: "year", fixed: 4445557 });
  await post("me", { name: "Ada Test", headline: "Engineer" });
  const LEAK = /1912345|187654|444555|Paylinenote/, t = connected(ADA, { areas: { log: true, projects: true, learning: true, jobs: true, resumes: true }, private: true });
  const rest = async (method, path, body) => (await handler({ requestContext: { http: { method } }, rawPath: `/api/v1/${path}`, headers: { authorization: `Bearer ${t}` }, body: body && JSON.stringify(body) })).body;
  for (const path of ["overview", "jobs", `jobs/${job.id}`, "goals", "skills", "resumes", "entries", "projects", "pay"]) assert.ok(!LEAK.test(await rest("GET", path)), path);
  const list = JSON.parse((await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/mcp", headers: { authorization: `Bearer ${t}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) })).body);
  assert.ok(list.result.tools.length > 5 && !list.result.tools.some((x) => /\bpay\b|salary/i.test(x.name)));
  for (const tool of list.result.tools) {
    const res = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/mcp", headers: { authorization: `Bearer ${t}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: tool.name, arguments: Object.fromEntries((tool.inputSchema.required || []).map((k) => [k, /id/i.test(k) ? job.id : "pay 1912345".slice(0, 3)])) } }) });
    assert.ok(!LEAK.test(res.body), tool.name);
  }
  for (const [route, body] of [["search", { q: "Paylinenote pay" }], ["ask", { q: "What is my pay?" }], ["chat-ask", { q: "What is my salary?" }]]) assert.ok(!LEAK.test((await post(route, body)).text), route);
  await post("site", { handle: "ada-test", name: "Ada", published: true });
  assert.ok(!LEAK.test((await call("GET", "/api/public", null, null, { handle: "ada-test" })).text ?? ""));
  assert.ok(!LEAK.test(said.join("\n")) && !LEAK.test(embedded.join("\n")));
  assert.deepEqual([(await get("export")).pay.pays[0].fixed, (await get("export")).pay.next.aim, (await get("export")).pay.offers[0].fixed], [1912345, 4445556, 4445557]);
  for (let i = 0; i < 5; i++) if ((await post("account-remove", { confirm: "delete my account" })).done) break;
  assert.equal(rowsOf(ADA, "PAY").length, 0);
});
