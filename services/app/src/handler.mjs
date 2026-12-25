// Flexmywork app API. One Lambda behind app.flexmywork.com/api/*: a signed-in person's profile and work log.
//
// Every request must carry a sign-in token made for the app, in the `x-fmw-token` header (CloudFront
// replaces `Authorization` with its own signature). Who is asking is ONLY the token's `sub`: no id from
// the address, the query or the body is ever used to choose whose rows are read or written.
//
//   GET  /me                  name, headline and counts
//   POST /me                  { name?, headline? }
//   GET  /entries?before=id   newest first, 50 at a time; `next` in the answer is the next `before`
//   POST /entry               { id?, text, kind, tags, links | link, project, date, private }   no id: new. With id: change what was sent
//   POST /entry-remove        { id }
//
// Table flexmywork-app: pk USER#<sub>; sk PROFILE, ENTRY#<id>, COUNT#<day>. An entry's id starts with the
// time it was made, so ids sort by time, the newest page is one query and an edit never moves the row.
// The table is reached only through scope.mjs, as that one person. Limits: limits.mjs. Checks: check.mjs.
// Status codes: never 403 or 404, which CloudFront turns into a page. 401 sign in, 400 bad request, 422 refused.
// Logs hold route names and error names only: never text, names, addresses or ids.
import { GetCommand, PutCommand, UpdateCommand, DeleteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { randomBytes } from "node:crypto";
import { checkToken, APP_CLIENT } from "../../api/src/token.mjs";
import { LIMITS } from "./limits.mjs";
import { Refused, entryFields, profileFields } from "./check.mjs";
import * as scope from "./scope.mjs";

const { TABLE, SUB, keyOf } = scope;
const ENTRY_ID = /^\d{8}T\d{9}Z-[0-9a-f]{12}$/;   // 20261225T101500123Z-1a2b3c4d5e6f
const GONE = "That entry is no longer here.";

const json = (statusCode, obj) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  body: JSON.stringify(obj),
});
const today = () => new Date().toISOString().slice(0, 10);
const missing = (err) => err?.name === "ConditionalCheckFailedException";
/** An entry as the app gets it: no keys, nothing about whose it is. */
const wire = (r) => ({ id: r.id, date: r.date, text: r.text, kind: r.kind, tags: r.tags || [], links: r.links || [], project: r.project, private: r.private === true, source: r.source, createdAt: r.createdAt, updatedAt: r.updatedAt });

// ---- Profile ----
async function meRead(db, sub) {
  const [profile, entries, count] = await Promise.all([
    db.send(new GetCommand({ TableName: TABLE, Key: keyOf(sub, "PROFILE") })),
    countEntries(db, sub),
    db.send(new GetCommand({ TableName: TABLE, Key: keyOf(sub, `COUNT#${today()}`) })),
  ]);
  const p = profile.Item || {};
  return json(200, { ok: true, name: p.name || "", headline: p.headline || "", counts: { entries, today: count.Item?.n || 0, perDay: LIMITS.entriesPerDay } });
}
async function countEntries(db, sub) {
  let n = 0, start;
  do {
    const page = await db.send(new QueryCommand({
      TableName: TABLE, Select: "COUNT", KeyConditionExpression: "pk = :pk AND begins_with(sk, :e)",
      ExpressionAttributeValues: { ":pk": keyOf(sub).pk, ":e": "ENTRY#" }, ExclusiveStartKey: start,
    }));
    n += page.Count || 0; start = page.LastEvaluatedKey;
  } while (start);
  return n;
}
async function meWrite(db, sub, body) {
  const f = profileFields(body);
  const now = new Date().toISOString();
  const set = ["updatedAt = :t", "createdAt = if_not_exists(createdAt, :t)"], names = {}, values = { ":t": now };
  for (const [k, v] of Object.entries(f)) { set.push(`#${k} = :${k}`); names[`#${k}`] = k; values[`:${k}`] = v; }
  const out = await db.send(new UpdateCommand({
    TableName: TABLE, Key: keyOf(sub, "PROFILE"), UpdateExpression: `SET ${set.join(", ")}`,
    ExpressionAttributeNames: names, ExpressionAttributeValues: values, ReturnValues: "ALL_NEW",
  }));
  return json(200, { ok: true, name: out.Attributes?.name || "", headline: out.Attributes?.headline || "" });
}

// ---- Entries ----
async function entriesRead(db, sub, before) {
  if (before !== undefined && !ENTRY_ID.test(before)) return json(400, { ok: false, error: "Invalid request." });
  const page = await db.send(new QueryCommand({
    TableName: TABLE, KeyConditionExpression: "pk = :pk AND begins_with(sk, :e)",
    ExpressionAttributeValues: { ":pk": keyOf(sub).pk, ":e": "ENTRY#" },
    ScanIndexForward: false, Limit: LIMITS.page,
    ExclusiveStartKey: before ? keyOf(sub, `ENTRY#${before}`) : undefined,   // the key is this person's, whatever id was sent
  }));
  const items = page.Items || [];
  return json(200, { ok: true, entries: items.map(wire), next: page.LastEvaluatedKey && items.length ? items.at(-1).id : null });
}

// New entries per person per day, counted in a row that deletes itself (TTL attribute `expiresAt`).
async function countToday(db, sub) {
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: keyOf(sub, `COUNT#${today()}`),
      UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD n :one",
      ConditionExpression: "attribute_not_exists(n) OR n < :max",
      ExpressionAttributeValues: { ":one": 1, ":max": LIMITS.entriesPerDay, ":x": Math.floor(Date.now() / 1000) + 2 * 86400 },
    }));
  } catch (err) {
    if (missing(err)) throw new Refused(`That is ${LIMITS.entriesPerDay} entries today, which is the limit. Write the next one tomorrow.`);
    throw err;
  }
}

async function entryWrite(db, sub, body) {
  const now = new Date().toISOString();
  if (body.id === undefined) {
    const f = entryFields(body, { create: true });
    await countToday(db, sub);
    const id = `${now.replace(/[-:.]/g, "")}-${randomBytes(6).toString("hex")}`;   // made here, never taken from the request
    const item = { ...keyOf(sub, `ENTRY#${id}`), id, date: f.date || now.slice(0, 10), text: f.text, kind: f.kind || "shipped", tags: f.tags || [], links: f.links || [],
      project: f.project || undefined, private: f.private === true, source: "app", createdAt: now, updatedAt: now };
    await db.send(new PutCommand({ TableName: TABLE, Item: item, ConditionExpression: "attribute_not_exists(pk)" }));
    return json(200, { ok: true, entry: wire(item) });
  }
  if (typeof body.id !== "string" || !ENTRY_ID.test(body.id)) return json(400, { ok: false, error: GONE });
  const f = entryFields(body, { create: false });
  const set = ["updatedAt = :t"], remove = [], names = {}, values = { ":t": now };
  for (const [k, v] of Object.entries(f)) {
    names[`#${k}`] = k;
    if (v === "") remove.push(`#${k}`);   // only the project can be emptied
    else { set.push(`#${k} = :${k}`); values[`:${k}`] = v; }
  }
  try {
    const out = await db.send(new UpdateCommand({
      TableName: TABLE, Key: keyOf(sub, `ENTRY#${body.id}`),
      UpdateExpression: `SET ${set.join(", ")}${remove.length ? ` REMOVE ${remove.join(", ")}` : ""}`,
      ConditionExpression: "attribute_exists(pk)",   // an id that is not this person's finds nothing, and nothing is made
      ExpressionAttributeNames: Object.keys(names).length ? names : undefined, ExpressionAttributeValues: values, ReturnValues: "ALL_NEW",
    }));
    return json(200, { ok: true, entry: wire(out.Attributes) });
  } catch (err) {
    if (missing(err)) return json(400, { ok: false, error: GONE });
    throw err;
  }
}

// Removing twice is fine: the entry is gone either way.
async function entryRemove(db, sub, body) {
  if (typeof body.id !== "string" || !ENTRY_ID.test(body.id)) return json(400, { ok: false, error: GONE });
  await db.send(new DeleteCommand({ TableName: TABLE, Key: keyOf(sub, `ENTRY#${body.id}`) }));
  return json(200, { ok: true });
}

/** `jwks` and `tableFor` are passed by tests only. */
export const makeHandler = ({ jwks, tableFor = scope.tableFor } = {}) => async (event) => {
  const method = event?.requestContext?.http?.method || "GET";
  const path = (event?.rawPath || "/").replace(/\/+$/, "");
  const route = path.slice(path.lastIndexOf("/") + 1);
  if (method !== "GET" && method !== "POST") return json(405, { ok: false, error: "Method not allowed" });

  const who = await checkToken(event?.headers?.["x-fmw-token"], { clients: [APP_CLIENT], jwks });
  if (!who || !SUB.test(who.sub)) return json(401, { ok: false, error: "Sign in again." });
  const sub = who.sub;

  try {
    if (method === "GET") {
      if (route !== "me" && route !== "entries") return json(400, { ok: false, error: "Unknown route." });
      const db = await tableFor(sub);
      return route === "me" ? await meRead(db, sub) : await entriesRead(db, sub, event?.queryStringParameters?.before);
    }
    const change = { me: meWrite, entry: entryWrite, "entry-remove": entryRemove }[route];
    if (!change) return json(400, { ok: false, error: "Unknown route." });
    let body;
    try {
      const text = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "{}");
      if (text.length > LIMITS.bodyBytes) throw new Error("too large");
      body = JSON.parse(text);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
    } catch { return json(400, { ok: false, error: "Invalid request." }); }
    return await change(await tableFor(sub), sub, body);
  } catch (err) {
    if (err instanceof Refused) return json(err.status, { ok: false, error: err.message });
    console.error("app error", route, err?.name || "error");
    return json(500, { ok: false, error: "That did not work. Try again." });
  }
};
export const handler = makeHandler();
