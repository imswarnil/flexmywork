import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { account, ago, BILLING, calls, GET, get, hooks, list, person, POST, put, quiet, reset, strangers } from "./fake.mjs";
beforeEach(() => { reset(); person("asha@example.com", { accountId: "sub-asha", name: "Asha" }); account("asha@example.com"); });
const row = (o) => put(BILLING, { pk: "USER#sub-asha", sk: "PLAN", plan: "premium", state: "active", by: "dodo", periodEnd: ago(-20), customerId: "cus-secret", subscriptionId: "subs-secret", ...o });
const app = () => get(BILLING, "USER#sub-asha", "PLAN"), set = (plan, more = {}) => POST("person", { email: "asha@example.com", plan, ...more });

test("a plan you give is on their row and told to the app", async () => {
  const d = await set("premium");
  assert.deepEqual([d.status, d.appTold, d.note], [200, true, ""]);
  assert.deepEqual([list("asha@example.com").plan, list("asha@example.com").planBy, app().plan, app().by, app().state, app().periodEnd], ["premium", "owner", "premium", "owner", "active", undefined]);
  await set("free"); assert.deepEqual([list("asha@example.com").plan, app().plan, app().by], ["free", "free", "owner"]);
});
test("a plan they pay for cannot be taken away, and nothing else in that call is saved", async () => {
  for (const o of [{}, { state: "cancelled" }, { state: "on_hold", periodEnd: ago(3) }, { periodEnd: undefined }, { state: "cancelled", periodEnd: Math.floor(Date.now() / 1000) + 86400 }]) {
    row(o); const d = await set("free", { name: "New name" });
    assert.equal(d.status, 422); assert.match(d.error, /pay for premium/); assert.deepEqual([app().by, app().plan, list("asha@example.com").name], ["dodo", "premium", "Asha"]);
  }
  const d = await set("premium"); assert.deepEqual([d.status, d.appTold, app().by, list("asha@example.com").planBy], [200, true, "dodo", "dodo"], "and giving what they pay for does not take it over");
});
test("one that ended can be given, and the ids in the row stay as they are", async () => {
  row({ state: "cancelled", periodEnd: ago(1) });
  assert.equal((await set("premium")).status, 200); assert.deepEqual([app().by, app().customerId], ["owner", "cus-secret"]);
});
test("a payment that comes in at the same moment wins", async () => {
  hooks.before = (name, i) => { if (i.TableName === BILLING) { hooks.before = null; row(); } };
  const d = await set("free"); assert.deepEqual([d.status, app().by, list("asha@example.com").plan], [422, "dodo", undefined]);
});
test("without the table, or without an account, only the list changes, and it says so", async () => {
  hooks.missing = [BILLING]; let d = await set("premium"); hooks.missing = null;
  assert.deepEqual([d.status, d.appTold, list("asha@example.com").plan], [200, false, "premium"]); assert.match(d.note, /not been told/);
  person("list@example.com"); const from = calls.length;
  d = await POST("person", { email: "list@example.com", plan: "premium" });
  assert.deepEqual([d.appTold, list("list@example.com").plan], [false, "premium"]); assert.ok(calls.slice(from).every((c) => c.TableName !== BILLING));
});
test("when the plan cannot be looked up for another reason, nothing changes", async () => {
  hooks.accounts = () => { throw new Error("down"); }; person("cy@example.com");
  assert.equal((await POST("person", { email: "cy@example.com", plan: "premium" })).status, 500); assert.equal(list("cy@example.com").plan, undefined);
});
test("the page sees the plan but never the ids, and only the owner sees it", async () => {
  row(); const d = await POST("person-read", { email: "asha@example.com" });
  assert.deepEqual([d.person.billing.by, d.person.billing.paid, d.person.billing.state], ["dodo", true, "active"]); assert.ok(!/cus-secret|subs-secret/.test(d.text));
  for (const t of Object.values(strangers())) assert.equal((await POST("person", { email: "asha@example.com", plan: "premium" }, t)).status, 401);
});
test("paid and given are told apart", async () => {
  person("a@example.com", { plan: "premium", planBy: "dodo" }); person("b@example.com", { plan: "premium", planBy: "owner" }); person("c@example.com", { plan: "premium" });
  assert.deepEqual((await GET("people-stats")).premium, { paid: 1, given: 1, unknown: 1 });
});
test("nothing private was logged and nothing failed quietly", quiet(assert));

test("a paid plan whose time has passed can be replaced by a gift, and the gift does not delete itself", async () => {
  person("asha@example.com", {}); row({ state: "late", periodEnd: ago(1), until: ago(1), expiresAt: 99 });
  const d = await set("premium");
  assert.deepEqual([d.status, app().by, app().plan, app().expiresAt], [200, "owner", "premium", undefined]);
  row({ state: "late", periodEnd: ago(1), until: ago(-1) });
  assert.equal((await set("free")).status, 422, "in the days of grace it is still theirs");
});
