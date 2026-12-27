// What Dodo tells us (POST /api/billing/webhook). This, and a read of the subscription at Dodo when the person
// comes back, are the only two ways to Pro.
//
// Order of work: the signature and its time are checked by Dodo's own method on the bytes as they came, before
// anything is parsed. Then the webhook's id is taken, so one that comes twice is done once. Then the change is made,
// which asks whether we already know something newer, since webhooks can come out of order.
//
// Answers: 200 done, seen before, or nothing to do with us. 401 the signature does not fit: Dodo tries again, which
// is right when the signing secret was only just set or changed. 500 our side failed, or the same one is being worked
// on now: try again. Never 403 or 404, which CloudFront replaces. Logs hold the type of the event and an error's name.
import { heard, knownStatus, paidWith, planRow, stopped } from "./state.mjs";
import { ACCOUNT } from "./store.mjs";
import { products } from "./settings.mjs";
import { settleBoost } from "./boost.mjs";
import { STORED, planOf } from "../../app/src/plan-limits.mjs";

const MAX_BODY = 512 * 1024;

/** Works out the PLAN row again from all we know, and copies the answer to the master table. */
export async function settle({ store, env }, account) {
  const from = await store.get(account, "ASKED");   // the address the person was signed in with when they paid
  const row = await store.change(account, "PLAN", async (old) => { const next = planRow(old, await store.subs(account), env, Date.now()); return next && { ...next, email: from?.email || old?.email }; });
  if (row) { const now = planOf(row, Date.now(), env); await store.tellPeople(row.email, STORED[now.plan], now.by || row.by || "dodo"); }
  return row;
}

/** Takes in what a subscription looks like. `at` is when that was true. False when it is not one of ours. */
export async function takeIn(ctx, account, sub, at) {
  const { store, env } = ctx, sold = products().get(sub?.product_id);
  if (!sold || !knownStatus(sub.status) || typeof sub.subscription_id !== "string") return false;
  await store.change(account, `SUB#${sub.subscription_id}`, (old) => heard(old, sub, at, sold, env, products().get(sub.scheduled_change?.product_id)));
  await settle(ctx, account);
  return true;
}

const idOf = (metadata) => (ACCOUNT.test(String(metadata?.account ?? "")) ? String(metadata.account) : "");
/** The account behind an event, or "": the one we wrote in the metadata. A renewal's payment may not carry it; its subscription does. */
async function accountOf({ dodo }, data, { ask = false } = {}) {
  const own = idOf(data.metadata);
  return own || !ask || !data.subscription_id ? own : idOf((await dodo.subscriptions.retrieve(data.subscription_id)).metadata);
}
/**
 * Did this person ever open a checkout with us? Every product at Dodo also has a public payment link that takes
 * any metadata (docs: "Accept Only Sessions Your Server Creates"), so metadata alone proves nothing: without
 * this, a test card there would be a way to Pro.
 */
const asked = async ({ store, env }, account) => (await store.get(account, "ASKED"))?.env === env || (await store.subs(account)).some((s) => s.env === env);

const DISPUTE = { "dispute.opened": true, "dispute.challenged": true, "dispute.accepted": true, "dispute.expired": true, "dispute.lost": true, "dispute.won": false, "dispute.cancelled": false };

const BOOST_NEWS = new Set(["payment.succeeded", "payment.failed", "payment.processing", "payment.cancelled"]);
const boosted = async (ctx, payment, news) => ((await settleBoost(ctx, idOf(payment.metadata), payment.metadata?.boost, payment, news)) ? "done" : "not ours");

/** Does what one verified event asks for. Answers a word for the log. */
async function act(ctx, { type, data, at }) {
  const { store, dodo } = ctx;
  if (type.startsWith("subscription.")) {
    if (!products().has(data.product_id)) return "unknown product";
    const account = await accountOf(ctx, data);
    if (!account || !(await asked(ctx, account))) return "not ours";
    return (await takeIn(ctx, account, data, at)) ? "done" : "unknown state";
  }
  // A boost names itself in the metadata we wrote. What the event says is not used: the payment is read again at Dodo.
  if (BOOST_NEWS.has(type) && data.metadata?.boost) return boosted(ctx, await dodo.payments.retrieve(data.payment_id));
  if (type === "payment.succeeded" || type === "payment.failed") {
    const account = await accountOf(ctx, data, { ask: true });
    if (!account || !(await asked(ctx, account))) return "not ours";
    const ok = type === "payment.succeeded";
    // It never gives Pro by itself: that is the subscription's word. It says which payment is the newest, for refunds, and tells the page that waits.
    if (ok && data.subscription_id && !data.is_update_payment_method) await store.change(account, `SUB#${data.subscription_id}`, (old) => paidWith(old || { env: ctx.env, subscriptionId: data.subscription_id, status: "pending", eventAt: 0 }, data.payment_id, at));
    await store.change(account, "ASKED", (old) => (!old || old.payment?.at > at ? null : { ...old, payment: { state: ok ? "succeeded" : "failed", at } }));
    if (ok) await settle(ctx, account);
    return "done";
  }
  if (type === "refund.succeeded" || Object.hasOwn(DISPUTE, type)) {
    const payment = await dodo.payments.retrieve(data.payment_id);   // a refund or a dispute names a payment only
    if (payment.metadata?.boost) return boosted(ctx, payment, type === "refund.succeeded" ? { refund: { ...data, status: "succeeded" } } : { dispute: { ...data, dispute_status: type.replace(".", "_") } });
    if (type === "refund.succeeded" && data.is_partial) return "partial refund";
    if (!payment.subscription_id) return "not ours";
    const account = await accountOf(ctx, payment, { ask: true });
    if (!account || !(await asked(ctx, account))) return "not ours";
    const refund = type === "refund.succeeded";
    await store.change(account, `SUB#${payment.subscription_id}`, (old) => stopped(old, { why: refund ? "refunded" : "disputed", on: refund || DISPUTE[type], paymentId: data.payment_id, at }));
    await settle(ctx, account);
    return "done";
  }
  return "not needed";
}

/** `answer(status, body)` makes the function's reply. */
export async function webhook(event, ctx, answer) {
  const { store, dodo } = ctx, head = event.headers || {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "";
  if (!raw || raw.length > MAX_BODY) return answer(400, { ok: false, error: "Invalid request." });
  if (!dodo.webhookKey) { console.error("billing webhook", "no signing secret set"); return answer(500, { ok: false, error: "Not set up." }); }
  let msg;
  const id = head["webhook-id"];
  try { msg = dodo.webhooks.unwrap(raw, { headers: { "webhook-id": id, "webhook-signature": head["webhook-signature"], "webhook-timestamp": head["webhook-timestamp"] } }); }
  catch { console.error("billing webhook", "signature"); return answer(401, { ok: false, error: "Invalid signature." }); }

  const type = typeof msg?.type === "string" ? msg.type : "", at = Date.parse(msg?.timestamp ?? ""), data = msg?.data;
  const word = /^[a-z_]{1,40}(\.[a-z_]{1,40}){1,2}$/.test(type) ? type : "odd";
  if (word === "odd" || !at || !data || typeof data !== "object") { console.error("billing webhook", word, "unreadable"); return answer(200, { ok: true }); }   // signed, but nothing we can use: trying again would not help

  const mine = await store.claim(id);
  if (mine === "done") return answer(200, { ok: true });
  if (mine === "busy") return answer(500, { ok: false, error: "Being worked on. Try again." });
  try {
    const said = await act(ctx, { type, data, at });
    if (!["done", "not needed", "partial refund"].includes(said)) console.error("billing webhook", word, said);
    await store.finish(id);
    return answer(200, { ok: true });
  } catch (err) {
    console.error("billing webhook error", word, err?.name || "error");
    await store.release(id).catch(() => {});
    return answer(500, { ok: false, error: "That did not work. Try again." });
  }
}
