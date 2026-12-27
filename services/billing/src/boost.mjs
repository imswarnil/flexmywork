// Boosts: one payment, of an amount the person picks, that gives a project a place on the board of this week
// (docs/payments.md, "Boosts"). The rules and the numbers are services/app/src/boost-rules.mjs.
//
// The same rules as for a plan: the checkout is made here, for our own product; nothing in a request or in
// the address of a page is believed; a boost counts only after Dodo says so, in a verified webhook or when we
// ask. Every time something is heard, the payment is read again at Dodo and worked out from the start, so news
// that comes twice, late or out of order always ends the same. A boost never touches a plan.
//
//   USER#<account> / BOOST#<id>   one boost: what was asked, what was paid, what of it counts
//   USER#<account> / BOOSTING     the checkout that is open now
//   flexmywork-projects           WEEK#<monday> / <id>: the one line the board reads
import { randomUUID } from "node:crypto";
import { BOOST, centsOf, weekEnds, weekOf } from "../../app/src/boost-rules.mjs";
import { DODO_PAGES, Refused, emailOf } from "./kit.mjs";
import { boostProduct, mayBuy } from "./settings.mjs";

const BACK = "https://app.flexmywork.com/boost";   // fixed here, never taken from a request
const SAME_SESSION_MS = 10 * 60 * 1000, SESSION_MINUTES = 60, KEEP_DAYS = 400, UNPAID_DAYS = 60;
const PER_DAY = { boost: 20, "boost-check": 200 };
const CARD = /^[0-9a-f]{16}$/, BOOST_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const CLOSED = "Boosting is not open yet.";
const TESTING = "Boosting is not open yet. Payments are being tested, so nobody can boost a project.";
const inDays = (n) => Math.floor(Date.now() / 1000) + n * 86400;

/** A boost as the app gets it. Amounts are whole units of the currency that was picked; `counted` is US cents on the board. */
const wire = (r) => ({ id: r.sk.slice(6), card: r.project, name: r.name, amount: r.amount, currency: r.currency, cents: r.cents, counted: r.counted || 0, state: r.state, week: r.week || "", at: r.paidAt || r.at, test: r.env !== "live_mode", receipt: r.receipt || "" });

/** `GET boosts`: whether this person may boost, and what they paid so far. Dodo is not asked. */
export async function boosts({ store, env, who, sub }) {
  const open = !!boostProduct() && !!process.env.DODO_PAYMENTS_API_KEY, may = mayBuy(who);
  const rows = (await store.rows(sub, "BOOST#")).filter((r) => r.env === env && r.state !== "open");
  return { mode: env === "live_mode" ? "live" : "test", open: open && may, ...(open && may ? {} : { message: open ? TESTING : CLOSED }), rules: BOOST, week: weekOf(), ends: weekEnds(weekOf()),
    boosts: rows.sort((a, b) => ((a.paidAt || a.at) < (b.paidAt || b.at) ? 1 : -1)).slice(0, 200).map(wire) };
}

/** `POST boost` { card, amount, currency, agreed }: the payment page for one boost. */
export async function boost(ctx, body) {
  const { store, env, who, sub, pages } = ctx, product = boostProduct();
  if (!product) throw new Refused(CLOSED, 422, { code: "off" });
  if (!mayBuy(who)) throw new Refused(TESTING);
  const { amount, currency } = body, cents = centsOf(amount, currency);
  if (!cents) throw new Refused(currency === "INR" ? `Pick a whole amount from ₹${BOOST.inr.min} to ₹${BOOST.inr.max}.` : currency === "USD" ? `Pick a whole amount from US$${BOOST.usd.min} to US$${BOOST.usd.max}.` : "Pick US dollars or Indian rupees.");
  if (body.agreed !== true) throw new Refused("Tick the box first: the amount is shown on the board, and a boost that was shown is not paid back.");
  const card = typeof body.card === "string" && CARD.test(body.card) ? await store.card(body.card) : null;
  if (!card || card.owner !== sub) throw new Refused("This project is not on the board. We look at every project first; once it is there you can boost it.");
  const email = emailOf(who);
  if (!email) throw new Refused("Your sign-in has no confirmed email address, and the receipt needs one.");

  // One open checkout at a time, as for a plan: a second press for the same thing gets the same page.
  const dodo = ctx.dodo, open = (r) => r?.key && r.env === env && r.project === card.id && r.amount === amount && r.currency === currency && r.product === product && r.email === email && Date.now() - r.keyAt < SAME_SESSION_MS;
  const before = await store.get(sub, "BOOSTING");
  let reuse = open(before);
  if (reuse && before.sessionId) reuse = !(await dodo.checkoutSessions.retrieve(before.sessionId)).payment_id;
  if (!(await store.bump(sub, "boost", PER_DAY.boost))) throw new Refused("That is a lot of tries for one day. Come back tomorrow, or write to us.", 429);
  const now = await store.change(sub, "BOOSTING", (r) => (open(r) && (reuse || r.key !== before?.key) ? null
    : { env, email, project: card.id, amount, currency, product, boost: randomUUID(), key: randomUUID(), keyAt: Date.now(), expiresAt: inDays(UNPAID_DAYS) }));
  if (before?.sessionId && before.key !== now.key && before.env === env) await dodo.post(`/checkouts/${encodeURIComponent(before.sessionId)}/expire`).catch(() => {});
  // Our own note of what was asked, before anybody can pay: a payment that does not fit it never counts.
  await store.change(sub, `BOOST#${now.boost}`, (r) => (r ? null : { env, project: card.id, name: card.name, amount, currency, cents, product, state: "open", at: new Date().toISOString(), expiresAt: inDays(UNPAID_DAYS) }));
  // The product is priced in US dollars (Dodo takes no rupees as the base of a price that people pick), so the amount always goes there in US cents.
  const session = await dodo.checkoutSessions.create({
    product_cart: [{ product_id: product, quantity: 1, amount: cents }], customer: { email }, metadata: { account: sub, boost: now.boost }, billing_currency: currency,
    return_url: `${BACK}?back=checkout`, cancel_url: `${BACK}?back=cancelled`, session_expires_in_minutes: SESSION_MINUTES,
    feature_flags: { allow_customer_editing_email: false, allow_discount_code: false, allow_currency_selection: false },
  }, { idempotencyKey: now.key });
  if (!pages.test(session.checkout_url || "")) throw Object.assign(new Error("no address"), { name: "NoCheckoutUrl" });
  await store.change(sub, `BOOST#${now.boost}`, (r) => (r && r.sessionId !== session.session_id ? { ...r, sessionId: session.session_id } : null));
  await store.change(sub, "BOOSTING", (r) => (r?.key === now.key && r.sessionId !== session.session_id ? { ...r, sessionId: session.session_id } : null));
  return { url: session.checkout_url };
}

/** `POST boost-check`: the person is back from the payment page. We ask Dodo about the session WE made for them. */
export async function boostCheck(ctx) {
  const { store, env, sub } = ctx;
  if (!(await store.bump(sub, "boost-check", PER_DAY["boost-check"]))) throw new Refused("That is a lot of checks for one day. Come back tomorrow.", 429);
  const asked = await store.get(sub, "BOOSTING");
  if (!asked?.boost || asked.env !== env || !asked.sessionId) return { payment: "none", boost: null };
  const session = await ctx.dodo.checkoutSessions.retrieve(asked.sessionId);
  if (session.payment_id) await settleBoost(ctx, sub, asked.boost, await ctx.dodo.payments.retrieve(session.payment_id));
  const row = await store.get(sub, `BOOST#${asked.boost}`), state = row?.state || "open";
  return { payment: state === "open" ? (session.payment_status ? "processing" : "none") : state === "failed" || state === "processing" ? state : "succeeded", boost: row && state !== "open" ? wire(row) : null };
}

// ---- What a payment is worth ----
/** In US cents: never more than was asked for, whatever was charged on top of it as tax. */
function worth(asked, p) {
  const total = Number.isInteger(p.total_amount) && p.total_amount > 0 ? p.total_amount : 0;
  if (p.currency === "USD") return Math.min(asked, total);
  // paid in rupees: Dodo turned our dollars into them at its own rate of the day, so it need not come out the same
  const about = p.currency === "INR" ? total / BOOST.inrPerUsd : p.settlement_currency === "USD" ? p.settlement_amount || 0 : 0;
  return about >= asked * 0.8 ? asked : Math.round(about);
}
const LOST = new Set(["dispute_opened", "dispute_challenged", "dispute_accepted", "dispute_expired", "dispute_lost"]);
/**
 * The row after hearing how a payment stands. Pure: `p` is the payment as Dodo has it now, `news` a refund or a
 * dispute that was just told and may not be on it yet.
 */
export function heardBoost(old, p, news, now = Date.now()) {
  if (old.paymentId && old.paymentId !== p.payment_id && old.week) return old;   // one boost, one payment: the first that went through
  const refunds = { ...old.refunds }, disputes = { ...old.disputes };
  for (const r of [...(news?.refund ? [news.refund] : []), ...(p.refunds || [])]) if (r?.refund_id && r.status === "succeeded") refunds[r.refund_id] = r.is_partial && Number.isInteger(r.amount) ? r.amount : -1;   // -1: all of it
  for (const d of [...(news?.dispute ? [news.dispute] : []), ...(p.disputes || [])]) if (d?.dispute_id) disputes[d.dispute_id] = LOST.has(d.dispute_status);
  const row = { ...old, paymentId: p.payment_id, refunds, disputes };
  if (p.status !== "succeeded" && !old.week) return { ...row, state: p.status === "failed" || p.status === "cancelled" ? "failed" : "processing" };
  const full = worth(old.cents, p), back = Object.values(refunds), all = back.includes(-1), part = all ? 1 : Math.min(1, back.reduce((a, b) => a + b, 0) / (p.total_amount || 1));
  const held = Object.values(disputes).some(Boolean), counted = held ? 0 : Math.round(full * (1 - part));
  const receipt = typeof p.invoice_url === "string" && DODO_PAGES.test(p.invoice_url) ? p.invoice_url : old.receipt;
  return { ...row, counted, state: held ? "disputed" : part >= 1 ? "refunded" : part > 0 ? "part-refunded" : "paid", receipt,
    week: old.week || weekOf(now), paidAt: old.paidAt || new Date(now).toISOString(), expiresAt: old.week ? old.expiresAt : Math.floor(now / 1000) + KEEP_DAYS * 86400 };
}

/** Takes in how a boost's payment stands, and tells the board. False when it is not a payment for a checkout we made. */
export async function settleBoost(ctx, account, id, payment, news) {
  const { store, env } = ctx;
  if (!BOOST_ID.test(String(id)) || payment?.metadata?.account !== account || payment.metadata.boost !== id) return false;
  const known = await store.get(account, `BOOST#${id}`);
  // Anyone can pay through a public link of the product with any words in the metadata, so the words prove nothing: the session must be the one we made.
  if (!known || known.env !== env || !known.sessionId || payment.checkout_session_id !== known.sessionId) return false;
  if (payment.product_cart?.length && !payment.product_cart.some((p) => p.product_id === known.product)) return false;
  const row = await store.change(account, `BOOST#${id}`, (old) => { const next = heardBoost(old, payment, news); return JSON.stringify(next) === JSON.stringify(old) ? null : next; });
  if (row.week) await store.tellBoard({ week: row.week, id, project: row.project, cents: row.counted, at: row.paidAt, env, rev: row.rev, expiresAt: inDays(KEEP_DAYS) });
  return true;
}
