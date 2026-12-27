// A person's plan where the app reads it: the table `flexmywork-billing`, one row per account, `USER#<sub>` / `PLAN`
// (services/DATA.md; the billing function writes it too, when a subscription changes). The shape is only known here.
//   plan       free | plus | premium (premium is Pro: it was the only paid plan at first)
//   by         dodo (they pay for it) | owner (given from the console)
//   state      active, or how it stopped
//   periodEnd  until when it is paid. One that was given has none
// A plan someone pays for is never changed from the console: only the payment service can end what it charges for.
// Whatever else the row holds (customer and subscription ids) is not read into an answer and never logged.
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { db, gone } from "./kit.mjs";

export const PLANS = { free: "Free", plus: "Plus", premium: "Pro" };
export const planId = (v) => (Object.hasOwn(PLANS, v ?? "") ? v : "free");
export const BILLING_TABLE = process.env.BILLING_TABLE || "flexmywork-billing";
const ENDED = ["cancelled", "canceled", "expired", "ended"];
const keyOf = (sub) => ({ pk: `USER#${sub}`, sk: "PLAN" });
const timeOf = (v) => (typeof v === "number" ? v * (v < 1e12 ? 1000 : 1) : Date.parse(v ?? "") || 0);
const missing = (err) => err?.name === "ResourceNotFoundException";
/** Paid for and still running. The billing function writes until when Pro counts (`until`, with the days of grace). Without it: one that was stopped runs to the end of what was paid, and a state we do not know counts as running. */
const running = (r, now = Date.now()) => r?.by === "dodo" && planId(r.plan) !== "free" && (r.until ? timeOf(r.until) > now : !ENDED.includes(String(r.state).toLowerCase()) || timeOf(r.periodEnd) > now);
const read = async (sub) => (await db.send(new GetCommand({ TableName: BILLING_TABLE, Key: keyOf(sub), ConsistentRead: true }))).Item;

/** What the page may know of a person's plan, or null: no account, no row, or no table yet. */
export async function planOf(sub) {
  if (!sub) return null;
  try { const r = await read(sub); return r ? { plan: planId(r.plan), by: r.by === "dodo" ? "dodo" : "owner", state: String(r.state || ""), periodEnd: timeOf(r.periodEnd) ? new Date(timeOf(r.periodEnd)).toISOString() : null, paid: running(r) } : null; }
  catch (err) { if (missing(err)) return null; throw err; }
}
/**
 * The owner's choice, told to the app. Gives { refuse } with a sentence when it may not be changed, else { told, note, paid }.
 * `told` is false when there is nobody to tell (no account) or nowhere to write it yet. Any other fault goes up,
 * so that a paid plan is never changed just because we could not look.
 */
export async function tellApp(sub, plan) {
  if (!sub) return { told: false, note: "They have no account yet, so the app has nobody to give it to. Set it again once they have one." };
  try {
    const was = await read(sub);
    if (running(was)) return planId(was.plan) === plan ? { told: true, note: `They pay for ${PLANS[plan]} already, so nothing changed.`, paid: true } : { refuse: `They pay for ${PLANS[planId(was.plan)]}, so it cannot be changed here. They can change it themselves, or you stop the subscription at the payment service first.` };
    // `expiresAt` goes: a gift must not be deleted with the lapsed subscription it takes the place of
    // only if the row is still what we read: a payment can come in at this very moment
    const names = { "#p": "plan", "#s": "state", "#b": "by", "#e": "periodEnd", "#u": "updatedAt" }, values = { ":p": plan, ":s": plan === "free" ? "ended" : "active", ":o": "owner", ":u": new Date().toISOString() };
    const same = ["#p", "#s", "#b", "#e"].map((n, i) => { const v = was?.[names[n]]; if (v === undefined) return `attribute_not_exists(${n})`; values[`:w${i}`] = v; return `${n} = :w${i}`; });
    await db.send(new UpdateCommand({ TableName: BILLING_TABLE, Key: keyOf(sub), UpdateExpression: "SET #p = :p, #s = :s, #b = :o, #u = :u REMOVE #e, expiresAt", ConditionExpression: same.join(" AND "), ExpressionAttributeNames: names, ExpressionAttributeValues: values }));
    return { told: true, note: "" };
  } catch (err) {
    if (missing(err)) return { told: false, note: "Saved here. The app has not been told, because payments are not set up yet." };
    if (gone(err)) return { refuse: "Their plan changed a moment ago. Refresh and look again." };
    throw err;
  }
}
