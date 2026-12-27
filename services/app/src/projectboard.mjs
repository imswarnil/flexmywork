// The leaderboard: flexmywork.com/leaderboard, and its number 1, promoted on the site and in the app. This file holds what
// is shared: the table flexmywork-projects, who stands where, and the counting. A person's own listing is
// listings.mjs; the rules and their numbers are boost-rules.mjs.
//
//   CHECK        / <card>    what a person sent in, waiting for us or decided. Put here by listings.mjs, decided in the console
//   LIVE         / <card>    a card we approved. Only the console can put one here: this function's role may read and delete it
//   WEEK#<monday>/ <boost>   a boost that was paid. Only the billing function can put one here
//   COUNT#<card> / <day>     views and clicks of one day: numbers, about nobody
//   MARK#<hash>  / <day>     which cards one visitor was counted for today. The hash holds the day and a key kept only
//                            in the function's settings (PROJECTS_KEY), so it names nobody and two days cannot be tied. Two days
//
// Reached with the function's own sign-in, never with a person's. Without PROJECTS_KEY none of this is switched
// on (infra/create-projects.sh). Whose card it is (`owner`) never leaves the server. Nothing about a viewer
// is used to choose what they see: the board is the same for everyone, and the promoted project is its first.
import { GetCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { createHmac } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";
import { today } from "./store.mjs";
import { HANDLE, PROJECTS_TABLE as TABLE, TABLE as APP_TABLE, handleKey } from "./scope.mjs";
import { BOOST, standing, weekBefore, weekEnds, weekOf } from "./boost-rules.mjs";
import { addressOf } from "./sitechat.mjs";
import { isBot } from "../../api/src/signals.mjs";

const key = () => process.env.PROJECTS_KEY || "";
export const boardOn = () => !!key();
export const CARD = /^[0-9a-f]{16}$/;
const inDays = (n) => Math.floor(Date.now() / 1000) + n * 86400;
const no = (err) => err?.name === "ConditionalCheckFailedException";

/** Which payments count: real ones on the live site, test ones only where a setting says so (staging). */
const counts = () => (process.env.BILLING_ENVIRONMENT === "live_mode" ? "live_mode" : process.env.PROJECTS_SHOW_TEST === "yes" ? "test_mode" : "none");

export const row = async (own, pk, sk) => (await own.send(new GetCommand({ TableName: TABLE, Key: { pk, sk } }))).Item;
export async function shelf(own, pk, max = Infinity) {
  const items = [];
  let start;
  do {
    const out = await own.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": pk }, ScanIndexForward: false, ExclusiveStartKey: start }));
    items.push(...(out.Items || [])); start = out.LastEvaluatedKey;
  } while (start && items.length < max);
  return items;
}

/** The maker's page, only while it is published and still theirs: a card may be older than the address on it. */
async function pageOf(own, card) {
  if (!HANDLE.test(card.handle || "")) return "";
  const r = (await own.send(new GetCommand({ TableName: APP_TABLE, Key: handleKey(card.handle) }))).Item;
  return r?.published === true && r.sub === card.owner ? card.handle : "";
}
/** What anyone may see of a card. */
const shown = (c, more) => ({ id: c.id, name: c.name, line: c.line, link: c.link, icon: c.icon, tech: c.tech || [], handle: c.handle || "", since: c.liveAt, ...more });

let kept = null;
/** Tests, and nothing else. */
export const forgetBoard = () => { kept = null; };
/** The board as it is now, whole, with owners: for this server's use. Read at most once a minute. */
export async function board(own) {
  const week = weekOf();
  if (kept && kept.week === week && Date.now() < kept.until) return kept;
  const [live, now, before] = await Promise.all([shelf(own, "LIVE", LIMITS.boardRead), shelf(own, `WEEK#${week}`), shelf(own, `WEEK#${weekBefore(week)}`)]);
  const cards = new Map(live.map((c) => [c.sk, c])), env = counts();
  const top = standing(now, env).filter((s) => cards.has(s.project)).map((s, i) => ({ card: cards.get(s.project), cents: s.cents, place: i + 1 }));
  const boosted = new Set(top.map((t) => t.card.id));
  const rest = live.filter((c) => !boosted.has(c.id)).sort((a, b) => (a.liveAt < b.liveAt ? 1 : -1)).map((card) => ({ card, cents: 0, place: 0 }));
  const all = [...top, ...rest], items = all.slice(0, LIMITS.boardCards);
  const past = standing(before, env).slice(0, 3).map((s, i) => ({ card: cards.get(s.project), cents: s.cents, place: i + 1 })).filter((p) => p.card);
  const pages = new Map(await Promise.all([...new Set([...items, ...past].map((i) => i.card))].map(async (c) => [c.id, await pageOf(own, c).catch(() => "")])));
  for (const i of [...items, ...past]) i.card = { ...i.card, handle: pages.get(i.card.id) };
  return (kept = { week, until: Date.now() + LIMITS.boardSeconds * 1000, all, items, past, ids: new Map(live.map((c) => [c.id, c.owner])) });
}

/** `GET public-projects`, for anyone. */
export async function boardRead(own) {
  const base = { week: weekOf(), ends: weekEnds(weekOf()), rate: BOOST.inrPerUsd };
  if (!boardOn()) return { on: false, ...base, total: 0, items: [], past: [] };
  const b = await board(own);
  const say = (i) => shown(i.card, { cents: i.cents, place: i.place });
  return { on: true, ...base, total: b.all.length, items: b.items.map(say), past: b.past.map(say) };
}

/** Where one card stands now. `of` is how many are boosted this week. */
export async function placeOf(own, id) {
  const b = await board(own), at = b.all.find((i) => i.card.id === id);
  return at ? { place: at.place, cents: at.cents, of: b.all.filter((i) => i.cents).length, total: b.all.length } : null;
}

// ---- Counting ----
const KINDS = { board: "seenBoardPerDay", app: "seenAppPerDay", click: "seenClicksPerDay", maker: "seenClicksPerDay" };
/**
 * Adds one to `kind` for each card this visitor was not counted for today. `who` is their address or their account,
 * which only goes into the scramble. The write that remembers them also says what it held before, so two calls at once cannot count twice.
 */
async function count(own, who, kind, ids) {
  const name = createHmac("sha256", key()).update(`${kind} ${today()}|${who}`).digest("hex").slice(0, 32);
  let before;
  try {
    before = (await own.send(new UpdateCommand({ TableName: TABLE, Key: { pk: `MARK#${name}`, sk: today() }, UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD #ids :ids",
      ConditionExpression: "attribute_not_exists(#ids) OR size(#ids) < :max", ExpressionAttributeNames: { "#ids": "ids" },
      ExpressionAttributeValues: { ":x": inDays(2), ":ids": new Set(ids), ":max": LIMITS[KINDS[kind]] }, ReturnValues: "UPDATED_OLD" }))).Attributes?.ids;
  } catch (err) { if (no(err)) return 0; throw err; }   // more than a person looks at in a day: the rest is not counted
  const fresh = ids.filter((id) => !before?.has(id));
  await Promise.all(fresh.map((id) => own.send(new UpdateCommand({ TableName: TABLE, Key: { pk: `COUNT#${id}`, sk: today() }, UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD #k :one",
    ExpressionAttributeNames: { "#k": kind }, ExpressionAttributeValues: { ":x": inDays(LIMITS.countDays), ":one": 1 } }))));
  return fresh.length;
}
const askedFor = (body, kinds) => {
  if (!kinds.includes(body.what) || !Array.isArray(body.ids) || !body.ids.length || body.ids.length > LIMITS.seenAtOnce || body.ids.some((id) => typeof id !== "string" || !CARD.test(id))) throw new Refused("Invalid request.", 400);
  return [...new Set(body.ids)];
};
/** `POST public-project-seen` { what: board | click | maker, ids }: cards that were on somebody's screen, or were pressed. The answer never says whether it counted. */
export async function seen(own, event, body) {
  const ids = askedFor(body, ["board", "click", "maker"]);
  if (!boardOn() || isBot(event)) return {};
  const live = (await board(own)).ids, here = ids.filter((id) => live.has(id));
  if (here.length) await count(own, `address ${addressOf(event)}`, body.what, here);
  return {};
}

// ---- The one promoted project, in the app ----
/** `GET promoted`: the first on the board, the same for everyone, or null while it is empty. `cents` 0: nobody paid, and the app must
 *  not call it promoted. `mine` so that a maker is told, not counted. */
export async function promotedRead(ctx) {
  if (!boardOn()) return { item: null, week: weekOf() };
  const b = await board(ctx.own()), top = b.items[0];
  return { item: top ? { ...shown(top.card, { cents: top.cents, place: 1 }), mine: top.card.owner === ctx.sub } : null, week: b.week };
}
/** `POST promoted-seen` { what: app | click | maker, ids: [card] } from the app. A maker's own look is not counted. */
export async function promotedSeen(ctx, body) {
  const [id] = askedFor(body, ["app", "click", "maker"]);
  if (!boardOn()) return {};
  const top = (await board(ctx.own())).items[0];
  if (top && top.card.id === id && top.card.owner !== ctx.sub) await count(ctx.own(), `account ${ctx.sub}`, body.what, [id]);
  return {};
}
