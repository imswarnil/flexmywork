// The support chat: a person writes to the team and reads what the team answered. It lives in its own
// table (flexmywork-support) because the admin API reads and answers there, and the admin API must never
// have a way into the app table. The app API reaches it as the signed-in person only: the same narrowed
// sign-in, the same key (scope.keyOf), so one person can never read another's thread.
// The row shapes are a contract with the admin API: services/app/API.md, "Support table".
// Never log a message, an address or an id.
import { GetCommand, PutCommand, UpdateCommand, DeleteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { randomBytes } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused, supportFields } from "./check.mjs";
import { SUPPORT_TABLE as TABLE, keyOf } from "./scope.mjs";
import { bump } from "./store.mjs";

const wire = (m) => ({ id: m.id, at: m.at, from: m.from === "team" ? "team" : "person", text: m.text || "" });
const threadWire = (t) => ({ status: ["open", "answered", "closed"].includes(t?.status) ? t.status : "none", unread: t?.unreadForPerson === true, lastAt: t?.lastAt || "" });

export const threadRow = async ({ db, sub }) => (await db.send(new GetCommand({ TableName: TABLE, Key: keyOf(sub, "THREAD") }))).Item;

/** This person's messages, newest first, up to `max`. */
async function messages({ db, sub }, max) {
  const items = [];
  let start;
  do {
    const out = await db.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: "pk = :pk AND begins_with(sk, :e)",
      ExpressionAttributeValues: { ":pk": keyOf(sub).pk, ":e": "MSG#" }, ScanIndexForward: false, Limit: max - items.length, ExclusiveStartKey: start }));
    items.push(...(out.Items || []));
    start = out.LastEvaluatedKey;
  } while (start && items.length < max);
  return items;
}

export async function supportRead(ctx) {
  const [thread, list] = await Promise.all([threadRow(ctx), messages(ctx, LIMITS.supportPage)]);
  return { thread: threadWire(thread), messages: list.reverse().map(wire) };
}

export async function supportWrite(ctx, body) {
  const { db, sub } = ctx, f = supportFields(body);
  if (!(await bump(db, sub, "support", LIMITS.supportPerDay))) throw new Refused(`That is ${LIMITS.supportPerDay} messages today, which is the limit. Write again tomorrow.`, 429);
  const at = new Date().toISOString(), id = randomBytes(6).toString("hex");
  const message = { id, at, from: "person", text: f.text };
  await db.send(new PutCommand({ TableName: TABLE, Item: { ...message, ...keyOf(sub, `MSG#${at}#${id}`) } }));
  // the address comes from the checked sign-in token, never from the request: it is how the team knows who wrote
  const email = typeof ctx.email === "string" && ctx.email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(ctx.email) ? ctx.email : null;
  const out = await db.send(new UpdateCommand({
    TableName: TABLE, Key: keyOf(sub, "THREAD"),
    UpdateExpression: `SET #inbox = :inbox, #status = :open, lastAt = :at, lastFrom = :person, unreadForTeam = :yes, updatedAt = :at, createdAt = if_not_exists(createdAt, :at)${email ? ", #email = :email" : ""} ADD #count :one`,
    ExpressionAttributeNames: { "#inbox": "inbox", "#status": "status", "#count": "count", ...(email ? { "#email": "email" } : {}) },
    ExpressionAttributeValues: { ":inbox": "THREAD", ":open": "open", ":at": at, ":person": "person", ":yes": true, ":one": 1, ...(email ? { ":email": email } : {}) },
    ReturnValues: "ALL_NEW",
  }));
  return { message, thread: threadWire(out.Attributes) };
}

/** The person opened the chat: what the team wrote is no longer new to them. */
export async function supportMark({ db, sub }) {
  try {
    const out = await db.send(new UpdateCommand({ TableName: TABLE, Key: keyOf(sub, "THREAD"), UpdateExpression: "SET unreadForPerson = :no",
      ConditionExpression: "attribute_exists(pk)", ExpressionAttributeValues: { ":no": false }, ReturnValues: "ALL_NEW" }));
    return { thread: threadWire(out.Attributes) };
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") return { thread: threadWire() };   // never wrote: nothing to mark
    throw err;
  }
}

/** Every row of this person in the support table, for the export. */
export async function supportAll(ctx) {
  return (await messages(ctx, 2000)).reverse().map(wire);
}

/** Deletes this person's messages and thread. Answers false when it ran out of time, to be called again. */
export async function supportForget({ db, sub }, until) {
  for (;;) {
    const out = await db.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": keyOf(sub).pk }, ScanIndexForward: false, Limit: 100 }));
    const items = (out.Items || []).filter((r) => r.sk !== "SHUT");   // the team's mark on an account it switched off stays (grants.mjs)
    if (!items.length) return true;
    for (let i = 0; i < items.length; i += 25) await Promise.all(items.slice(i, i + 25).map((r) => db.send(new DeleteCommand({ TableName: TABLE, Key: keyOf(sub, r.sk) }))));
    if (Date.now() > until) return false;
  }
}
