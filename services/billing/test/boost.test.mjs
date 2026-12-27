// Boosts: what is asked of Dodo, what counts and what does not, and that a plan is never touched.
import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { ADA, BOB, BOOSTED, SIGNING, ada, bob, boostPayment, caller, jwks, logged, makeDodo, makeTables, settings, signed, token } from "./fake.mjs";
import { projects } from "../../app/test/projects-table.mjs";
import { makeHandler } from "../src/handler.mjs";
import { heardBoost } from "../src/boost.mjs";
import { boostProduct } from "../src/settings.mjs";
import { weekBefore, weekOf } from "../../app/src/boost-rules.mjs";

const dodo = await makeDodo();
after(() => dodo.stop());
const CARD = "0123456789abcdef", OTHER = "fedcba9876543210";
let t, call, hook;
const live = (id, owner = ADA) => projects.set(`LIVE|${id}`, { pk: "LIVE", sk: id, id, owner, name: "Tidy Shelf" });
beforeEach(() => {
  settings(); projects.clear(); live(CARD);
  for (const m of ["sessions", "payments", "subscriptions", "byKey"]) dodo.state[m].clear();
  dodo.asked.length = 0;
  t = makeTables();
  ({ call, hook } = caller(makeHandler({ dodo: dodo.client(), db: t.db, jwks })));
});
const ASK = { card: CARD, amount: 25, currency: "USD", agreed: true };
const sent = () => dodo.asked.filter((a) => a.method === "POST" && a.path === "/checkouts").map((a) => a.body);
const session = () => [...dodo.state.sessions.values()].at(-1);
const shelf = () => [...projects.values()].filter((r) => r.pk.startsWith("WEEK#"));
const mine = async (who = ada) => (await call("GET", "boosts", null, who)).boosts;
/** A boost that was started and paid at Dodo. Nobody told us yet. */
async function started(over = {}, pay = {}) {
  const r = await call("POST", "boost", { ...ASK, ...over });
  assert.equal(r.status, 200, r.error);
  const s = session(), p = boostPayment(s, pay);
  dodo.state.payments.set(p.payment_id, p); Object.assign(s, { payment_id: p.payment_id, payment_status: p.status });
  return p;
}
const told = (type, data, o) => hook(signed(type, data, o));

test("the checkout is made here: our product, the amount in US cents, our own address to come back to", async () => {
  const r = await call("POST", "boost", { ...ASK, product_id: "pdt_cheaper", cents: 1, return_url: "https://evil.example", account: BOB });
  assert.match(r.url, /^https:\/\/test\.checkout\.dodopayments\.com\//);
  const [b] = sent();
  assert.deepEqual(b.product_cart, [{ product_id: BOOSTED, quantity: 1, amount: 2500 }]);
  assert.deepEqual(Object.keys(b.metadata).sort(), ["account", "boost"]);
  assert.equal(b.metadata.account, ADA);
  assert.deepEqual([b.return_url, b.cancel_url], ["https://app.flexmywork.com/boost?back=checkout", "https://app.flexmywork.com/boost?back=cancelled"]);
  assert.equal(b.feature_flags.allow_discount_code, false);
  await call("POST", "boost", { ...ASK, amount: 99, currency: "INR" });
  assert.deepEqual([sent()[1].product_cart[0].amount, sent()[1].billing_currency], [110, "INR"], "rupees at our one rate, asked for in US cents");
});

test("amounts we do not take are refused before Dodo hears of them", async () => {
  for (const over of [{ amount: 1 }, { amount: 501 }, { amount: 2.5 }, { amount: "25" }, { amount: -25 }, { amount: null }, { amount: 1e9 }, { amount: 98, currency: "INR" }, { amount: 45001, currency: "INR" }, { currency: "EUR" }, { currency: "usd" }, { currency: undefined }, { agreed: false }, { agreed: "yes" }]) assert.equal((await call("POST", "boost", { ...ASK, ...over })).status, 422, JSON.stringify(over));
  assert.equal(dodo.asked.length, 0); assert.equal(shelf().length, 0);
});

test("only a project that is on the board, and only by its owner", async () => {
  live(OTHER, BOB);
  for (const card of [OTHER, "aaaaaaaaaaaaaaaa", "LIVE", "", null, { pk: 1 }]) { const r = await call("POST", "boost", { ...ASK, card }); assert.equal(r.status, 422); assert.match(r.error, /not on the board/); }
  projects.set("CHECK|aaaaaaaaaaaaaaaa", { pk: "CHECK", sk: "aaaaaaaaaaaaaaaa", owner: ADA, state: "waiting" });
  assert.equal((await call("POST", "boost", { ...ASK, card: "aaaaaaaaaaaaaaaa" })).status, 422, "waiting is not on the board");
  projects.clear();
  assert.equal((await call("POST", "boost", ASK)).status, 422);
  assert.equal(dodo.asked.length, 0);
});

test("without a product, a key or the right person boosting is simply not open", async () => {
  settings({ DODO_PAYMENTS_PRODUCT_ID_BOOST: undefined });
  assert.deepEqual([(await call("GET", "boosts")).open, (await call("POST", "boost", ASK)).code], [false, "off"]);
  assert.equal((await call("GET", "shop")).open, true, "plans go on");
  settings({ DODO_PAYMENTS_PRODUCT_ID_BOOST: "pdt_monthly_made_up" });
  assert.equal(boostProduct(), "", "a product that gives a plan is never sold as a boost");
  settings({ DODO_PAYMENTS_API_KEY: undefined });
  assert.equal((await call("GET", "boosts")).open, false);
  settings();
  live(OTHER, BOB);
  const no = await call("POST", "boost", { ...ASK, card: OTHER }, bob);
  assert.match(no.error, /Payments are being tested/);
  assert.equal((await call("GET", "boosts", null, bob)).open, false);
  assert.equal((await call("POST", "boost", ASK, token({ email_verified: false }))).status, 422);
  for (const [m, r] of [["GET", "boosts"], ["POST", "boost"], ["POST", "boost-check"]]) assert.equal((await call(m, r, m === "POST" ? {} : null, null)).status, 401);
  assert.equal(dodo.asked.length, 0);
});

test("paid: it counts once we hear it from Dodo, never from the return address, and tax on top does not count", async () => {
  const p = await started();
  assert.deepEqual([shelf().length, (await mine()).length], [0, 0], "opening the page back says nothing");
  assert.equal((await told("payment.succeeded", p)).status, 200);
  assert.deepEqual(shelf().map((r) => [r.pk, r.project, r.cents, r.env]), [[`WEEK#${weekOf()}`, CARD, 2500, "test_mode"]]);
  assert.ok(!JSON.stringify(shelf()).includes(ADA), "the board does not say who paid");
  const [b] = await mine();
  assert.deepEqual([b.state, b.amount, b.currency, b.counted, b.test], ["paid", 25, "USD", 2500, true]);
  assert.equal(t.row(ADA, "PLAN"), undefined, "a boost gives no plan");
  assert.equal(t.row(ADA, "ASKED"), undefined);
});

test("or when the person comes back and we ask", async () => {
  await started();
  const r = await call("POST", "boost-check", { state: "paid", boost: "made up" });
  assert.deepEqual([r.payment, r.boost.counted], ["succeeded", 2500]);
  assert.equal((await call("POST", "boost-check", {}, bob)).payment, "none");
});

test("the same webhook twice, and the webhook with the check, count once", async () => {
  const p = await started(), w = signed("payment.succeeded", p);
  await Promise.all([hook(w), hook(w), told("payment.succeeded", p), call("POST", "boost-check", {})]);
  await hook(w); await told("payment.succeeded", p);
  assert.deepEqual(shelf().map((r) => r.cents), [2500]);
});

test("two boosts add up as two lines", async () => {
  await told("payment.succeeded", await started()); await told("payment.succeeded", await started({ amount: 10 }));
  assert.deepEqual(shelf().map((r) => r.cents).sort(), [1000, 2500]);
  assert.equal((await mine()).length, 2);
});

test("a webhook that is forged, old or signed with another key does nothing", async () => {
  const p = await started(), good = signed("payment.succeeded", p);
  await logged(async () => {
    assert.equal((await hook({ raw: good.raw.replace("2950", "9950"), headers: good.headers })).status, 401);
    assert.equal((await hook(signed("payment.succeeded", p, { key: `whsec_${Buffer.from("somebody else's secret!!").toString("base64")}` }))).status, 401);
    assert.equal((await hook(signed("payment.succeeded", p, { sentAt: Date.now() - 3600000 }))).status, 401);
    assert.equal((await hook({ raw: good.raw, headers: {} })).status, 401);
    assert.equal((await hook(good, { edge: null })).status, 401);
  });
  assert.equal(shelf().length, 0);
  assert.ok(SIGNING);
});

test("what a webhook says is not believed: the payment is read again at Dodo", async () => {
  const p = await started();
  Object.assign(p, { status: "failed" });
  await told("payment.succeeded", { ...p, status: "succeeded", total_amount: 9999999 });
  assert.equal(shelf().length, 0); assert.equal((await mine())[0].state, "failed");
});

test("a payment through somebody else's link, with our words copied into it, never counts", async () => {
  const p = await started();
  const lines = await logged(async () => {
    for (const [n, over] of [{ checkout_session_id: "cks_other" }, { checkout_session_id: null }, { product_cart: [{ product_id: "pdt_cheaper" }] }, { metadata: { account: BOB, boost: p.metadata.boost } }, { metadata: { account: ADA, boost: "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b" } }, { metadata: { account: ADA, boost: "PLAN" } }].entries()) {
      const fake = { ...p, payment_id: `pay_x${n}`, ...over };
      dodo.state.payments.set(fake.payment_id, fake);
      assert.equal((await told("payment.succeeded", fake)).status, 200);
    }
  });
  assert.equal(shelf().length, 0);
  assert.ok(!lines.join().includes(ADA) && !lines.join().includes("pay_x"));
});

test("less paid than asked counts as less, and more never counts as more", async () => {
  await told("payment.succeeded", await started({}, { total_amount: 300, tax: 0 }));
  await told("payment.succeeded", await started({ amount: 10 }, { total_amount: 900000 }));
  await told("payment.succeeded", await started({ amount: 499, currency: "INR" }, { currency: "INR", total_amount: 56000 }));   // Dodo's own rate that day, tax on top
  await told("payment.succeeded", await started({ amount: 999, currency: "INR" }, { currency: "INR", total_amount: 100 }));
  assert.deepEqual(shelf().map((r) => r.cents).sort((a, b) => a - b), [1, 300, 554, 1000]);
});

test("money given back is taken off, in part or whole, whatever comes first and however often", async () => {
  const p = await started(), part = { refund_id: "ref_1", payment_id: p.payment_id, is_partial: true, amount: p.total_amount / 2, currency: "USD" };
  await told("refund.succeeded", part);   // before anything said it was paid
  assert.equal(shelf()[0].cents, 1250);
  await told("payment.succeeded", p); await told("refund.succeeded", part);
  assert.deepEqual([shelf()[0].cents, (await mine())[0].state], [1250, "part-refunded"]);
  p.refunds = [{ ...part, status: "succeeded" }, { refund_id: "ref_2", status: "succeeded", is_partial: false, amount: p.total_amount / 2 }];
  await told("refund.succeeded", { ...p.refunds[1], payment_id: p.payment_id });
  await told("payment.succeeded", p);
  assert.deepEqual([shelf()[0].cents, (await mine())[0].state], [0, "refunded"]);
});

test("a dispute takes the boost off while it lasts, and one we win puts it back", async () => {
  const p = await started(), d = { dispute_id: "dsp_1", payment_id: p.payment_id, amount: "29.50", currency: "USD" };
  await told("payment.succeeded", p);
  await told("dispute.opened", d);
  assert.deepEqual([shelf()[0].cents, (await mine())[0].state], [0, "disputed"]);
  p.disputes = [{ ...d, dispute_status: "dispute_won" }];
  await told("dispute.won", d);
  assert.deepEqual([shelf()[0].cents, (await mine())[0].state], [2500, "paid"]);
});

test("a boost stays in the week it was paid in, also when news of it comes later", () => {
  const sunday = Date.parse("2026-12-27T23:59:00Z"), row = { cents: 500, project: CARD, sessionId: "s", at: "x" }, p = { payment_id: "p", status: "succeeded", total_amount: 500, currency: "USD", refunds: [], disputes: [] };
  const paid = heardBoost(row, p, null, sunday);
  assert.equal(paid.week, "2026-12-21");
  const later = heardBoost(paid, { ...p, refunds: [{ refund_id: "r", status: "succeeded", is_partial: false }] }, null, sunday + 86400000);
  assert.deepEqual([later.week, later.counted, later.paidAt], ["2026-12-21", 0, paid.paidAt]);
  assert.equal(heardBoost(row, p, null, sunday + 60000).week, "2026-12-28");
  assert.equal(weekBefore("2026-12-28"), "2026-12-21");
  assert.deepEqual(heardBoost(paid, { ...p, payment_id: "another" }, null, sunday), paid, "one boost, one payment");
});

test("two presses give one page, another amount gives another, and one that was used is not given again", async () => {
  const [a, b] = await Promise.all([call("POST", "boost", ASK), call("POST", "boost", ASK)]);
  assert.equal(a.url, b.url);
  assert.equal((await call("POST", "boost", ASK)).url, a.url);
  const first = session(), c = await call("POST", "boost", { ...ASK, amount: 30 });
  assert.notEqual(c.url, a.url);
  assert.equal(first.expired, true, "the page before it cannot be paid as well");
  session().payment_id = "pay_1";
  assert.notEqual((await call("POST", "boost", { ...ASK, amount: 30 })).url, c.url);
});

test("a day has an end to it, and our side failing makes Dodo try again", async () => {
  const p = await started();
  t.trouble.next = (kind, i) => (kind === "PutCommand" && i.TableName === "flexmywork-projects" ? "InternalServerError" : null);
  const w = signed("payment.succeeded", p);
  await logged(async () => assert.equal((await hook(w)).status, 500));
  t.trouble.next = null;
  assert.equal((await hook(w)).status, 200);
  assert.equal(shelf()[0].cents, 2500, "written the second time, though our own row knew already");
  for (let i = 0; i < 19; i += 1) await call("POST", "boost", ASK);
  assert.equal((await call("POST", "boost", ASK)).status, 429);
});
