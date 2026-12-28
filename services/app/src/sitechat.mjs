// The chat on a published page: strangers ask it questions, and write to the person. Two sides that never
// share a sign-in, and a table of their own, flexmywork-sitechat:
//
//   The person's side      USER#<sub> / TALK#<id>   a talk, whole, with who wrote and their address
//                          reached only with the person's own narrowed sign-in (scope.mjs)
//   The door between       DROP#<sub> / <id>        one message from a stranger, waiting. The function may PUT
//                          here and nothing else: it cannot read, list, change or remove. The person's own
//                          sign-in takes the messages in (`takeIn`) the next time they open the app.
//   The stranger's side    LINK#<hash> / TALK       their copy of the talk. No email address in it.
//                          DESK#<sub>  / ...        counts of a page's day, who is blocked, questions nobody could answer
//                          SEEN#<hash> / <day>      how much one visitor did today, for the limits. Two days
//                          kept by the function itself
//
// A public request can therefore never read a person's rows, nor anyone's address: the function has no way
// to them. What a stranger may be answered comes from the one published row (site.publicRow) and siteask.mjs.
//
// The private link of a talk holds a secret of 256 bits. It is made from the talk's random id with a key kept
// only in the function's settings (SITECHAT_KEY), so it can be put in an email later, and only its hash is
// stored: the table alone opens no talk. Network addresses and email addresses are scrambled with the same
// key before they are used to count or to block, and the plain ones are never stored on this side.
// Without SITECHAT_KEY none of this is switched on. Never log a text, a name, an address, a link or an id.
import { GetCommand, PutCommand, UpdateCommand, DeleteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { createHash, createHmac } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { PLANS, limitsOn } from "./plan-limits.mjs";
import { Refused, replyText, visitorCard, visitorQuestion, visitorText } from "./check.mjs";
import { ID, newId, today, bump } from "./store.mjs";
import { SITECHAT_TABLE as TABLE, keyOf, dropKey } from "./scope.mjs";
import { publicRow } from "./site.mjs";
import { answer, subjectOf } from "./siteask.mjs";
import { inWords } from "./sitewords.mjs";
import { WHO, dayOf, daysBefore, sourceOf, tidy, totals } from "./sitestats.mjs";
import { note } from "./notes.mjs";
import { supportWrite } from "./support.mjs";
import { sendLetter } from "./siteletter.mjs";
import { verifyCaptcha } from "../../api/src/captcha.mjs";
import { isBot, whereOf } from "../../api/src/signals.mjs";

const key = () => process.env.SITECHAT_KEY || "";
export const chatOn = () => !!key();
const scramble = (what, value) => createHmac("sha256", key()).update(`${what}|${value}`).digest();
const hex = (buf, n = 32) => buf.toString("hex").slice(0, n);
const secretOf = (id) => scramble("link", id).toString("base64url");
const SECRET = /^[A-Za-z0-9_-]{43}$/;
const linkKey = (hash) => ({ pk: `LINK#${hash}`, sk: "TALK" });
const hashOf = (secret) => createHash("sha256").update(secret).digest("hex");
const deskKey = (sub, sk) => ({ pk: keyOf(sub).pk.replace(/^USER#/, "DESK#"), sk });
const inDays = (n) => Math.floor(Date.now() / 1000) + n * 86400;
const live = (r) => !!r && !(r.expiresAt < Date.now() / 1000);
const no = (err) => err?.name === "ConditionalCheckFailedException";

// Every reason a message cannot be left gives this one line, so it says nothing about blocks, caps or accounts.
const CLOSED = "Messages cannot be sent here just now.";
const NO_TALK = "This talk is no longer here.";
const FULL = "This page has answered all the questions it can this month. You can still leave a message if that is switched on.";
const SLOW = "That is a lot for one day. Try again tomorrow.";

/**
 * The visitor's network address as CloudFront saw it: `x-fmw-ip`, which infra/cf-api-viewer.js writes over
 * whatever a visitor sent. One home or phone has a whole block of IPv6 addresses, so the block is what counts.
 * With no address (the CloudFront function is missing) everyone counts as one visitor, which fails closed.
 */
export function addressOf(event) {
  const ip = String(event?.headers?.["x-fmw-ip"] || "").trim().toLowerCase();
  if (!ip.includes(":")) return ip || "none";
  const [head, tail = ""] = ip.split("::"), a = head.split(":").filter(Boolean), b = tail.split(":").filter(Boolean);
  return (ip.includes("::") ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b] : a).slice(0, 4).join(":");
}

/** Counts one more of `what` on a shelf, or answers false when `max` is reached. The row deletes itself. */
async function count(own, k, what, max = Infinity, days = 2) {
  try {
    await own.send(new UpdateCommand({ TableName: TABLE, Key: k, UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD #c :one",
      ConditionExpression: Number.isFinite(max) ? "attribute_not_exists(#c) OR #c < :max" : undefined, ExpressionAttributeNames: { "#c": what },
      ExpressionAttributeValues: { ":one": 1, ":x": inDays(days), ...(Number.isFinite(max) ? { ":max": max } : {}) } }));
    return true;
  } catch (err) { if (no(err)) return false; throw err; }
}
/** The visitor today: the scramble holds the day, so two days of one visitor cannot be told to be the same. */
const seenKey = (event) => ({ pk: `SEEN#${hex(scramble(`visitor ${today()}`, addressOf(event)))}`, sk: today() });
const visitorMay = async (own, event, what, max) => { if (!(await count(own, seenKey(event), what, max))) throw new Refused(SLOW, 429); };
const monthKey = (sub) => deskKey(sub, `MONTH#${today().slice(0, 7)}`);
/** Questions this month on a person's page, for their own Plan and billing page. */
export const asksThisMonth = async (own, sub) => (await get(own, monthKey(sub)))?.asks || 0;
const dayKey = (sub) => deskKey(sub, `DAY#${today()}`);
const get = async (own, k) => (await own.send(new GetCommand({ TableName: TABLE, Key: k }))).Item;


// ---- What is counted on a page (sitestats.mjs has the names) ----
/** Adds one to each name on today's row of a page, unless `cap` is reached. Many names are one write. */
async function add(own, sub, names, cap, max) {
  const all = [...new Set([...(cap ? [cap] : []), ...names])];
  if (!all.length) return false;
  try {
    await own.send(new UpdateCommand({ TableName: TABLE, Key: dayKey(sub), UpdateExpression: `SET expiresAt = if_not_exists(expiresAt, :x) ADD ${all.map((_, i) => `#n${i} :one`).join(", ")}`,
      ConditionExpression: cap ? "attribute_not_exists(#n0) OR #n0 < :max" : undefined, ExpressionAttributeNames: Object.fromEntries(all.map((n, i) => [`#n${i}`, n])),
      ExpressionAttributeValues: { ":one": 1, ":x": inDays(LIMITS.countDays), ...(cap ? { ":max": max } : {}) } }));
    return true;
  } catch (err) { if (no(err)) return false; throw err; }
}
/** How much one visitor did on one page today, `by` more. Answers the new number, or 0 when `max` is reached. The scramble holds the day and the page, so neither two days nor two pages of one visitor can be put together. */
async function hisDay(own, event, sub, what, by, max) {
  const k = { pk: `SEEN#${hex(scramble(`page ${today()} ${sub}`, addressOf(event)))}`, sk: today() };
  try {
    const out = await own.send(new UpdateCommand({ TableName: TABLE, Key: k, UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD #c :by", ConditionExpression: "attribute_not_exists(#c) OR #c < :max",
      ExpressionAttributeNames: { "#c": what }, ExpressionAttributeValues: { ":by": by, ":max": max, ":x": inDays(2) }, ReturnValues: "ALL_NEW" }));
    return out.Attributes[what];
  } catch (err) { if (no(err)) return 0; throw err; }
}
/** Whose page a handle is and which projects are on it, remembered for a minute so that counting does not read the whole page each time. */
const pages = new Map();
async function pageOf(own, handle) {
  const now = Date.now(), had = pages.get(handle);
  if (had && had.until > now) return had;
  const row = await publicRow(own, handle, false), one = { sub: row.sub, opens: row.opens || {}, until: now + LIMITS.countPageMs };
  if (pages.size >= 500) pages.clear();
  pages.set(handle, one);
  return one;
}
/** For the tests: nothing is remembered any more. */
export const forgetPages = () => pages.clear();
/**
 * A page says it was read: once for the visit, and then what was opened in it, as names. The answer is always the
 * same, so it tells nothing. What the browser calls itself is read to leave robots out and to tell a phone from a
 * computer, and is not kept.
 */
async function seen({ own, event }, body) {
  if (isBot(event) || typeof body.handle !== "string") return {};
  const { sub, opens } = await pageOf(own, body.handle.trim().toLowerCase().slice(0, 40)), did = tidy(body, opens);
  if (body.visit === true) {
    const nth = await hisDay(own, event, sub, "visits", 1, LIMITS.visitsPerVisitor);
    if (!nth) return {};
    const { device } = whereOf(event);
    await add(own, sub, [...(nth === 1 ? ["people"] : []), `from#${sourceOf(body.from)}`, ...(device ? [`device#${device}`] : [])], "views", LIMITS.visitsPerPage);
  }
  if (did.length && await hisDay(own, event, sub, "did", did.length, LIMITS.didPerVisitor)) await add(own, sub, did, "marks", LIMITS.marksPerPage);
  return {};
}
const whoIs = (body) => (WHO.includes(body.as) ? body.as : "");

// ---- The stranger's side. `own` is the function's own sign-in (scope.publicTable) ----

/** A question, answered at once from the published page and nothing else. */
async function ask({ own, event, deps }, body) {
  const q = visitorQuestion(body);
  const row = await publicRow(own, body.handle);
  if (!row.chat?.ask) throw new Refused("Questions are not switched on here.");
  await visitorMay(own, event, "asks", LIMITS.asksPerVisitor);
  if (!(await count(own, dayKey(row.sub), "asks", LIMITS.asksPerPage, LIMITS.countDays))) throw new Refused(SLOW, 429);
  // what the person's plan gives a month, as it was when the page was last made. A visitor is not told about plans
  if (limitsOn() && !(await count(own, monthKey(row.sub), "asks", row.chat.most || PLANS.free.siteQuestions, 40))) throw new Refused(FULL, 429);
  const said = answer(row.page, row.chat, q);
  if (said.kind === "none") await unanswered(own, row.sub, q);
  try {
    const about = subjectOf(row.page, row.chat, q, said), id = about.slug && Object.hasOwn(row.opens || {}, about.slug) ? row.opens[about.slug] : "", as = whoIs(body);
    await add(own, row.sub, [`topic#${about.topic}`, ...(id ? [`about#${id}`] : []), ...about.skills.map((s) => `skill#${s.slice(0, 60)}`), ...(said.kind === "none" ? ["none"] : []), ...(as ? [`asker#${as}`] : [])]);
  } catch (err) { console.error("site count error", err?.name || "error"); }
  // The quotes in a sentence or two (sitewords.mjs), which is given the question and the quotes and nothing else. Counted by the month on
  // its own, because that holds also while the limits of the plans are off: a model costs money.
  const phrased = said.kind === "quotes" && row.chat.words !== false && (await count(own, monthKey(row.sub), "words", row.chat.most || PLANS.free.siteQuestions, 40)) ? await inWords({ own, deps }, q, said.items, String(row.page.name || "").split(/\s+/)[0]) : "";
  return { answer: phrased ? { ...said, phrased } : said, write: row.chat.write === true };
}
/** A question nobody could answer, kept once with how often it was asked, and never who asked. */
async function unanswered(own, sub, q) {
  if (/\S@\S|\d[\d ()-]{7,}\d/.test(q)) return;   // an address or a phone number in it: that is somebody, not a question
  const id = createHash("sha256").update(q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()).digest("hex").slice(0, 16), k = deskKey(sub, `Q#${id}`);
  try {
    if (!(await get(own, k)) && !(await count(own, dayKey(sub), "kept", LIMITS.unansweredPerPage, LIMITS.countDays))) return;
    await own.send(new UpdateCommand({ TableName: TABLE, Key: k, UpdateExpression: "SET #q = if_not_exists(#q, :q), lastAt = :at, expiresAt = :x ADD #n :one",
      ExpressionAttributeNames: { "#q": "q", "#n": "n" }, ExpressionAttributeValues: { ":q": q, ":at": new Date().toISOString(), ":x": inDays(LIMITS.unansweredDays), ":one": 1 } }));
  } catch (err) { console.error("site question error", err?.name || "error"); }
}

/** Leaves one message at the person's door. The only write the function can make on the person's side, and only a new row. */
const leave = (own, sub, message, more) => own.send(new PutCommand({ TableName: TABLE, ConditionExpression: "attribute_not_exists(pk)",
  Item: { ...message, ...more, ...dropKey(sub, message.id), expiresAt: inDays(LIMITS.talkDays) } }));
const strangerWire = (t) => ({ name: t.to, handle: t.handle, state: t.state === "open" ? "open" : "closed", quiet: t.quiet === true, full: t.messages.length >= LIMITS.talkMessages,
  messages: t.messages.map((m) => ({ at: m.at, from: m.from === "person" ? "person" : "visitor", text: m.text })) });
const blockKeys = (sub, email, by) => [email && deskKey(sub, `BLOCK#${hex(scramble(`email ${sub}`, email))}`), by && deskKey(sub, `BLOCK#${by}`)].filter(Boolean);
const byOf = (sub, event) => hex(scramble(`by ${sub}`, addressOf(event)));

/** The first message: a new talk, and the private link to come back to it. */
async function write({ own, event, deps }, body) {
  if (body.website) return { sent: true };   // a field people never see; only bots fill it, and they are told nothing
  const as = whoIs(body), card = { ...visitorCard(body), ...(as ? { as } : {}) }, text = visitorText(body);
  const row = await publicRow(own, body.handle);
  if (!row.chat?.write) throw new Refused(CLOSED);
  if (process.env.TURNSTILE_SECRET && process.env.TURNSTILE_SITE_KEY && !(await (deps?.captcha || verifyCaptcha)(body.captcha))) throw new Refused("Please confirm you are not a robot, then try again.", 400, { captcha: true });
  await visitorMay(own, event, "talks", LIMITS.talksPerVisitor);
  const { sub } = row, by = byOf(sub, event), blocks = blockKeys(sub, card.email, by);
  if ((await Promise.all(blocks.map((k) => get(own, k)))).some(live)) throw new Refused(CLOSED);
  // how often one address wrote to one page today, whoever typed it
  if (!(await count(own, { pk: `SEEN#${hex(scramble(`sender ${today()} ${sub}`, card.email))}`, sk: today() }, "talks", LIMITS.talksPerSender))) throw new Refused(CLOSED);
  if (!(await count(own, dayKey(sub), "talks", LIMITS.talksPerPage, LIMITS.countDays))) throw new Refused(CLOSED);

  const at = new Date().toISOString(), id = newId(at), secret = secretOf(id), hash = hashOf(secret);
  const message = { id: newId(at), at, text };
  const talk = { ...linkKey(hash), sub, talk: id, to: row.page.name || row.page.handle, handle: row.page.handle, by, state: "open", rev: 1, messages: [{ ...message, from: "visitor" }], createdAt: at, expiresAt: inDays(LIMITS.talkDays) };
  await own.send(new PutCommand({ TableName: TABLE, Item: talk, ConditionExpression: "attribute_not_exists(pk)" }));
  try { await leave(own, sub, message, { talk: id, first: true, ...card, ...(card.company ? {} : { company: undefined }) }); }
  catch (err) { await own.send(new DeleteCommand({ TableName: TABLE, Key: linkKey(hash) })).catch(() => {}); throw err; }
  if (as) try { await add(own, sub, [`writer#${as}`]); } catch (err) { console.error("site count error", err?.name || "error"); }
  return { sent: true, secret, talk: strangerWire(talk) };
}

async function talkOf(own, body) {
  if (typeof body.secret !== "string" || !SECRET.test(body.secret)) throw new Refused(NO_TALK, 400);
  const row = await get(own, linkKey(hashOf(body.secret)));
  if (!live(row)) throw new Refused(NO_TALK, 400);
  return row;
}
/** Adds a message to the stranger's copy, only if nobody changed it meanwhile. Answers the row, or null. */
async function append(own, row, message, more = {}) {
  const next = { messages: [...row.messages, message], rev: row.rev + 1, expiresAt: inDays(LIMITS.talkDays), ...more };
  return change(own, row, next);
}
async function change(own, row, next) {
  try {
    await own.send(new PutCommand({ TableName: TABLE, Item: { ...row, ...next }, ConditionExpression: "#rev = :was", ExpressionAttributeNames: { "#rev": "rev" }, ExpressionAttributeValues: { ":was": row.rev } }));
    return { ...row, ...next };
  } catch (err) { if (no(err)) return null; throw err; }
}

async function openTalk({ own, event }, body) {
  await visitorMay(own, event, "opens", LIMITS.opensPerVisitor);
  return { talk: strangerWire(await talkOf(own, body)) };
}
async function say({ own, event }, body) {
  const text = visitorText(body);
  await visitorMay(own, event, "says", LIMITS.saysPerVisitor);
  for (let tries = 0; tries < 4; tries++) {
    const row = await talkOf(own, body);
    if (row.state !== "open") throw new Refused(CLOSED);
    if (row.messages.length >= LIMITS.talkMessages) throw new Refused("This talk is full. Start a new one from the page.");
    if (tries === 0 && !(await count(own, dayKey(row.sub), "says", LIMITS.saysPerPage, LIMITS.countDays))) throw new Refused(CLOSED);
    const at = new Date().toISOString(), message = { id: newId(at), at, text };
    const next = await append(own, row, { ...message, from: "visitor" });
    if (!next) continue;   // the person answered at the same moment: read it again
    await leave(own, row.sub, message, { talk: row.talk });
    return { talk: strangerWire(next) };
  }
  throw new Refused("That did not work. Try again.", 429);
}
/** The one who holds the link wants no more email about this talk, or wants it again. */
async function quiet({ own, event }, body) {
  await visitorMay(own, event, "opens", LIMITS.opensPerVisitor);
  if (typeof body.quiet !== "boolean") throw new Refused("Invalid request.", 400);
  const row = await talkOf(own, body);
  const next = await change(own, row, { quiet: body.quiet, rev: row.rev + 1 });
  if (!next) throw new Refused("That did not work. Try again.", 429);
  return { talk: strangerWire(next) };
}
/** Every route that needs no sign-in, POST only. handler.mjs sends nothing else here. */
export const OPEN = { "public-ask": ask, "public-write": write, "public-talk": openTalk, "public-say": say, "public-quiet": quiet, "public-seen": seen };
const OFF = { "public-ask": "Questions are not switched on here.", "public-seen": "Not counted here." };
export async function visitor(route, own, event, deps, body) {
  if (!chatOn()) throw new Refused(OFF[route] || CLOSED);
  return OPEN[route]({ own, event, deps }, body);
}

// ---- The person's side. `ctx.db` is their narrowed sign-in; `ctx.own()` is the function's own shelves ----

const talkKey = (sub, id) => keyOf(sub, `TALK#${id}`);
const idOf = (body) => { if (typeof body?.id !== "string" || !ID.test(body.id)) throw new Refused(NO_TALK, 400); return body.id; };
const need = () => { if (!chatOn()) throw new Refused("Messages from your website are not switched on yet."); };
const headWire = (t) => ({ id: t.id, name: t.name, email: t.email, company: t.company || "", as: t.as || "", state: t.state, unread: t.unread === true, lastAt: t.lastAt, createdAt: t.createdAt,
  answered: t.messages.some((m) => m.from === "person"), count: t.messages.length, last: { from: t.messages.at(-1)?.from || "visitor", text: (t.messages.at(-1)?.text || "").slice(0, 160) } });
const talkWire = (t) => ({ ...headWire(t), messages: t.messages, full: t.messages.length >= LIMITS.talkMessages });

/** Rows of one partition as this person, newest first, whole pages until `max`. */
async function rowsOf(db, pk, prefix, max) {
  const items = [];
  let start;
  do {
    const out = await db.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: prefix ? "pk = :pk AND begins_with(sk, :e)" : "pk = :pk",
      ExpressionAttributeValues: prefix ? { ":pk": pk, ":e": prefix } : { ":pk": pk }, ScanIndexForward: false, Limit: max - items.length, ExclusiveStartKey: start }));
    items.push(...(out.Items || []));
    start = out.LastEvaluatedKey;
  } while (start && items.length < max);
  return items;
}
const mine = async ({ db, sub }, id) => { const t = (await db.send(new GetCommand({ TableName: TABLE, Key: talkKey(sub, id) }))).Item; return live(t) ? t : null; };
/** Writes a talk of the person's, only if it is still as it was read. */
async function keep({ db, sub }, t, next, fresh = false) {
  const row = { ...t, ...next, ...talkKey(sub, t.id), rev: (t.rev || 0) + 1, expiresAt: inDays(LIMITS.talkDays) };
  try {
    await db.send(new PutCommand({ TableName: TABLE, Item: row, ...(fresh ? { ConditionExpression: "attribute_not_exists(pk)" }
      : { ConditionExpression: "#rev = :was", ExpressionAttributeNames: { "#rev": "rev" }, ExpressionAttributeValues: { ":was": t.rev } }) }));
    return row;
  } catch (err) { if (no(err)) return null; throw err; }
}
/** The same, reading it again when something else changed it first. `make` answers what changes, or null for nothing. */
async function alter(ctx, id, make) {
  for (let tries = 0; tries < 4; tries++) {
    const t = await mine(ctx, id);
    if (!t) throw new Refused(NO_TALK, 400);
    const next = make(t);
    if (!next) return t;
    const row = await keep(ctx, t, next);
    if (row) return row;
  }
  throw new Refused("That did not work. Try again.", 429);
}

/**
 * Takes in what strangers left at the door: each message goes into its talk, and is told once in the
 * notifications. Done with the person's own sign-in, whenever they look at their notifications or their inbox.
 */
export async function takeIn(ctx) {
  if (!chatOn()) return;
  const { db, sub } = ctx, waiting = (await rowsOf(db, dropKey(sub).pk, "", 200)).reverse(), talks = new Map();
  for (const d of waiting) { if (!talks.has(d.talk)) talks.set(d.talk, []); talks.get(d.talk).push(d); }
  for (const [id, drops] of talks) {
    if (!ID.test(String(id))) continue;
    for (let tries = 0; tries < 4; tries++) {
      const old = await mine(ctx, id), first = drops.find((d) => d.first);
      if (!old && !first) break;   // a talk the person has removed: what comes after it is not kept
      if (old && (old.state === "blocked" || old.state === "reported")) break;
      const t = old || { id, name: first.name, email: first.email, company: first.company, ...(WHO.includes(first.as) ? { as: first.as } : {}), state: "open", messages: [], createdAt: first.at };
      const have = new Set(t.messages.map((m) => m.id)), fresh = drops.filter((d) => !have.has(d.id)).map((d) => ({ id: d.id, at: d.at, from: "visitor", text: d.text }));
      if (!fresh.length) break;
      const messages = [...t.messages, ...fresh].sort((a, b) => (a.at < b.at ? -1 : 1)).slice(0, LIMITS.talkMessages);
      if (!(await keep(ctx, t, { messages, unread: true, lastAt: messages.at(-1).at }, !old))) continue;
      await note(ctx, { id: fresh.at(-1).id, kind: "talk", title: `${t.name} wrote to you from your website`, body: fresh.at(-1).text.slice(0, 140), screen: "inbox", ref: id });
      break;
    }
    await Promise.all(drops.map((d) => db.send(new DeleteCommand({ TableName: TABLE, Key: dropKey(sub, d.sk) }))));
  }
}
/** For the notifications: never in their way (the table may not be there yet). */
export async function fromTalks(ctx) {
  try { await takeIn(ctx); } catch (err) { console.error("site talk error", err?.name || "error"); }
}

export async function talksRead(ctx) {
  if (!chatOn()) return { on: false, mail: false, talks: [], unread: 0 };
  await takeIn(ctx);
  const talks = (await rowsOf(ctx.db, keyOf(ctx.sub).pk, "TALK#", LIMITS.talks)).filter(live).sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
  return { on: true, mail: process.env.SITECHAT_MAIL === "on", talks: talks.map(headWire), unread: talks.filter((t) => t.unread === true).length };
}
export async function talkRead(ctx, query) {
  need();
  await takeIn(ctx);
  const t = await mine(ctx, idOf(query));
  if (!t) throw new Refused(NO_TALK, 400);
  return { talk: talkWire(t) };
}
export async function talkMark(ctx, body) {
  need();
  return { talk: headWire(await alter(ctx, idOf(body), (t) => (t.unread ? { unread: false } : null))) };
}

/** The stranger's copy of a talk of this person's. The link is found from the person's own row, never from the request. */
const theirs = async (ctx, t) => { const row = await get(ctx.own(), linkKey(hashOf(secretOf(t.id)))); return live(row) && row.sub === ctx.sub ? row : null; };

export async function talkReply(ctx, body) {
  need();
  const id = idOf(body), text = replyText(body), own = ctx.own();
  const t = await mine(ctx, id);
  if (!t) throw new Refused(NO_TALK, 400);
  if (t.state !== "open") throw new Refused(t.state === "closed" ? "This talk is closed. Open it again to answer." : "You blocked this sender. Unblock them to answer.");
  if (!(await bump(ctx.db, ctx.sub, "talks", LIMITS.repliesPerDay))) throw new Refused(`That is ${LIMITS.repliesPerDay} answers today, which is the limit. Write again tomorrow.`, 429);
  const at = new Date().toISOString(), message = { id: newId(at), at, from: "person", text };
  // their copy first: what the person sees as sent has then really arrived
  let link;
  for (let tries = 0; tries < 4 && !link; tries++) {
    const row = await theirs(ctx, t);
    if (!row) throw new Refused("The other side of this talk is gone, so an answer cannot reach them.");
    if (row.messages.length >= LIMITS.talkMessages) throw new Refused("This talk is full. It cannot take more messages.");
    link = await append(own, row, message);
  }
  if (!link) throw new Refused("That did not work. Try again.", 429);
  const row = await alter(ctx, id, (now) => ({ messages: [...now.messages, message].sort((a, b) => (a.at < b.at ? -1 : 1)).slice(0, LIMITS.talkMessages), unread: false, lastAt: at }));
  return { talk: talkWire(row), mailed: await tell(ctx, row, link) };
}
/**
 * "There is an answer" by email: only ever as a result of the person's own answer, a few per talk and per
 * day, never twice in half an hour, and never once the reader said no. The email holds no word of the talk.
 */
async function tell(ctx, t, link) {
  if (process.env.SITECHAT_MAIL !== "on" || link.quiet === true) return false;
  if ((t.mails || 0) >= LIMITS.mailsPerTalk || Date.now() - Date.parse(t.mailedAt || 0) < LIMITS.mailEveryMs) return false;
  try {
    if (!(await bump(ctx.db, ctx.sub, "mails", LIMITS.mailsPerDay))) return false;
    await alter(ctx, t.id, (now) => ({ mails: (now.mails || 0) + 1, mailedAt: new Date().toISOString() }));   // counted before it is sent: a failure never sends twice
    await (ctx.deps?.letter || sendLetter)({ to: t.email, name: link.to, handle: link.handle, secret: secretOf(t.id) });
    return true;
  } catch (err) { console.error("site mail error", err?.name || "error"); return false; }
}

const STATES = ["open", "closed", "blocked", "reported"];
/** Closed: no more messages in this talk. Blocked: that sender cannot write again. Reported: blocked, and sent to the team to look at. */
export async function talkState(ctx, body) {
  need();
  const id = idOf(body), own = ctx.own();
  if (!STATES.includes(body.state)) throw new Refused("Unknown state.");
  const t = await mine(ctx, id);
  if (!t) throw new Refused(NO_TALK, 400);
  const stop = body.state === "blocked" || body.state === "reported", link = await theirs(ctx, t);
  const [email, address] = blockKeys(ctx.sub, t.email, link?.by);
  // the block is in place before the person is told it is
  if (stop) {
    await own.send(new PutCommand({ TableName: TABLE, Item: { ...email, at: new Date().toISOString() } }));
    if (address) await own.send(new PutCommand({ TableName: TABLE, Item: { ...address, at: new Date().toISOString(), expiresAt: inDays(LIMITS.blockAddressDays) } }));
  } else if (t.state === "blocked" || t.state === "reported") await Promise.all([email, address].filter(Boolean).map((k) => own.send(new DeleteCommand({ TableName: TABLE, Key: k }))));
  await settleLink(ctx, t, { state: body.state === "open" ? "open" : "closed" });
  const reported = body.state === "reported" && t.state !== "reported";
  const row = await alter(ctx, id, (now) => (now.state === body.state ? null : { state: body.state, unread: false }));
  let told = false;
  if (reported) {
    const words = t.messages.filter((m) => m.from === "visitor").at(-1)?.text || "";
    try { await supportWrite(ctx, { text: `I report a message from my website.\nFrom: ${t.name}${t.company ? `, ${t.company}` : ""}, ${t.email}\n\n${words}` }); told = true; }
    catch (err) { console.error("site report error", err?.name || "error"); }
  }
  return { talk: talkWire(row), ...(body.state === "reported" ? { told: told || t.state === "reported" } : {}) };
}
/** Changes the stranger's copy, whatever else happens to it at that moment. */
async function settleLink(ctx, t, next) {
  for (let tries = 0; tries < 4; tries++) {
    const row = await theirs(ctx, t);
    if (!row || (await change(ctx.own(), row, { ...next, rev: row.rev + 1 }))) return;
  }
  throw new Refused("That did not work. Try again.", 429);
}
/** Removes a talk on both sides. A block of its sender stays. */
export async function talkRemove(ctx, body) {
  need();
  const t = await mine(ctx, idOf(body));
  if (t) await drop(ctx, t);
  return {};
}
async function drop(ctx, t) {
  await ctx.own().send(new DeleteCommand({ TableName: TABLE, Key: linkKey(hashOf(secretOf(t.id))) }));
  await ctx.db.send(new DeleteCommand({ TableName: TABLE, Key: talkKey(ctx.sub, t.id) }));
}

// ---- Counts, and questions nobody could answer ----
const SPANS = [1, 7, 30, 90];
/**
 * Some days of a person's page, and as many before them to compare with. `days` has only the days on which something
 * was counted. A day is a UTC day. `since` is the first of all those days with a count, "" when there is none.
 */
export async function statsRead(ctx, query) {
  const span = SPANS.includes(Number(query?.days)) ? Number(query.days) : 30, day = today(), start = daysBefore(day, span - 1), earlier = daysBefore(day, 2 * span - 1);
  if (!chatOn()) return { on: false, span, today: day, start, since: "", days: [], now: totals([]), before: totals([]), unanswered: [] };
  const desk = deskKey(ctx.sub, "").pk, [rows, asked] = await Promise.all([rowsOf(ctx.own(), desk, "DAY#", 2 * span), rowsOf(ctx.own(), desk, "Q#", 500)]);
  const at = (r) => r.sk.slice(4), now = rows.filter((r) => at(r) >= start), before = rows.filter((r) => at(r) >= earlier && at(r) < start);
  const seenThen = [...before, ...now].map(at).sort()[0] || "", sums = totals(now);
  return { on: true, span, today: day, start, since: seenThen, days: now.map(dayOf).reverse(), now: sums, before: totals(before),
    views: sums.visits, asks: sums.asks, talks: sums.talks,   // for an app that was opened before this one was published
    unanswered: asked.filter(live).map((r) => ({ id: r.sk.slice(2), q: r.q, n: r.n, lastAt: r.lastAt })).sort((a, b) => b.n - a.n || (a.lastAt < b.lastAt ? 1 : -1)).slice(0, 50) };
}
export async function questionRemove(ctx, body) {
  need();
  if (typeof body.id !== "string" || !/^[0-9a-f]{16}$/.test(body.id)) throw new Refused("Invalid request.", 400);
  await ctx.own().send(new DeleteCommand({ TableName: TABLE, Key: deskKey(ctx.sub, `Q#${body.id}`) }));
  return {};
}

// ---- The copy of everything, and removing the account ----
export async function talksAll(ctx) {
  if (!chatOn()) return [];
  await takeIn(ctx);
  return (await rowsOf(ctx.db, keyOf(ctx.sub).pk, "TALK#", LIMITS.talks)).filter(live).map(talkWire);
}
/** Every talk on both sides, what waits at the door, and the desk. False when it ran out of time, to be called again. */
export async function talksForget(ctx, until) {
  if (!chatOn()) return true;
  const { db, sub } = ctx, own = ctx.own();
  for (;;) {
    const talks = await rowsOf(db, keyOf(sub).pk, "TALK#", 50);
    for (let i = 0; i < talks.length; i += 10) await Promise.all(talks.slice(i, i + 10).map((t) => drop(ctx, t)));
    const waiting = await rowsOf(db, dropKey(sub).pk, "", 100);
    await Promise.all(waiting.map(async (d) => {
      if (d.first) await own.send(new DeleteCommand({ TableName: TABLE, Key: linkKey(hashOf(secretOf(d.talk))) }));
      await db.send(new DeleteCommand({ TableName: TABLE, Key: dropKey(sub, d.sk) }));
    }));
    const desk = await rowsOf(own, deskKey(sub, "").pk, "", 100);
    await Promise.all(desk.map((r) => own.send(new DeleteCommand({ TableName: TABLE, Key: deskKey(sub, r.sk) }))));
    if (!talks.length && !waiting.length && !desk.length) return true;
    if (Date.now() > until) return false;
  }
}
