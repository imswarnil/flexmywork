// What a subscription at Dodo means for a person's plan. Pure: rows in, rows out, no table and no clock
// of its own. The states are Dodo's (docs.dodopayments.com/features/subscription, "Subscription States"):
// "Pro" below stands for whichever plan was paid for, Plus or Pro.
//   active      Pro until the paid time ends, and a few days past it: an Indian bank may take three days
//               to report a renewal, and Dodo keeps the subscription active while it waits
//   past_due    a renewal failed and Dodo's own grace period is open: Pro until it closes
//   on_hold     a renewal failed: Pro for our few days of grace, counted from the first failure
//   cancelled   Pro to the end of what was paid (or of the grace, when the last payment failed)
//   paused, expired, failed, pending   not Pro
// A full refund of the newest payment, or a dispute, ends Pro at once; a later payment brings it back.
import { ORDER, STORED } from "../../app/src/plan-limits.mjs";

export const DAY = 86400000, GRACE = 5 * DAY, KEEP = 400 * DAY;
const STATUS = ["pending", "active", "on_hold", "paused", "cancelled", "failed", "expired", "past_due"];
const LIVE = ["pending", "active", "past_due", "on_hold", "paused"];
const ms = (v) => Date.parse(v ?? "") || 0;
const iso = (t) => (t ? new Date(t).toISOString() : undefined);

export const knownStatus = (s) => STATUS.includes(s);

/**
 * The row kept for one subscription after hearing `sub` at the time `at`. Null when we already know something newer.
 * `sold` is what its product is: { plan, period }. `next` is what it was told to change to at its next date.
 */
export function heard(old, sub, at, { plan, period }, env, next) {
  if (old && old.eventAt > at) return null;
  const { status } = sub, late = status === "past_due" || status === "on_hold", renewsAt = ms(sub.next_billing_date);
  return {
    ...old, subscriptionId: sub.subscription_id, customerId: sub.customer?.customer_id || old?.customerId, plan, period, env, status, eventAt: at,
    next: next && LIVE.includes(status) ? { ...next, at: iso(ms(sub.scheduled_change?.effective_at) || ms(sub.next_billing_date)) } : undefined,
    ending: sub.cancel_at_next_billing_date === true,
    // paid until: only an active subscription tells it. When the first thing we ever hear is the cancelling, the payload has to do. One that ended has no paid time left, whatever comes after
    paidUntil: status === "active" ? renewsAt || old?.paidUntil || at : status === "expired" || status === "failed" ? Math.min(old?.paidUntil || at, at) : old?.paidUntil ?? (status === "cancelled" ? renewsAt || at : undefined),
    heldAt: late ? old?.heldAt || at : status === "active" ? undefined : old?.heldAt,
    dueEnds: status === "past_due" ? ms(sub.past_due_ends_at) || undefined : undefined,
    expiresAt: LIVE.includes(status) ? undefined : Math.floor((Math.max(at, renewsAt) + KEEP) / 1000),   // an ended one deletes itself in time
  };
}

/** What one subscription gives: until when, how it stands, and whether it will charge again. */
export function standing(s) {
  const live = LIVE.includes(s.status), renews = live && s.status !== "pending" && !s.ending;
  const out = (until, state, periodEnd) => ({ until, state, periodEnd, live, renews });
  if (s.stop?.on) return out(0, s.stop.why, 0);   // refunded or disputed
  const paid = s.paidUntil || 0, grace = s.heldAt ? Math.max(s.heldAt + GRACE, s.dueEnds || 0) : 0;
  if (s.status === "active") return s.ending ? out(paid, "cancelling", paid) : out(paid + GRACE, "active", paid);
  if (s.status === "past_due" || s.status === "on_hold") return out(grace, "late", grace);
  if (s.status === "cancelled") { const end = grace ? Math.min(grace, Math.max(paid, s.heldAt)) : paid; return out(end, "cancelled", end); }
  return out(0, { paused: "paused", expired: "expired", failed: "failed" }[s.status] || "none", s.status === "expired" ? paid : 0);
}

/**
 * The PLAN row from every subscription of one person. What the owner gave is left alone unless a
 * subscription really counts now: only a payment in good order takes its place.
 */
export function planRow(old, subs, env, now) {
  const seen = subs.filter((s) => s.env === env).map((s) => ({ s, ...standing(s) }));
  if (!seen.length) return null;
  const size = (x) => ORDER.indexOf(x.s.plan || "pro");   // one written before there were two plans is Pro
  seen.sort((a, b) => Number(b.until > now) - Number(a.until > now) || (b.until > now ? size(b) - size(a) : 0) || b.until - a.until || b.s.eventAt - a.s.eventAt);
  const best = seen[0], pro = best.until > now, live = seen.some((x) => x.live && x.s.status !== "pending"), renews = seen.some((x) => x.renews);
  const facts = { ...old, env, live, renews, customerId: best.s.customerId || old?.customerId };
  if (!pro && old?.by === "owner") return facts;
  return { ...facts, plan: pro ? STORED[best.s.plan || "pro"] : "free", next: pro && best.renews && best.s.next ? { ...best.s.next, plan: STORED[best.s.next.plan] } : undefined, by: "dodo", state: best.state, period: best.s.period, periodEnd: iso(best.periodEnd), until: iso(best.until), subscriptionId: best.s.subscriptionId,
    expiresAt: live || pro ? undefined : Math.floor((now + KEEP) / 1000) };   // nothing runs any more: the row deletes itself, and no row is the free plan
}

/** A refund or a dispute ended Pro, or a dispute was settled for us. Null when there is nothing to change. */
export function stopped(old, { why, on, paymentId, at }) {
  if (!old || (old.stop && old.stop.at > at)) return null;
  if (on) return why === "refunded" && old.paymentId && old.paymentId !== paymentId ? null : { ...old, stop: { on: true, why, paymentId, at } };   // an older payment given back changes nothing now
  return old.stop?.on && old.stop.why === why && old.stop.paymentId === paymentId ? { ...old, stop: { ...old.stop, on: false, at } } : null;
}
/** A payment went through: it is the newest one, and it ends a stop that came from another payment. */
export function paidWith(old, paymentId, at) {
  if (!old || old.paidAt > at) return null;
  return { ...old, paymentId, paidAt: at, ...(old.stop?.on && old.stop.paymentId !== paymentId && old.stop.at < at ? { stop: { ...old.stop, on: false, at } } : {}) };
}
