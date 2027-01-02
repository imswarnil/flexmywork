// What a person's plan lets them add. The numbers are in plan-limits.mjs; this file reads the plan and
// says no, in one voice, when a limit is met. The plan is one row the billing function (or the owner, in the
// console) writes: flexmywork-billing, USER#<sub> / PLAN. It is read with the person's own narrowed
// sign-in, which may get that one row and change nothing in that table.
//
// It never stands in the way: the row is kept for a minute, and when it cannot be read the person is
// treated as they last were, or as on the free plan. What is refused is only ever adding one more.
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { Refused } from "./check.mjs";
import { TABLE, BILLING_TABLE, keyOf } from "./scope.mjs";
import { NAME, ORDER, PLANS, WORDS, limitsOn, planOf } from "./plan-limits.mjs";
import { get, all, count, today } from "./store.mjs";
import { asksThisMonth, chatOn } from "./sitechat.mjs";
import { publicRow, refresh } from "./site.mjs";
import { chatsUsed } from "./chats.mjs";
import { LIMITS } from "./limits.mjs";
import { writerOn } from "./model.mjs";

const KEEP_MS = 60 * 1000, MAX_KEPT = 1000;
const kept = new Map();   // sub -> { row, at }

/** The PLAN row, as last read. `fresh` asks again now. Throws only with `must`. */
async function rowOf({ db, sub }, { fresh = false, must = false } = {}) {
  const hit = kept.get(sub);
  if (hit && !fresh && Date.now() - hit.at < KEEP_MS) return hit.row;
  try {
    const row = (await db.send(new GetCommand({ TableName: BILLING_TABLE, Key: keyOf(sub, "PLAN") }))).Item || null;
    if (kept.size >= MAX_KEPT) kept.clear();
    kept.set(sub, { row, at: Date.now() });
    return row;
  } catch (err) {
    if (must) throw err;
    if (!NOT_SET_UP.includes(err?.name)) console.error("plan error", err?.name || "error");
    if (hit) hit.at = Date.now();
    else kept.set(sub, { row: null, at: Date.now() });
    return hit?.row || null;
  }
}
// payments were never set up (no table), or the sign-in has no way to it yet
const NOT_SET_UP = ["ResourceNotFoundException", "AccessDeniedException"];

export const planFor = async (ctx, opts) => planOf(await rowOf(ctx, opts));
/** Forgets what was read. For tests. */
export const forgetPlans = () => kept.clear();

const SOME = { resumes: "You can still open, change and export every resume you have.", fileBytes: "Everything you have stored stays, and you can open and download it.",
  dreamRoles: "The ones you follow stay, and you can still check them.", alerts: "The ones you have stay and keep looking.", imports: "The one you imported stays. You can also type or paste into a resume, or try again next month.",
  claudeCalls: "It starts again tomorrow, and nothing in your log changes.", siteQuestions: "Your page stays up.", credits: "They start again next month. Writing it yourself is never limited.",
  pagesRead: "It starts again next month. You can still paste the text of a job yourself.", chatMessages: "Start a new chat to go on. This one stays, and you can still read it." };
const MONTHLY = ["imports", "pagesRead", "siteQuestions", "claudeCalls", "credits"];   // these come back by themselves
const NOTHING_TO_REMOVE = [...MONTHLY, "chatMessages"];
/** The answer when a limit is met: 422, `code: "plan"`, the limit, and what the larger plans give. */
export function needsMore(what, plan) {
  const w = WORDS[what], max = PLANS[plan][what], more = ORDER.slice(ORDER.indexOf(plan) + 1).filter((p) => PLANS[p][what] > max);
  const has = (p) => `${NAME[p]} has ${w.has(PLANS[p][what])}`, code = { code: "plan", limit: what, plan, max, more: Object.fromEntries(more.map((p) => [p, PLANS[p][what]])) };
  if (!more.length) return new Refused(`You have reached what ${NAME[plan]} holds: ${w.has(max)}. ${NOTHING_TO_REMOVE.includes(what) ? "" : "Remove something first. "}${SOME[what]}`, 422, code);
  return new Refused(`${plan === "free" ? `The free plan has ${w.has(max)}` : has(plan)}. ${more.map(has).join(", and ")}. ${SOME[what]}`, 422, code);
}

/**
 * Throws needsMore when `have` things are there and `more` would go past the plan's limit. While limits
 * are off it does nothing, and the fixed limits of limits.mjs hold as before.
 */
export async function room(ctx, what, have, more = 1) {
  if (!limitsOn()) return;
  let { plan } = await planFor(ctx);
  if (have + more <= PLANS[plan][what]) return;
  if (plan !== "pro") ({ plan } = await planFor(ctx, { fresh: true }));   // they may have paid a moment ago
  if (have + more > PLANS[plan][what]) throw needsMore(what, plan);
}
/**
 * Before and after opening a job link or a careers page for them. It is counted only when the page could be read;
 * the fixed limits a day (limits.mjs) hold every try.
 */
export const mayRead = async (ctx) => room(ctx, "pagesRead", limitsOn() ? await usedThisMonth(ctx, "pagesRead") : 0);
export const didRead = (ctx) => countMonth(ctx, "pagesRead");
/** A person's own limit for one thing, or `otherwise` while limits are off. */
export const limitFor = async (ctx, what, otherwise) => (limitsOn() ? PLANS[(await planFor(ctx)).plan][what] : otherwise);

/**
 * What saved chats may hold today (chats.mjs), asked anew each time. `sure` is false when the plan could not be read:
 * then nothing may be given a date or let go, because somebody who pays could look like somebody who does not.
 */
export async function chatLimits(ctx) {
  if (!limitsOn()) return { plan: "", sure: true, chats: LIMITS.chats, messages: LIMITS.chatMessages, days: LIMITS.chatDays };
  let plan, sure = true;
  try { ({ plan } = planOf(await rowOf(ctx, { fresh: true, must: true }))); }
  catch (err) {
    sure = err?.name === "ResourceNotFoundException";   // payments were never set up, so everybody is on the free plan
    ({ plan } = await planFor(ctx));
  }
  const p = PLANS[plan];
  return { plan, sure, chats: p.chats, messages: p.chatMessages, days: p.chatDays };
}

// ---- Things counted by the month, in a row that deletes itself ----
const monthKey = () => `COUNT#${today().slice(0, 7)}`;
export const usedThisMonth = async ({ db, sub }, what) => (await get(db, sub, monthKey()))?.[what] || 0;
export const countMonth = ({ db, sub }, what) => db.send(new UpdateCommand({
  TableName: TABLE, Key: keyOf(sub, monthKey()), UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD #c :one",
  ExpressionAttributeNames: { "#c": what }, ExpressionAttributeValues: { ":one": 1, ":x": Math.floor(Date.now() / 1000) + 40 * 86400 },
}));

// ---- Credits (writer.mjs). They count whether or not the limits of the plans are on. ----
const spend = async ({ db, sub }, n, max) => (await db.send(new UpdateCommand({
  TableName: TABLE, Key: keyOf(sub, monthKey()), UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD #c :n",
  ...(max === undefined ? {} : { ConditionExpression: "attribute_not_exists(#c) OR #c < :max" }), ReturnValues: "ALL_NEW",
  ExpressionAttributeNames: { "#c": "credits" }, ExpressionAttributeValues: { ":n": n, ":x": Math.floor(Date.now() / 1000) + 40 * 86400, ...(max === undefined ? {} : { ":max": max }) },
}))).Attributes.credits;
/** What the plan gives this month and what is left of it. */
export async function creditsNow(ctx) {
  const [{ plan }, used] = await Promise.all([planFor(ctx), usedThisMonth(ctx, "credits")]), max = PLANS[plan].credits;
  return { plan, max, left: Math.max(0, max - used) };
}
/** Takes `n` credits, all or none, in one step: two jobs at once cannot spend the same ones. */
export async function takeCredits(ctx, n) {
  let { plan } = await planFor(ctx);
  for (const fresh of plan === "pro" ? [false] : [false, true]) {   // they may have paid a moment ago
    if (fresh) ({ plan } = await planFor(ctx, { fresh: true }));
    const max = PLANS[plan].credits;
    if (n > max) continue;
    try { await spend(ctx, n, max - n + 1); return; } catch (err) { if (err?.name !== "ConditionalCheckFailedException") throw err; }
  }
  const { left } = await creditsNow(ctx), no = needsMore("credits", plan);
  throw left > 0 ? new Refused(`This can take up to ${n} credits and you have ${left} left this month. ${no.message}`, 422, no.more) : no;
}
/** Gives back what a job did not use. Answers what is left this month. */
export async function giveBack(ctx, n) {
  const { plan } = await planFor(ctx), used = n > 0 ? await spend(ctx, -n) : await usedThisMonth(ctx, "credits");
  return Math.max(0, PLANS[plan].credits - used);
}

/**
 * Questions asked on their page this month. Their published copy holds how many it may answer; when the plan
 * has changed since it was made, it is made again. Never in the way: 0 when it cannot be read.
 */
async function onTheirPage(ctx, plan) {
  if (!chatOn() || !ctx.own) return 0;
  try {
    const site = limitsOn() ? await get(ctx.db, ctx.sub, "SITE") : null;
    if (site?.published && site.handle && (await publicRow(ctx.own(), site.handle)).chat?.most !== PLANS[plan].siteQuestions) await refresh(ctx, "me");
    return await asksThisMonth(ctx.own(), ctx.sub);
  } catch (err) { console.error("plan site error", err?.name || "error"); return 0; }
}

/** `GET billing`: the plan, whether limits are on, and what is used of each. The counts are the person's own rows. */
export async function billingRead(ctx) {
  const { db, sub } = ctx;
  const [chats, plan, resumes, files, dreamRoles, alerts, month, day] = await Promise.all([chatsUsed(ctx), planFor(ctx, { fresh: true }), count(db, sub, "RDOC#"), all(db, sub, "FILE#"), count(db, sub, "WATCH#"), count(db, sub, "ALERT#"), get(db, sub, monthKey()), get(db, sub, `COUNT#${today()}`)]);
  const used = { resumes, imports: month?.imports || 0, pagesRead: month?.pagesRead || 0, credits: month?.credits || 0, fileBytes: files.reduce((n, f) => n + (f.size || 0), 0), dreamRoles, alerts, siteQuestions: await onTheirPage(ctx, plan.plan), claudeCalls: day?.claude || 0, ...chats, chatDays: 0 };   // chatDays is a length, not something used up
  const { charging: _charging, ...shown } = plan;
  return { ...shown, limitsOn: limitsOn(), creditsOpen: writerOn(),
    limits: Object.keys(PLANS.free).map((id) => ({ id, what: WORDS[id].what, bytes: id === "fileBytes", used: used[id], max: PLANS[plan.plan][id], free: PLANS.free[id], plus: PLANS.plus[id], pro: PLANS.pro[id] })) };
}

/**
 * Before an account is removed: a subscription that would go on charging is cancelled by the person first,
 * at the payment service, where it takes one press (Plan and billing, Manage). We cannot do it from here:
 * this function holds no key for payments. Once it is set to end, the account can be removed at once.
 */
export async function nothingCharging(ctx) {
  let row;
  try { row = await rowOf(ctx, { fresh: true, must: true }); }
  catch (err) {
    if (NOT_SET_UP.includes(err?.name)) return;
    console.error("plan error", err?.name || "error");
    throw new Refused("We could not check for a running subscription just now. Try again in a minute.");
  }
  if (planOf(row).charging) throw new Refused("You have a subscription that would go on charging you. Cancel it first under Plan and billing, then delete your account.", 422, { code: "subscription" });
}
