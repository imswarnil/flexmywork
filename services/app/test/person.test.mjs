// What the app says about a person on their row in the master table, and the journeys of browsers that
// allowed it. The fake tables hold the same line AWS does: one row, listed fields, nothing read back.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { LIMITS } from "../src/limits.mjs";
import { rows, people, signals, fakeTable, fakeSignals, fakePublic, fakeFiles, jwks, token, caller, logged, rowsOf, ADA } from "./fake.mjs";

console.log = () => {};   // the usage counts, tested in usage.test.mjs
let shut = false, slow = 0;
const handler = makeHandler({ jwks, publicTable: fakePublic, embed: async () => null, filesFor: fakeFiles,
  signalsTable: () => (shut ? { send: async () => { throw Object.assign(new Error("x"), { name: "ResourceNotFoundException" }); } } : fakeSignals()),
  tableFor: async (sub, email) => { const db = fakeTable(sub, email); return { send: async (cmd) => {
    if (cmd.input.TableName === "flexmywork-newsletter") { if (shut) throw Object.assign(new Error("secret ada@example.com"), { name: "AccessDeniedException" }); if (slow) await new Promise((r) => setTimeout(r, slow)); }
    return db.send(cmd); } }; } });
const plain = caller(handler);
const EMAIL = "ada@example.com", me = (sub = ADA, email = EMAIL, more = {}) => token({ sub, email, email_verified: true, ...more });
const call = (method, path, body, t = me(), where) => (where
  ? handler({ requestContext: { http: { method } }, headers: { "x-fmw-token": t, ...where }, rawPath: path, body: body && JSON.stringify(body) }).then((r) => ({ status: r.statusCode, ...JSON.parse(r.body) }))
  : plain(method, path, body, t));
let n = 0;
const someone = () => { const id = `4444${String(++n).padStart(4, "0")}-aaaa-4aaa-8aaa-111111111111`; return [id, `p${n}@example.com`]; };
const VID = "abcdefghijklmnopqrstu1", VID2 = "abcdefghijklmnopqrstu2";
const view = (page) => ({ type: "view", page });
beforeEach(() => { rows.clear(); people.clear(); signals.clear(); shut = false; slow = 0; });

test("opening the app makes the row, with numbers and the profile and nothing that was written", async () => {
  const [sub, email] = someone(), t = me(sub, email.toUpperCase());
  await call("POST", "/api/me", { name: "Ada L", headline: "Engineer", place: "London" }, t);
  await call("POST", "/api/entry", { text: "Private words about the engine" }, t);
  assert.equal(people.size, 0, "an entry alone does not make a row");
  const out = await call("GET", "/api/me", null, t, { "cloudfront-viewer-country": "GB", "cloudfront-is-mobile-viewer": "true" });
  assert.equal(out.status, 200);
  const row = people.get(email);
  assert.deepEqual([row.accountId, row.name, row.nameBy, row.headline, row.place, row.entries, row.opens, row.status, row.source, row.country, row.device], [sub, "Ada L", "app", "Engineer", "London", 1, 1, "none", "app", "GB", "phone"]);
  assert.deepEqual([...row.seenDays], [new Date().toISOString().slice(0, 10)]);
  assert.ok(!JSON.stringify([...people]).includes("Private words"));
  assert.ok(row.accountAt && row.lastSeenAt && row.createdAt);
});

test("a row that was there keeps its status, source and list, and a name the owner typed stays", async () => {
  const [sub, email] = someone();
  people.set(email, { email, status: "active", source: "home", createdAt: "2026-01-01", topics: ["product"], name: "Set By Owner", nameBy: "owner", segments: ["waitlist"] });
  await call("POST", "/api/me", { name: "Other" }, me(sub, email));
  await call("GET", "/api/me", null, me(sub, email));
  const row = people.get(email);
  assert.deepEqual([row.status, row.source, row.createdAt, row.name, row.nameBy, row.topics, row.segments, row.accountId], ["active", "home", "2026-01-01", "Set By Owner", "owner", ["product"], ["waitlist"], sub]);
  const [sub2, email2] = someone();
  people.set(email2, { email: email2, status: "active", name: "From a form", nameBy: "form" });
  await call("POST", "/api/me", { name: "From the app" }, me(sub2, email2));
  await call("GET", "/api/me", null, me(sub2, email2));
  assert.deepEqual([people.get(email2).name, people.get(email2).nameBy], ["From the app", "app"]);
});

test("once an hour at most, days counted once, a changed profile is told at once", async (t) => {
  const [sub, email] = someone();
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const open = () => call("GET", "/api/me", null, me(sub, email));
  await open();
  const first = people.get(email).lastSeenAt;
  t.mock.timers.tick(60000); await open();
  assert.equal(people.get(email).lastSeenAt, first);
  await call("POST", "/api/me", { headline: "New" }, me(sub, email)); await open();
  assert.deepEqual([people.get(email).headline, people.get(email).opens], ["New", 1]);
  await call("POST", "/api/me", { headline: "" }, me(sub, email)); await open();
  assert.ok(!("headline" in people.get(email)), "an emptied headline goes");
  for (let d = 0; d < 62; d++) { t.mock.timers.tick(24 * 3600 * 1000); await open(); }
  assert.deepEqual([people.get(email).seenDays.size, people.get(email).opens], [60, 63]);
});

test("the number of entries follows an entry added and removed", async () => {
  const [sub, email] = someone(), t = me(sub, email);
  await call("GET", "/api/me", null, t);
  const { entry } = await call("POST", "/api/entry", { text: "One thing I did" }, t);
  assert.equal(people.get(email).entries, 1);
  await call("POST", "/api/entry-remove", { id: entry.id }, t);
  await call("POST", "/api/entry-remove", { id: entry.id }, t);
  assert.equal(people.get(email).entries, 0, "removing it twice counts once");
});

test("an email that is not verified names no row", async () => {
  const [sub, email] = someone();
  assert.equal((await call("GET", "/api/me", null, me(sub, email, { email_verified: false }))).status, 200);
  assert.equal((await call("GET", "/api/me", null, token({ sub, email }))).status, 200);
  assert.equal(people.size, 0);
});

test("when the row cannot be written the app works, and the log says only the error's name", async () => {
  const [sub, email] = someone(), t = me(sub, email);
  shut = true;
  const lines = await logged(async () => {
    assert.equal((await call("GET", "/api/me", null, t)).status, 200);
    assert.equal((await call("POST", "/api/entry", { text: "Still saved" }, t)).status, 200);
  });
  assert.deepEqual(lines, ["person error AccessDeniedException", "person error AccessDeniedException"]);
  shut = false; slow = 200;
  const ms = LIMITS.personMs; LIMITS.personMs = 20;
  const [sub2, email2] = someone();
  try { assert.deepEqual(await logged(async () => assert.equal((await call("GET", "/api/me", null, me(sub2, email2))).status, 200)), ["person error PersonSlow"]); } finally { LIMITS.personMs = ms; }
  await new Promise((r) => setTimeout(r, 450));
});

test("steps in the app: only with a yes, tied to the person, never counted in the site's numbers", async () => {
  const [sub, email] = someone(), t = me(sub, email);
  await call("GET", "/api/me", null, t);
  for (const bad of [{ events: [view("/log")], vid: VID }, { consent: true, events: [view("/log")], vid: "short" }, { consent: true, vid: VID, events: [] }]) assert.equal((await call("POST", "/api/signal", bad, t)).status, 400);
  assert.equal((await call("POST", "/api/signal", { consent: true, vid: VID, events: [view("/log")] }, null)).status, 401);
  assert.equal(signals.size, 0);
  const out = await call("POST", "/api/signal", { consent: true, vid: VID, visit: "visit-0001", events: [view("/log"), { type: "action", name: "entry_added" }] }, t);
  assert.equal(out.status, 200); assert.equal(out.keys.length, 2);
  const list = [...signals.values()];
  assert.ok(list.every((r) => r.pk === `V#${VID}`), "nothing but this browser's rows");
  assert.equal(list.find((r) => r.sk === "ABOUT").email, email);
  assert.ok(list.filter((r) => r.sk !== "ABOUT").every((r) => r.site === "app"));
  assert.deepEqual([...people.get(email).visitors], [VID]);
  const [sub2, email2] = someone(), max = LIMITS.signalsPerDay; LIMITS.signalsPerDay = 1;
  await call("POST", "/api/signal", { consent: true, vid: VID2, events: [view("/log")] }, me(sub2, email2));
  try { assert.deepEqual((await call("POST", "/api/signal", { consent: true, vid: VID2, events: [view("/log")] }, me(sub2, email2))).keys, []); } finally { LIMITS.signalsPerDay = max; }
});

test("no takes the rows away, signed in or not", async () => {
  const [sub, email] = someone(), t = me(sub, email);
  const step = () => call("POST", "/api/signal", { consent: true, vid: VID, events: [view("/log")] }, t);
  await call("GET", "/api/me", null, t); await step();
  assert.equal((await call("POST", "/api/forget-visitor", { vid: "x" }, null)).status, 400);
  const out = await call("POST", "/api/forget-visitor", { vid: VID }, t);
  assert.deepEqual([out.status, out.done, signals.size, people.get(email).visitors?.size || 0], [200, true, 0, 0]);
  await step();
  assert.equal([...signals.values()].find((r) => r.sk === "ABOUT").email, email, "a later yes is tied again");
  assert.equal((await call("POST", "/api/forget-visitor", { vid: VID }, null)).done, true);
  assert.equal(signals.size, 0);
});

test("removing the account takes the app's fields and journeys, and leaves the rest of the row", async () => {
  const [sub, email] = someone(), t = me(sub, email);
  people.set(email, { email, status: "active", topics: ["product"], createdAt: "2026-01-01", source: "home", segments: ["waitlist"], caseCount: 2 });
  await call("POST", "/api/me", { name: "Ada", headline: "Engineer" }, t);
  await call("GET", "/api/me", null, t);
  await call("POST", "/api/signal", { consent: true, vid: VID, events: [view("/log")] }, t);
  const out = await call("POST", "/api/account-remove", { confirm: "delete my account" }, t);
  assert.deepEqual([out.done, signals.size, rowsOf(sub, "").length], [true, 0, 0]);
  const { updatedAt, visitors, ...left } = people.get(email);
  assert.deepEqual(left, { email, status: "active", topics: ["product"], createdAt: "2026-01-01", source: "home", segments: ["waitlist"], caseCount: 2 });
  assert.equal(visitors?.size || 0, 0);
  await call("GET", "/api/me", null, t);
  assert.ok(!("accountId" in people.get(email)), "a last call before signing out writes nothing");
});

test("removing the account waits when a row could not be cleared, and passes when the tables are not there", async () => {
  const [sub, email] = someone(), t = me(sub, email);
  await call("GET", "/api/me", null, t);
  shut = true;
  await logged(async () => assert.equal((await call("POST", "/api/account-remove", { confirm: "delete my account" }, t)).done, true));
});
