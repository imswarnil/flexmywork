// Job alerts (alerts.mjs): looked at once when they are made, again when the app is opened, and never more than once a day. And the plan
// for one job (journey.mjs). The job lists here are made up.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { LIMITS } from "../src/limits.mjs";
import { forgetFinds } from "../src/find.mjs";
import { Refused } from "../src/check.mjs";
import { ADA, BOB, bob, caller, fakeTable, jwks, rows, rowsOf } from "./fake.mjs";

console.log = () => {};
let feed = {}, asked = [];
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), fetchIcon: async () => null, fetchPage: async () => { throw new Refused("down"); },
  fetchBoard: async (url) => { asked.push(url); const host = new URL(url).hostname; if (!feed[host]) throw new Refused("down"); return { url, text: JSON.stringify(feed[host]) }; } });
const call = caller(handler), post = async (route, body, who) => { const r = await call("POST", `/api/${route}`, body, who); assert.equal(r.status, 200, r.error); return r; };
const himal = (n, title = "Backend Engineer", more = {}) => ({ title, companyName: `Kestrel ${n}`, locationRestrictions: ["India"], applicationLink: `https://himalayas.app/companies/kestrel/jobs/${n}`, pubDate: 1795111600, description: "<p>You write Python and run Kafka.</p>", ...more });
beforeEach(() => { rows.clear(); forgetFinds(); asked = []; feed = { "himalayas.app": { jobs: [himal(1), himal(2, "Nurse")] }, "jobicy.com": { jobs: [] } }; });

test("an alert looks at once, keeps what fits, and tells nothing it found the first time", async () => {
  const { alert } = await post("alert", { titles: ["Backend Engineer"], country: "India" });
  assert.deepEqual(alert.findings.map((f) => [f.title, f.company, f.from]), [["Backend Engineer", "Kestrel 1", "Himalayas"]]);
  assert.ok(alert.lastChecked && !JSON.stringify(alert).includes("run Kafka"), "the posting's text stays with us");
  assert.ok(asked.length && asked.every((u) => !u.includes(ADA)));
  assert.equal(rowsOf(ADA, "NOTE#").length, 0);
  assert.equal((await call("GET", "/api/alerts")).alerts.length, 1);
  assert.equal((await call("GET", "/api/alerts", null, bob)).alerts.length, 0);
  assert.match((await call("POST", "/api/alert", { titles: [] })).error, /Write the role/);
});

test("it is asked again a day later, when the app is opened, and what is new is told once", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() - 3 * 86400000 });
  const { alert } = await post("alert", { titles: ["Backend Engineer"] });
  assert.equal((await post("alert-refresh", {})).read, 0, "not twice a day");
  feed["himalayas.app"].jobs.unshift(himal(3)); forgetFinds();
  t.mock.timers.tick(86400000);
  assert.deepEqual(await post("alert-refresh", {}).then(({ read, fresh }) => [read, fresh]), [1, 1]);
  const [note] = rowsOf(ADA, "NOTE#");
  assert.deepEqual([note.screen, note.ref, note.title], ["discover", alert.id, "1 new opening for Backend Engineer"]);
  assert.equal((await post("alert-refresh", {})).read, 0);
  assert.equal((await post("alert-refresh", {}, bob)).read, 0);
  // no list answers: what was there stays, and it is not tried again at once
  feed = {}; forgetFinds(); t.mock.timers.tick(86400000);
  assert.equal((await post("alert-refresh", {})).read, 0);
  const n = asked.length;
  await post("alert-refresh", {});
  assert.equal(asked.length, n);
  assert.equal((await call("GET", "/api/alerts")).alerts[0].findings.length, 2);
});

test("other words start the alert again; an opening is saved once, with its text", async () => {
  const { alert } = await post("alert", { titles: ["Backend Engineer"] }), url = alert.findings[0].url;
  const { job } = await post("alert-save", { id: alert.id, url });
  assert.ok(job.text.includes("run Kafka") && job.company === "Kestrel 1");
  assert.equal((await post("alert-save", { id: alert.id, url })).job.id, job.id);
  assert.equal(rowsOf(ADA, "JOB#").length, 1);
  assert.equal((await call("POST", "/api/alert-save", { id: alert.id, url: "https://himalayas.app/other" })).status, 400);
  assert.equal((await call("POST", "/api/alert-save", { id: alert.id, url }, bob)).status, 400, "nobody else's");
  assert.deepEqual((await post("alert", { id: alert.id, titles: ["Nurse"] })).alert.findings.map((f) => f.title), ["Nurse"]);
  await post("alert-remove", { id: alert.id });
  assert.equal(rowsOf(ADA, "ALERT#").length, 0);
});

test("kept rows stay small, and looking has a limit a day", async () => {
  feed["himalayas.app"].jobs = Array.from({ length: 40 }, (_, i) => himal(i, "Backend Engineer", { description: "x".repeat(20000) }));
  await post("alert", { titles: ["Backend Engineer"] });
  const [row] = rowsOf(ADA, "ALERT#");
  assert.ok(row.findings.length === LIMITS.alertFindings && JSON.stringify(row).length < 36_000, `${JSON.stringify(row).length}`);
  for (let i = 0; i < LIMITS.alertLooksPerDay; i += 1) { forgetFinds(); await post("alert", { id: rowsOf(ADA, "ALERT#")[0].id, titles: [i % 2 ? "Nurse" : "Backend Engineer", `Role ${"ab".repeat(i + 1)}`] }); }
  const n = asked.length;
  await post("alert", { id: row.id, titles: ["Data Analyst"] });
  assert.equal(asked.length, n, "kept, and looked at tomorrow");
});

test("a plan for one job reads that posting alone, and a plan for a company its openings", async () => {
  await post("me", { targetRole: "Something Else" });
  await post("entry", { text: "Wrote the import in Python.", skills: ["Python"] });
  const { job } = await post("job", { title: "Backend Engineer", company: "Kestrel", text: "You write Python and run Kafka." });
  await post("job", { title: "Other", company: "Wren", text: "Terraform all day." });
  const { draft, basis, ...rest } = await post("plan-draft", { situation: "job", jobId: job.id, learn: [], hours: 6, target: "" });
  assert.equal(draft.title, "Get ready for Backend Engineer at Kestrel");
  assert.deepEqual([basis.missing.map((m) => m.name), basis.have.map((m) => m.name), basis.jobs], [["Apache Kafka"], ["Python"], 1].map((x, i) => (i ? x : basis.missing.map((m) => m.name))));
  assert.ok(basis.missing.length === 1 && /Kafka/.test(basis.missing[0].name) && !JSON.stringify(draft).includes("Terraform"));
  assert.ok(!("posting" in rest), "the posting is not sent back");
  const { goal } = await post("goal", { ...draft, jobId: job.id });
  assert.deepEqual([goal.situation, goal.jobId], ["job", job.id]);
  const { watch } = await post("watch", { company: "Fjordline", titles: ["Platform Engineer"] });
  assert.equal((await post("plan-draft", { situation: "job", watchId: watch.id })).draft.title, "Get ready for Platform Engineer at Fjordline");
  assert.equal((await call("POST", "/api/plan-draft", { situation: "job" })).status, 400);
  assert.equal((await call("POST", "/api/plan-draft", { situation: "job", jobId: job.id }, bob)).status, 400, "nobody else's job");
  assert.ok(BOB);
});
