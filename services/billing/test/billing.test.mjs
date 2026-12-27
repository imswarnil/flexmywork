import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { ADA, BOB, DAY, EDGE, LIVE_KEY, MONTHLY, PLUS, PLUS_YEARLY, SIGNING, TEST_KEY, YEARLY, ada, bob, caller, jwks, logged, makeDodo, makeTables, payment, settings, signed, subscription, token } from "./fake.mjs";
import { makeHandler } from "../src/handler.mjs";
import { environment, makeDodo as realClient, mayBuy } from "../src/settings.mjs";
import { planOf } from "../../app/src/plan-limits.mjs";

const dodo = await makeDodo();
after(() => dodo.stop());
let t, call, hook;
beforeEach(() => {
  settings();
  for (const m of ["sessions", "payments", "subscriptions", "byKey"]) dodo.state[m].clear();
  dodo.asked.length = 0;
  t = makeTables();
  t.people.set("ada@example.com", { email: "ada@example.com", status: "active", plan: "free" });
  ({ call, hook } = caller(makeHandler({ dodo: dodo.client(), db: t.db, jwks })));
});
const plan = (sub = ADA) => planOf(t.row(sub, "PLAN"));
const NOW = Date.now(), iso = (ms) => new Date(ms).toISOString();
/** Ada opened a checkout, paid, and Dodo said so. */
async function paid({ at = Date.now() - 60000, sub = {} } = {}) {
  assert.equal((await call("POST", "checkout", { plan: "pro", period: "monthly" })).status, 200);
  assert.equal((await hook(signed("payment.succeeded", payment(), { at: at - 10 }))).status, 200);
  assert.equal((await hook(signed("subscription.active", subscription(sub), { at }))).status, 200);
  assert.equal(plan().plan, "pro");
}

// ---- Settings ----
test("live mode is refused without a second yes, and a key for the other mode is never used", async () => {
  for (const over of [{ DODO_PAYMENTS_ENVIRONMENT: "live_mode" }, { DODO_PAYMENTS_ENVIRONMENT: "live_mode", BILLING_ALLOW_LIVE: "true" }, { DODO_PAYMENTS_ENVIRONMENT: undefined }, { DODO_PAYMENTS_ENVIRONMENT: "test" }, { DODO_PAYMENTS_API_KEY: LIVE_KEY }]) {
    settings(over);
    assert.throws(() => environment(), { name: "NotReady" }, JSON.stringify(Object.keys(over)));
    const lines = await logged(async () => {
      const r = await call("POST", "checkout", { plan: "pro", period: "monthly" });
      assert.deepEqual([r.status, r.code], [422, "off"]);
      assert.equal((await hook(signed("subscription.active", subscription()))).status, 500, "Dodo tries again, for when it is put right");
    });
    assert.ok(!lines.join().includes("made-up-for-tests"), "no key in the log");
  }
  assert.equal(dodo.asked.length, 0, "nothing was sent to Dodo");
  settings({ DODO_PAYMENTS_ENVIRONMENT: "live_mode", BILLING_ALLOW_LIVE: "yes", DODO_PAYMENTS_API_KEY: TEST_KEY });
  assert.throws(() => environment(), /other mode/);
  settings({ DODO_PAYMENTS_ENVIRONMENT: "live_mode", BILLING_ALLOW_LIVE: "yes", DODO_PAYMENTS_API_KEY: LIVE_KEY });
  assert.equal(environment(), "live_mode");
  settings();
  assert.equal(realClient().baseURL, "https://test.dodopayments.com", "the official client talks to the test address");
});

// ---- Who may buy ----
test("in test mode only the team and named testers may start a checkout", async () => {
  const no = await call("POST", "checkout", { plan: "pro", period: "monthly" }, bob);
  assert.equal(no.status, 422);
  assert.match(no.error, /Plus and Pro open soon/);
  assert.equal(dodo.asked.length, 0);
  assert.equal(t.billing.size, 0, "nothing was written");
  assert.deepEqual([(await call("GET", "shop", null, bob)).open, (await call("GET", "shop")).open], [false, true]);
  settings({ BILLING_TESTERS: `someone-else-1, ${BOB}` });
  assert.equal((await call("POST", "checkout", { plan: "pro", period: "monthly" }, bob)).status, 200);
  for (const groups of [["admin"], "[owner support]"]) assert.equal(mayBuy({ sub: "x", "cognito:groups": groups }), true);
  for (const groups of [["moderator"], ["owners"], undefined]) assert.equal(mayBuy({ sub: "x", "cognito:groups": groups }), false);
});

test("every route needs the app's sign-in", async () => {
  for (const [m, r] of [["GET", "shop"], ["POST", "checkout"], ["POST", "check"], ["POST", "portal"]]) for (const bad of [null, "x.y.z", token({ aud: "other" }), token({ exp: 1 })]) assert.equal((await call(m, r, m === "POST" ? {} : null, bad)).status, 401);
  assert.equal((await call("GET", "checkout")).status, 400);
  assert.equal((await call("POST", "nothing", {})).status, 400);
});

// ---- Checkout ----
test("a checkout is made on the server: our product, our return address, and only an opaque id", async () => {
  const r = await call("POST", "checkout", { plan: "pro", period: "yearly", product_id: "pdt_cheaper", amount: 1, return_url: "https://evil.example", account: BOB });
  assert.equal(r.status, 200);
  assert.match(r.url, /^https:\/\/test\.checkout\.dodopayments\.com\//);
  const sent = dodo.asked[0];
  assert.equal(sent.auth, `Bearer ${TEST_KEY}`);
  assert.deepEqual(sent.body.product_cart, [{ product_id: YEARLY, quantity: 1 }]);
  assert.deepEqual(sent.body.metadata, { account: ADA });
  assert.deepEqual(sent.body.customer, { email: "ada@example.com" });
  assert.ok(sent.body.return_url.startsWith("https://app.flexmywork.com/") && sent.body.cancel_url.startsWith("https://app.flexmywork.com/"));
  assert.ok(!sent.body.confirm, "no payment is made here");
  assert.ok(!r.text.includes(ADA));
  assert.equal(plan().plan, "free", "opening a checkout gives nothing");
  assert.equal((await call("POST", "checkout", { plan: "pro", period: "weekly" })).status, 422);
  settings({ DODO_PAYMENTS_PRODUCT_ID_YEARLY: undefined });
  assert.equal((await call("POST", "checkout", { plan: "pro", period: "yearly" })).status, 422);
  assert.ok(!(await call("GET", "shop")).sold.some((x) => x.plan === "pro" && x.period === "yearly"));
  assert.equal((await call("POST", "checkout", { plan: "pro", period: "monthly" }, token({ email_verified: false }))).status, 422);
});

test("one open checkout is used again for a few minutes, two presses at once make one, another choice closes the first", async () => {
  const [a, b] = await Promise.all([call("POST", "checkout", { plan: "pro", period: "monthly" }), call("POST", "checkout", { plan: "pro", period: "monthly" })]);
  const c = await call("POST", "checkout", { plan: "pro", period: "monthly" });
  assert.equal(a.url, b.url); assert.equal(a.url, c.url);
  assert.equal(dodo.state.sessions.size, 1);
  const d = await call("POST", "checkout", { plan: "pro", period: "yearly" });
  assert.notEqual(d.url, a.url);
  assert.equal(dodo.state.sessions.get("cks_" + a.url.split("_").at(-1)).expired, true, "the first page cannot be paid as well");
  // a payment was started on the page: Dodo's page works once, so a fresh one is made
  const s = [...dodo.state.sessions.values()].at(-1); s.payment_id = "pay_x"; s.payment_status = "failed";
  assert.notEqual((await call("POST", "checkout", { plan: "pro", period: "yearly" })).url, d.url);
  // an old one is not used again
  const row = t.row(ADA, "ASKED"); row.keyAt -= 11 * 60000;
  const n = dodo.state.sessions.size;
  await call("POST", "checkout", { plan: "pro", period: "yearly" });
  assert.equal(dodo.state.sessions.size, n + 1);
});

test("tries are counted, and somebody who has Pro is not sold it twice", async () => {
  for (let i = 0; i < 20; i += 1) assert.equal((await call("POST", "checkout", { plan: "pro", period: "monthly" })).status, 200);
  assert.equal((await call("POST", "checkout", { plan: "pro", period: "monthly" })).status, 429);
  t.billing.clear();
  await paid();
  assert.match((await call("POST", "checkout", { plan: "pro", period: "yearly" })).error, /already have a subscription/);
  t.billing.set(`USER#${ADA}|PLAN`, { pk: `USER#${ADA}`, sk: "PLAN", plan: "premium", by: "owner", state: "active" });
  assert.match((await call("POST", "checkout", { plan: "pro", period: "yearly" })).error, /gave it to you/);
});

test("Dodo down, or a strange address, is a plain sentence and gives nothing", async () => {
  dodo.state.pages = "https://dodopayments.com.evil.example";
  try { await logged(async () => assert.equal((await call("POST", "checkout", { plan: "pro", period: "monthly" })).status, 500)); } finally { delete dodo.state.pages; }
  const down = caller(makeHandler({ dodo: dodo.client({ baseURL: "http://127.0.0.1:9" }), db: t.db, jwks }));
  const lines = await logged(async () => { const r = await down.call("POST", "checkout", { plan: "pro", period: "monthly" }); assert.deepEqual([r.status, r.error], [500, "That did not work. Try again."]); });
  assert.ok(!/11111111|ada@|made-up/.test(lines.join()), "no id, address or key in the log");
});

// ---- The webhook's door ----
test("the webhook answers only what came through CloudFront, and that way in serves nothing else", async () => {
  const w = signed("subscription.active", subscription());
  for (const edge of [null, "wrong", EDGE + "x"]) assert.equal((await hook(w, { edge })).status, 401);
  assert.equal((await hook(w, { alias: false, edge: null })).status, 401, "not by the signed way without the header either");
  assert.equal((await hook(w, { route: "checkout" })).status, 400);
  assert.equal((await hook(w, { route: "shop", method: "GET" })).status, 400);
  assert.equal((await hook(w, { method: "GET" })).status, 405);
  settings({ EDGE_SECRET: undefined });
  assert.equal((await hook(w, { edge: "" })).status, 401, "with no secret set the door stays shut");
  assert.equal(t.billing.size, 0);
});

test("only a good and fresh signature is read", async () => {
  await call("POST", "checkout", { plan: "pro", period: "monthly" });
  const before = t.billing.size, body = subscription();
  const cases = {
    "another key": signed("subscription.active", body, { key: `whsec_${Buffer.from("another made up signing key").toString("base64")}` }),
    "too old": signed("subscription.active", body, { sentAt: Date.now() - 6 * 60000 }),
    "from the future": signed("subscription.active", body, { sentAt: Date.now() + 6 * 60000 }),
    "changed after": (() => { const w = signed("subscription.active", body); return { ...w, raw: w.raw.replace(ADA, BOB) }; })(),
    "another id": (() => { const w = signed("subscription.active", body); return { ...w, headers: { ...w.headers, "webhook-id": "msg_other" } }; })(),
    "no signature": (() => { const w = signed("subscription.active", body); const { "webhook-signature": _s, ...headers } = w.headers; return { ...w, headers }; })(),
    "not json, not signed": { raw: "{", headers: { "webhook-id": "msg_1", "webhook-timestamp": String(Math.floor(Date.now() / 1000)), "webhook-signature": "v1,AAAA" } },
  };
  for (const [name, w] of Object.entries(cases)) await logged(async () => assert.equal((await hook(w)).status, 401, name));
  assert.equal(t.billing.size, before, "nothing was written");
  assert.equal(plan().plan, "free");
  assert.equal((await hook(signed("subscription.active", body), { base64: true })).status, 200, "the same bytes when AWS wraps them");
  assert.equal(plan().plan, "pro");
  settings({ DODO_PAYMENTS_WEBHOOK_KEY: undefined });
  const bare = caller(makeHandler({ dodo: dodo.client({ webhookKey: null }), db: t.db, jwks }));
  await logged(async () => assert.equal((await bare.hook(signed("subscription.active", body))).status, 500));
});

test("a webhook that comes twice is done once, and one that failed is done again", async () => {
  await call("POST", "checkout", { plan: "pro", period: "monthly" });
  const w = signed("subscription.active", subscription(), { id: "msg_same" });
  let fail = true;
  t.trouble.next = (kind, i) => (fail && kind === "PutCommand" && String(i.Item.sk).startsWith("SUB#") ? "ProvisionedThroughputExceededException" : null);
  const lines = await logged(async () => assert.equal((await hook(w)).status, 500, "Dodo tries again"));
  assert.ok(lines.some((l) => l.includes("subscription.active")) && !/11111111|sub_1|ada@/.test(lines.join()));
  fail = false;
  assert.equal((await hook(w)).status, 200);
  assert.equal(plan().plan, "pro");
  const rev = t.row(ADA, "PLAN").rev;
  assert.equal((await hook(w)).status, 200);
  assert.equal(t.row(ADA, "PLAN").rev, rev, "nothing was done the second time");
  const e = t.billing.get("EVENT#msg_same|EVENT");
  assert.ok(e.step === "done" && e.expiresAt > Date.now() / 1000);
  assert.ok(!JSON.stringify(e).includes("ada"), "only the id is kept");
  // being worked on right now by another call
  t.billing.set("EVENT#msg_busy|EVENT", { pk: "EVENT#msg_busy", sk: "EVENT", step: "working", at: Date.now() });
  assert.equal((await hook(signed("subscription.active", subscription(), { id: "msg_busy" }))).status, 500);
  t.billing.get("EVENT#msg_busy|EVENT").at -= 61000;
  assert.equal((await hook(signed("subscription.active", subscription(), { id: "msg_busy" }))).status, 200, "one that died is taken over");
});

test("an unknown product, a stranger, and somebody who never opened a checkout get nothing", async () => {
  // Every product has a public payment link that takes any metadata: Bob pays there with a test card
  await logged(async () => assert.equal((await hook(signed("subscription.active", subscription({ metadata: { account: BOB } })))).status, 200, "nothing to try again"));
  assert.equal(plan(BOB).plan, "free");
  assert.equal(t.row(BOB, "PLAN"), undefined);
  await call("POST", "checkout", { plan: "pro", period: "monthly" });
  for (const over of [{ product_id: "pdt_something_else" }, { metadata: {} }, { metadata: { account: "a#b" } }, { status: "dancing" }]) await logged(async () => assert.equal((await hook(signed("subscription.active", subscription(over)))).status, 200));
  assert.equal(plan().plan, "free");
  await logged(async () => { for (const type of ["customer.created", "checkout_session.expired", "subscription", "<b>"]) assert.equal((await hook(signed(type, {}))).status, 200); });
});

// ---- What each event does ----
test("paid: Pro at once, with the day it renews, and the console's copy", async () => {
  await paid();
  const p = plan();
  assert.deepEqual([p.plan, p.by, p.state, p.period, p.renews, p.canManage], ["pro", "dodo", "active", "monthly", true, true]);
  assert.ok(Math.abs(Date.parse(p.periodEnd) - Date.now() - 30 * DAY) < 60000);
  assert.deepEqual([t.people.get("ada@example.com").plan, t.people.get("ada@example.com").planBy, t.people.get("ada@example.com").status], ["premium", "dodo", "active"]);
  const r = await call("GET", "shop");
  assert.equal(r.plan.plan, "pro");
  assert.ok(!/cus_1|sub_1|ada@|11111111/.test(r.text), "no ids in the answer");
});

test("a payment alone never gives Pro, and a failed first payment says so", async () => {
  await call("POST", "checkout", { plan: "pro", period: "monthly" });
  await hook(signed("payment.succeeded", payment()));
  assert.equal(plan().plan, "free");
  t.billing.clear(); await call("POST", "checkout", { plan: "pro", period: "monthly" });
  await hook(signed("payment.failed", payment({ status: "failed" })));
  await hook(signed("subscription.failed", subscription({ status: "failed" })));
  assert.deepEqual([plan().plan, plan().state], ["free", "failed"]);
  assert.equal(t.row(ADA, "ASKED").payment.state, "failed");
});

test("renewed: the end moves on; a late renewal keeps Pro for a few days", async () => {
  await paid();
  await hook(signed("subscription.renewed", subscription({ next_billing_date: iso(NOW + 60 * DAY) })));
  assert.ok(Date.parse(plan().periodEnd) > NOW + 59 * DAY);
  const row = t.row(ADA, "PLAN");
  assert.equal(planOf(row, NOW + 64 * DAY).plan, "pro", "a bank in India may take three days to report");
  assert.equal(planOf(row, NOW + 66 * DAY).plan, "free", "and when we hear nothing at all it ends by itself");
});

test("a failed renewal: a few days of grace from the first failure, then free; paying again brings it back", async () => {
  await paid();
  await hook(signed("payment.failed", payment({ payment_id: "pay_2", status: "failed" }), { at: NOW }));
  await hook(signed("subscription.on_hold", subscription({ status: "on_hold", next_billing_date: iso(NOW + 60 * DAY) }), { at: NOW + 1000 }));
  let row = t.row(ADA, "PLAN");
  assert.deepEqual([planOf(row, NOW + 2 * DAY).plan, planOf(row, NOW + 2 * DAY).state], ["pro", "late"]);
  assert.equal(planOf(row, NOW + 6 * DAY).plan, "free");
  await hook(signed("subscription.updated", subscription({ status: "on_hold" }), { at: NOW + 3 * DAY }));
  assert.equal(planOf(t.row(ADA, "PLAN"), NOW + 6 * DAY).plan, "free", "more news about the same failure does not add days");
  await hook(signed("subscription.active", subscription({ next_billing_date: iso(NOW + 36 * DAY) }), { at: NOW + 6 * DAY }));
  row = t.row(ADA, "PLAN");
  assert.deepEqual([planOf(row, NOW + 7 * DAY).plan, planOf(row, NOW + 7 * DAY).state], ["pro", "active"]);
});

test("past due: Dodo's own grace, when it is longer than ours", async () => {
  await paid();
  await hook(signed("subscription.past_due", subscription({ status: "past_due", past_due_ends_at: iso(NOW + 10 * DAY) }), { at: NOW }));
  assert.equal(planOf(t.row(ADA, "PLAN"), NOW + 9 * DAY).plan, "pro");
  await hook(signed("subscription.on_hold", subscription({ status: "on_hold" }), { at: NOW + 10 * DAY }));
  assert.equal(planOf(t.row(ADA, "PLAN"), NOW + 10 * DAY + 1).plan, "free", "the grace was used up: on hold does not start another");
});

test("cancelled: Pro to the end of the paid time, at once or at the next date", async () => {
  await paid();
  await hook(signed("subscription.updated", subscription({ cancel_at_next_billing_date: true }), { at: NOW }));
  assert.deepEqual([plan().plan, plan().state, plan().renews, plan().charging], ["pro", "cancelling", false, false]);
  assert.equal(planOf(t.row(ADA, "PLAN"), NOW + 31 * DAY).plan, "free", "and not a day more");
  await hook(signed("subscription.reactivated", subscription(), { at: NOW + 1 }));
  assert.equal(plan().state, "active");
  await hook(signed("subscription.cancelled", subscription({ status: "cancelled", next_billing_date: iso(NOW + 60 * DAY) }), { at: NOW + 2 }));
  assert.deepEqual([plan().plan, plan().state, plan().renews], ["pro", "cancelled", false]);
  assert.equal(planOf(t.row(ADA, "PLAN"), NOW + 31 * DAY).plan, "free", "the paid time is what we last heard while it ran");
  assert.equal((await call("POST", "checkout", { plan: "pro", period: "monthly" })).status, 200, "they may subscribe again");
});

test("cancelled while a payment was failing: the grace, not the paid month", async () => {
  await paid();
  await hook(signed("subscription.on_hold", subscription({ status: "on_hold" }), { at: NOW + 30 * DAY }));
  await hook(signed("subscription.cancelled", subscription({ status: "cancelled" }), { at: NOW + 31 * DAY }));
  assert.equal(planOf(t.row(ADA, "PLAN"), NOW + 36 * DAY).plan, "free");
});

test("expired, paused and resumed, changed to yearly", async () => {
  await paid();
  await hook(signed("subscription.plan_changed", subscription({ product_id: YEARLY, next_billing_date: iso(NOW + 365 * DAY) }), { at: NOW }));
  assert.deepEqual([plan().period, plan().plan], ["yearly", "pro"]);
  await hook(signed("subscription.paused", subscription({ status: "paused", product_id: YEARLY }), { at: NOW + 1 }));
  assert.deepEqual([plan().plan, plan().state], ["free", "paused"]);
  assert.equal(t.people.get("ada@example.com").plan, "free");
  await hook(signed("subscription.unpaused", subscription({ product_id: YEARLY }), { at: NOW + 2 }));
  assert.equal(plan().plan, "pro");
  await hook(signed("subscription.expired", subscription({ status: "expired", product_id: YEARLY }), { at: NOW + 3 }));
  assert.deepEqual([plan().plan, plan().state, plan().charging], ["free", "expired", false]);
  assert.ok(t.row(ADA, "PLAN").expiresAt > (NOW + 399 * DAY) / 1000 && t.row(ADA, "SUB#sub_1").expiresAt, "what has ended cleans itself up");
});

test("out of order: older news never undoes newer", async () => {
  await call("POST", "checkout", { plan: "pro", period: "monthly" });
  await hook(signed("subscription.expired", subscription({ status: "expired" }), { at: NOW + 5000 }));
  await hook(signed("subscription.active", subscription(), { at: NOW }));
  assert.equal(plan().plan, "free");
  await hook(signed("subscription.active", subscription({ next_billing_date: iso(NOW + 30 * DAY) }), { at: NOW + 6000 }));
  await hook(signed("subscription.on_hold", subscription({ status: "on_hold" }), { at: NOW + 5500 }));
  assert.deepEqual([plan().plan, plan().state], ["pro", "active"]);
  // the subscription's news before its payment's
  t.billing.clear(); await call("POST", "checkout", { plan: "pro", period: "monthly" });
  await hook(signed("subscription.active", subscription(), { at: NOW + 10 }));
  await hook(signed("payment.succeeded", payment(), { at: NOW }));
  assert.equal(plan().plan, "pro");
  assert.equal(t.row(ADA, "SUB#sub_1").paymentId, "pay_1");
});

test("a full refund of the newest payment ends Pro; a partial one, or an older one, does not", async () => {
  await paid();
  dodo.state.payments.set("pay_1", payment()); dodo.state.payments.set("pay_0", payment({ payment_id: "pay_0" }));
  await hook(signed("refund.succeeded", { payment_id: "pay_1", is_partial: true, status: "succeeded" }));
  await hook(signed("refund.failed", { payment_id: "pay_1", is_partial: false, status: "failed" }));
  await hook(signed("refund.succeeded", { payment_id: "pay_0", is_partial: false, status: "succeeded" }));
  assert.equal(plan().plan, "pro");
  await hook(signed("refund.succeeded", { payment_id: "pay_1", is_partial: false, status: "succeeded" }));
  assert.deepEqual([plan().plan, plan().state], ["free", "refunded"]);
  await hook(signed("subscription.updated", subscription()));
  assert.equal(plan().plan, "free", "other news of the subscription does not bring it back");
  await hook(signed("payment.succeeded", payment({ payment_id: "pay_2" }), { at: Date.now() + 1000 }));
  assert.equal(plan().plan, "pro", "the next payment does");
  // Dodo cannot be asked: try again later
  await logged(async () => assert.equal((await hook(signed("refund.succeeded", { payment_id: "pay_unknown", is_partial: false }))).status, 500));
});

test("a dispute ends Pro while it is open, winning it brings Pro back, losing it does not", async () => {
  await paid();
  dodo.state.payments.set("pay_1", payment({ metadata: {} })); dodo.state.subscriptions.set("sub_1", subscription());
  const d = { dispute_id: "dp_1", payment_id: "pay_1" }, at = Date.now();
  await hook(signed("dispute.opened", d, { at }));
  assert.deepEqual([plan().plan, plan().state], ["free", "disputed"]);
  await hook(signed("dispute.won", d, { at: at + 2000 }));
  assert.equal(plan().plan, "pro");
  await hook(signed("dispute.challenged", d, { at: at + 1000 }));
  assert.equal(plan().plan, "pro", "older news");
  for (const [type, want] of [["dispute.lost", "free"], ["dispute.cancelled", "pro"], ["dispute.accepted", "free"], ["dispute.cancelled", "pro"], ["dispute.expired", "free"]]) { await hook(signed(type, d, { at: Date.now() + 5000 + (n += 1000) })); assert.equal(plan().plan, want, type); }
});
let n = 0;

test("two subscriptions: Pro while either counts, and the end of the old one does not touch the new one", async () => {
  await paid();
  await hook(signed("subscription.cancelled", subscription({ status: "cancelled" }), { at: NOW }));
  await call("POST", "checkout", { plan: "pro", period: "yearly" });
  await hook(signed("subscription.active", subscription({ subscription_id: "sub_2", product_id: YEARLY, next_billing_date: iso(NOW + 365 * DAY) }), { at: NOW + 1 }));
  await hook(signed("subscription.expired", subscription({ status: "expired" }), { at: NOW + 2 }));
  assert.deepEqual([plan().plan, plan().period, plan().renews], ["pro", "yearly", true]);
});

// ---- What the owner gives ----
test("a given plan survives late news of an old subscription, and a real new one takes its place", async () => {
  await paid();
  await hook(signed("subscription.expired", subscription({ status: "expired" }), { at: NOW }));
  // as services/admin/src/plan.mjs writes it
  Object.assign(t.row(ADA, "PLAN"), { plan: "premium", state: "active", by: "owner", updatedAt: "2026-12-26T00:00:00.000Z" }); delete t.row(ADA, "PLAN").periodEnd; delete t.row(ADA, "PLAN").expiresAt;
  assert.deepEqual([plan().plan, plan().by, plan().state], ["pro", "owner", "given"]);
  for (const [type, status] of [["subscription.expired", "expired"], ["subscription.cancelled", "cancelled"], ["subscription.on_hold", "failed"]]) await hook(signed(type, subscription({ status, next_billing_date: iso(NOW - DAY) }), { at: NOW + (n += 10) }));
  assert.deepEqual([plan().plan, plan().by], ["pro", "owner"]);
  assert.equal(t.people.get("ada@example.com").planBy, "owner");
  assert.equal(t.row(ADA, "PLAN").expiresAt, undefined);
  await hook(signed("subscription.active", subscription({ subscription_id: "sub_9" }), { at: NOW + 100000 }));
  assert.deepEqual([plan().plan, plan().by, t.people.get("ada@example.com").planBy], ["pro", "dodo", "dodo"]);
});

test("the console and a webhook at the same moment: neither undoes the other", async () => {
  await paid();
  let once = true;
  t.trouble.next = (kind, i) => { if (once && kind === "PutCommand" && i.Item.sk === "PLAN") { once = false; Object.assign(t.row(ADA, "PLAN"), { by: "owner", plan: "premium", state: "active", updatedAt: "2026-12-26T01:00:00.000Z" }); } return null; };
  await hook(signed("subscription.expired", subscription({ status: "expired" }), { at: Date.now() }));
  assert.deepEqual([plan().plan, plan().by], ["pro", "owner"], "it read again and saw the owner's choice");
});

test("a test payment does not count once we are live", async () => {
  await paid();
  assert.equal(planOf(t.row(ADA, "PLAN"), Date.now(), "live_mode").plan, "free");
  settings({ DODO_PAYMENTS_ENVIRONMENT: "live_mode", BILLING_ALLOW_LIVE: "yes", DODO_PAYMENTS_API_KEY: LIVE_KEY });
  const r = await call("GET", "shop", null, bob);
  assert.deepEqual([r.mode, r.open], ["live", true]);
  assert.equal((await call("GET", "shop")).plan.plan, "free");
});

// ---- Coming back ----
test("the return page gives nothing by itself; asking Dodo about our own session does", async () => {
  await call("POST", "checkout", { plan: "pro", period: "monthly" });
  let r = await call("POST", "check", { subscription_id: "sub_of_somebody", status: "active" });
  assert.deepEqual([r.plan.plan, r.payment], ["free", "none"]);
  const s = [...dodo.state.sessions.values()][0];
  s.payment_id = "pay_1"; s.payment_status = "processing";
  dodo.state.payments.set("pay_1", payment({ status: "processing" })); dodo.state.subscriptions.set("sub_1", subscription({ status: "pending" }));
  r = await call("POST", "check", {});
  assert.deepEqual([r.plan.plan, r.payment], ["free", "processing"]);
  s.payment_status = "failed";
  assert.equal((await call("POST", "check", {})).payment, "failed");
  s.payment_status = "succeeded"; dodo.state.subscriptions.set("sub_1", subscription({ metadata: {} }));
  r = await call("POST", "check", {});
  assert.deepEqual([r.plan.plan, r.payment], ["pro", "succeeded"], "before any webhook, and without trusting the metadata");
  const n = dodo.asked.length;
  await call("POST", "check", {});
  assert.equal(dodo.asked.length, n, "once Pro, Dodo is not asked again");
});

test("the portal is for the person's own customer, and only when there is one", async () => {
  assert.equal((await call("POST", "portal", {})).status, 422);
  await paid();
  const r = await call("POST", "portal", { customer_id: "cus_other" });
  assert.match(r.url, /^https:\/\/test\.customer\.dodopayments\.com\//);
  assert.equal(dodo.asked.at(-1).path, "/customers/cus_1/customer-portal/session");
  assert.equal((await call("POST", "portal", {}, bob)).status, 422);
});

test("no secret is in the source, and the webhook key is made up", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  assert.ok(SIGNING.startsWith("whsec_") && MONTHLY.includes("made_up"));
  for (const f of readdirSync(new URL("../src/", import.meta.url))) assert.ok(!/dodo_(test|live)_[A-Za-z0-9]|whsec_[A-Za-z0-9]/.test(readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")), f);
});

// ---- Three plans, and moving between them ----
/** Ada pays for a plan, and Dodo knows the subscription too. */
async function onPlan(product, over = {}) {
  dodo.state.slow = false; dodo.state.decline = 0;
  const s = subscription({ product_id: product, ...over });
  dodo.state.subscriptions.set("sub_1", s);
  await call("POST", "checkout", { plan: "plus", period: "monthly" });
  await hook(signed("subscription.active", s, { at: Date.now() - 60000 }));
  dodo.asked.length = 0;
  return s;
}
const changes = () => dodo.asked.filter((a) => a.method === "POST" && a.path.endsWith("/change-plan"));

test("four products, each its own plan and period; Plus is Plus, and the console's copy says so", async () => {
  for (const [p, want] of [[PLUS, "plus monthly"], [PLUS_YEARLY, "plus yearly"], [MONTHLY, "pro monthly"], [YEARLY, "pro yearly"]]) {
    t.billing.clear(); await onPlan(p);
    assert.equal(`${plan().plan} ${plan().period}`, want);
    assert.equal(t.people.get("ada@example.com").plan, want.startsWith("plus") ? "plus" : "premium");
  }
  for (const body of [{ period: "monthly" }, { plan: "free", period: "monthly" }, { plan: "gold", period: "monthly" }, { plan: "plus", period: "weekly" }]) assert.equal((await call("POST", "checkout", body)).status, 422);
  settings({ DODO_PAYMENTS_PRODUCT_ID_PLUS: undefined });
  t.billing.clear(); assert.match((await call("POST", "checkout", { plan: "plus", period: "monthly" })).error, /not open yet/);
  assert.deepEqual((await call("GET", "shop")).sold.map((x) => `${x.plan} ${x.period}`), ["pro monthly", "pro yearly", "plus yearly"]);
});

test("up: first what it costs, then a yes, and the larger plan starts at once", async () => {
  await onPlan(PLUS);
  const look = await call("POST", "change", { plan: "pro", period: "monthly" });
  assert.deepEqual([look.look.now, look.look.amount, look.look.currency], [true, 750, "USD"]);
  assert.deepEqual([changes().length, plan().plan], [0, "plus"], "looking changes nothing");
  assert.equal((await call("POST", "change", { plan: "pro", period: "monthly", sure: "true" })).look.now, true, "only a real yes counts");
  const done = await call("POST", "change", { plan: "pro", period: "monthly", sure: true });
  assert.deepEqual([done.status, done.plan.plan, done.plan.next], [200, "pro", null]);
  const { body } = changes()[0];
  assert.deepEqual([body.product_id, body.effective_at, body.proration_billing_mode, body.on_payment_failure], [MONTHLY, "immediately", "prorated_immediately", "prevent_change"]);
});

test("up, with a payment that takes its time or fails: the old plan stays until Dodo says otherwise", async () => {
  const s = await onPlan(PLUS); dodo.state.slow = true;
  const r = await call("POST", "change", { plan: "pro", period: "monthly", sure: true });
  assert.deepEqual([r.status, r.plan.plan, r.asked.now], [200, "plus", true]);
  await hook(signed("subscription.plan_changed", { ...s, product_id: MONTHLY }, { at: Date.now() + 1000 }));
  assert.equal(plan().plan, "pro");
  t.billing.clear(); await onPlan(PLUS); dodo.state.decline = 402;
  const no = await call("POST", "change", { plan: "pro", period: "monthly", sure: true });
  assert.deepEqual([no.status, plan().plan], [422, "plus"]); assert.match(no.error, /as it was/);
  dodo.state.decline = 0;
});

test("down: nothing changes until the paid time ends, it can be taken back, and then the smaller plan starts", async () => {
  const s = await onPlan(MONTHLY);
  const look = await call("POST", "change", { plan: "plus", period: "monthly" });
  assert.deepEqual([look.look.now, look.look.at], [false, plan().periodEnd]);
  let r = await call("POST", "change", { plan: "plus", period: "monthly", sure: true });
  assert.deepEqual([r.plan.plan, r.plan.next.plan, r.plan.next.period, r.plan.next.at], ["pro", "plus", "monthly", s.next_billing_date]);
  assert.deepEqual([changes()[0].body.effective_at, changes()[0].body.proration_billing_mode], ["next_billing_date", "full_immediately"]);
  r = await call("POST", "stay", {});
  assert.deepEqual([r.plan.plan, r.plan.next], ["pro", null]);
  assert.equal((await call("POST", "stay", {})).status, 422);
  await call("POST", "change", { plan: "plus", period: "monthly", sure: true });
  await hook(signed("subscription.plan_changed", { ...s, product_id: PLUS, scheduled_change: null, next_billing_date: iso(NOW + 60 * DAY) }, { at: Date.now() + 5000 }));
  assert.deepEqual([plan().plan, plan().next, t.people.get("ada@example.com").plan], ["plus", null, "plus"]);
});

test("the same plan: by the year starts now, by the month waits; a larger plan by the month starts now", async () => {
  for (const [from, to, now] of [[MONTHLY, ["pro", "yearly"], true], [YEARLY, ["pro", "monthly"], false], [PLUS_YEARLY, ["pro", "monthly"], true], [MONTHLY, ["plus", "yearly"], false]]) {
    t.billing.clear(); await onPlan(from);
    assert.equal((await call("POST", "change", { plan: to[0], period: to[1] })).look.now, now, `${from} to ${to}`);
  }
});

test("no change without a subscription in good order, for a stranger, or to the same plan", async () => {
  const go = (body = { plan: "pro", period: "monthly", sure: true }, who) => call("POST", "change", body, who);
  assert.match((await go()).error, /no subscription/);
  assert.equal((await go(undefined, bob)).status, 422);
  assert.equal((await go(undefined, null)).status, 401);
  const s = await onPlan(PLUS);
  assert.match((await go({ plan: "plus", period: "monthly", sure: true })).error, /plan you are on/);
  await hook(signed("subscription.updated", { ...s, cancel_at_next_billing_date: true }, { at: Date.now() - 100 }));
  assert.match((await go()).error, /set to end/);
  await hook(signed("subscription.on_hold", { ...s, status: "on_hold" }, { at: Date.now() - 50 }));
  assert.match((await go()).error, /did not go through/);
  t.billing.set(`USER#${ADA}|PLAN`, { pk: `USER#${ADA}`, sk: "PLAN", plan: "plus", by: "owner", state: "active" });
  assert.match((await go()).error, /no subscription/);
  assert.equal(changes().length, 0);
  assert.equal((await call("POST", "checkout", { plan: "pro", period: "monthly" })).status, 200, "a given Plus does not stand in the way of paying for Pro");
});

test("a row from before there were two plans is still Pro", async () => {
  await onPlan(MONTHLY);
  const row = t.row(ADA, "SUB#sub_1"); delete row.plan;
  await hook(signed("payment.succeeded", payment(), { at: Date.now() }));
  assert.equal(plan().plan, "pro");
});

test("a change right after paying is not taken for older news", async () => {
  const s = await onPlan(PLUS);
  await hook(signed("subscription.updated", s, { at: Date.now() }));
  assert.equal((await call("POST", "change", { plan: "pro", period: "monthly", sure: true })).plan.plan, "pro");
});
