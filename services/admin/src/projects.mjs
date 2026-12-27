// The project board (services/app/src/projectboard.mjs): what people send in, our yes or no, and what was
// paid this week and last. The table flexmywork-projects; this function is the only one that may put a card up.
//
//   CHECK / <card>   { owner, state: waiting | live | refused | hidden, shown, next?, card?, reason, sentAt, decidedAt, liveAt }
//   LIVE  / <card>   what everybody sees. It is there only while `shown` is true
//   WEEK#<monday> / <boost>   { project, cents, at, env }, written by the billing function
//
// A decision names the moment the card was sent in (`sentAt`), so a card that was changed after we looked at it
// cannot slip through. Who made a project is shown here, to the owner of the site only, and is never on the board.
import { DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { bad, db, gone, line, no, ok } from "./kit.mjs";
import { BOOST, standing, weekBefore, weekEnds, weekOf } from "../../app/src/boost-rules.mjs";

export const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "flexmywork-projects";
const CARD = /^[0-9a-f]{16}$/;
const notThere = (err) => ["ResourceNotFoundException", "AccessDeniedException"].includes(err?.name);
const one = async (pk, sk) => (await db.send(new GetCommand({ TableName: PROJECTS_TABLE, Key: { pk, sk }, ConsistentRead: true }))).Item;
async function shelf(pk) {
  const items = [];
  let start;
  do {
    const out = await db.send(new QueryCommand({ TableName: PROJECTS_TABLE, KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": pk }, ExclusiveStartKey: start }));
    items.push(...(out.Items || [])); start = out.LastEvaluatedKey;
  } while (start);
  return items;
}
const card = (c) => c && { name: c.name, line: c.line, link: c.link, icon: c.icon, tech: c.tech || [], handle: c.handle || "" };
export const checkRows = () => shelf("CHECK");

/** `GET projects`. `people` gives everyone we know, to put an address to an account. */
export async function projectsRead({ people }) {
  let rows, weeks;
  const week = weekOf(), last = weekBefore(week);
  try { [rows, ...weeks] = await Promise.all([checkRows(), shelf(`WEEK#${week}`), shelf(`WEEK#${last}`)]); }
  catch (err) { if (notThere(err)) return ok({ ready: false, projects: [], boosts: [], week, rate: BOOST.inrPerUsd }); throw err; }
  const who = new Map(rows.length ? (await people().catch(() => [])).filter((p) => p.accountId).map((p) => [p.accountId, p]) : []);
  const names = new Map(rows.map((r) => [r.sk, (r.card || r.next)?.name || ""])), env = process.env.BILLING_ENVIRONMENT === "live_mode" ? "live_mode" : undefined;
  const now = new Map(standing(weeks[0], env).map((s, i) => [s.project, { cents: s.cents, place: i + 1 }]));
  return ok({
    ready: true, week, ends: weekEnds(week), rate: BOOST.inrPerUsd,
    projects: rows.map((r) => { const p = who.get(r.owner); return { id: r.sk, state: r.state, shown: r.shown === true, card: card(r.card), next: card(r.next), reason: r.reason || "", sentAt: r.sentAt, decidedAt: r.decidedAt || "", email: p?.email || "", name: p?.name || "", cents: now.get(r.sk)?.cents || 0, place: now.get(r.sk)?.place || 0 }; })
      .sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1)),
    boosts: weeks.flatMap((list, i) => list.map((b) => ({ id: b.sk, project: b.project, name: names.get(b.project) || "", cents: b.cents, at: b.at, test: b.env !== "live_mode", week: i ? last : week }))).sort((a, b) => (a.at < b.at ? 1 : -1)),
  });
}

async function set(id, fields, remove, when, values = {}) {
  const names = { "#sentAt": "sentAt", "#state": "state" }, v = { ...values }, sets = Object.entries(fields).map(([k, x]) => { names[`#${k}`] = k; v[`:${k}`] = x; return `#${k} = :${k}`; });
  for (const k of remove) names[`#${k}`] = k;
  return (await db.send(new UpdateCommand({ TableName: PROJECTS_TABLE, Key: { pk: "CHECK", sk: id }, UpdateExpression: `SET ${sets.join(", ")}${remove.length ? ` REMOVE ${remove.map((k) => `#${k}`).join(", ")}` : ""}`, ConditionExpression: when, ExpressionAttributeNames: names, ExpressionAttributeValues: v, ReturnValues: "ALL_NEW" }))).Attributes;
}
const takeDown = (id) => db.send(new DeleteCommand({ TableName: PROJECTS_TABLE, Key: { pk: "LIVE", sk: id } }));

const CHANGED = "This project was changed or taken back while you looked. Load the page again.";
/** `POST project-decide` { id, sentAt, do: approve | refuse | hide, reason }. A reason is shown to the person who made it. */
export async function projectDecide(body) {
  const { id, sentAt } = body, act = body.do, reason = line(body.reason, 300);
  if (typeof id !== "string" || !CARD.test(id) || !["approve", "refuse", "hide"].includes(act)) return bad("Invalid request.");
  if (act !== "approve" && !reason) return no("Say why. The person reads it.");
  const row = await one("CHECK", id), decidedAt = new Date().toISOString();
  if (!row || row.sentAt !== sentAt) return no(CHANGED);
  const at = { ":seen": sentAt }, same = "#sentAt = :seen";
  try {
    if (act === "hide") {   // down first: whatever happens after this, nobody sees it
      await takeDown(id);
      await set(id, { state: "hidden", shown: false, reason, decidedAt }, ["next"], `${same} AND attribute_exists(#state)`, at);
      return ok({ done: "hidden" });
    }
    if (act === "refuse") {   // a card of theirs that we approved before stays up
      if (row.state !== "waiting") return no(CHANGED);
      await set(id, { state: "refused", reason, decidedAt }, ["next"], `${same} AND #state = :was`, { ...at, ":was": "waiting" });
      return ok({ done: "refused" });
    }
    const up = row.next || (row.state === "live" ? row.card : null);   // live already: puts it up again when that failed the first time
    if (!up) return no(CHANGED);
    const liveAt = row.liveAt || decidedAt;   // a change does not make a project new again
    await set(id, { state: "live", shown: true, card: up, decidedAt, liveAt }, ["next", "reason"], `${same} AND #state = :was`, { ...at, ":was": row.state });
    await db.send(new PutCommand({ TableName: PROJECTS_TABLE, Item: { pk: "LIVE", sk: id, id, owner: row.owner, ...card(up), liveAt } }));
    if ((await one("CHECK", id))?.shown !== true) { await takeDown(id); return no(CHANGED); }   // taken back in that very moment
    return ok({ done: "live" });
  } catch (err) { if (gone(err)) return no(CHANGED); throw err; }
}
