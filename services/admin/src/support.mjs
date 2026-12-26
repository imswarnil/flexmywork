// The support inbox: what people write to us from inside the app, and our answers. The token and group
// are checked in handler.mjs before any of these run.
//
// The table, `flexmywork-support`, belongs to the app API, and its rows are described in
// services/app/API-next.md ("Support table (shared with the admin API)"). One `THREAD` row per person and
// one `MSG#<time>#<id>` row per message, all under `USER#<sub>`. This function reaches it with its own
// role and may only query, put a message and update a thread. It never touches the app's own table.
// A thread is named here by the person's sign-in id. Never log an id, an address or any text.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomBytes } from "node:crypto";

const TABLE = process.env.SUPPORT_TABLE || "flexmywork-support";
const MAX_THREADS = 300, MAX_MESSAGES = 200, MAX_TEXT = 4000;
const ID_RE = /^[A-Za-z0-9-]{8,64}$/;

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
const bad = (error) => json(400, { ok: false, error });
const pk = (id) => (typeof id === "string" && ID_RE.test(id) ? `USER#${id}` : null);
const gone = (err) => err?.name === "ConditionalCheckFailedException";
const shape = (t) => ({ id: String(t.pk).slice(5), email: t.email || "", status: ["open", "answered", "closed"].includes(t.status) ? t.status : "open", lastAt: t.lastAt || t.updatedAt || "", lastFrom: t.lastFrom === "team" ? "team" : "person",
  unread: t.unreadForTeam === true, seen: t.unreadForPerson !== true, count: t.count || 0, createdAt: t.createdAt || "",
  lastText: typeof t.lastText === "string" && t.lastTextAt && t.lastTextAt === t.lastAt ? t.lastText : null });   // null: not known without a look

/** Every thread, newest first. */
export async function threadRows() {
  const out = await db.send(new QueryCommand({ TableName: TABLE, IndexName: "inbox", KeyConditionExpression: "inbox = :i", ExpressionAttributeValues: { ":i": "THREAD" }, ScanIndexForward: false, Limit: MAX_THREADS }));
  return (out.Items || []).map(shape);
}
/** How many threads wait for us to open them. Null when the table could not be read (it may not exist yet). */
export async function supportUnread() {
  try { return (await threadRows()).filter((t) => t.unread).length; } catch (err) { console.error("support count error", err?.name || "error"); return null; }
}
// The last words of a thread, for the list. An answer from here leaves them on the thread (`lastText`, with the
// time they belong to); when the person wrote since, only the newest message of that thread is read. At most
// MAX_LOOKS threads are looked into, the newest ones; past that `lastText` is "".
const PEEK = 120, MAX_LOOKS = 60;
const peek = (t) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, PEEK);
/** `names(addresses)` gives a Map of the names we know (users.mjs). */
export async function supportList(names) {
  const threads = await threadRows(), missing = threads.filter((t) => t.lastText === null && t.lastAt).slice(0, MAX_LOOKS), last = new Map();
  for (let i = 0; i < missing.length; i += 12) await Promise.all(missing.slice(i, i + 12).map(async (t) => {
    try {
      const out = await db.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: "pk = :p AND begins_with(sk, :m)", ExpressionAttributeValues: { ":p": pk(t.id), ":m": "MSG#" }, ScanIndexForward: false, Limit: 1 }));
      last.set(t.id, peek(out.Items?.[0]?.text));
    } catch (err) { console.error("support peek error", err?.name || "error"); }
  }));
  const known = names ? await names(threads.map((t) => t.email)) : new Map();
  return json(200, { ok: true, threads: threads.map((t) => ({ ...t, name: known.get(t.email.toLowerCase()) || "", lastText: t.lastText ?? last.get(t.id) ?? "" })) });
}

async function messages(key) {
  const out = await db.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: "pk = :p AND begins_with(sk, :m)", ExpressionAttributeValues: { ":p": key, ":m": "MSG#" }, ScanIndexForward: false, Limit: MAX_MESSAGES }));
  return (out.Items || []).reverse().map((m) => ({ id: m.id, at: m.at, from: m.from === "team" ? "team" : "person", text: String(m.text ?? "") }));
}
const change = async (key, set, values, names) => (await db.send(new UpdateCommand({ TableName: TABLE, Key: { pk: key, sk: "THREAD" }, ConditionExpression: "attribute_exists(pk)", UpdateExpression: set,
  ExpressionAttributeValues: values, ...(names ? { ExpressionAttributeNames: names } : {}), ReturnValues: "ALL_NEW" }))).Attributes;

/** { id } opens one thread: its messages, oldest first. Opening it marks it read for us. */
export async function supportThread(body) {
  const key = pk(body.id);
  if (!key) return bad("Unknown thread.");
  try {
    const thread = await change(key, "SET unreadForTeam = :f", { ":f": false });
    const all = await messages(key);
    return json(200, { ok: true, thread: { ...shape(thread), lastText: peek(all.at(-1)?.text) }, messages: all });
  } catch (err) { if (gone(err)) return bad("Unknown thread."); throw err; }
}
/** { id, text } answers. The person sees it in the app, with a notification. */
export async function supportReply(body) {
  const key = pk(body.id);
  const text = String(body.text ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim();
  if (!key) return bad("Unknown thread.");
  if (text.length < 1) return bad("Write your answer first.");
  if (text.length > MAX_TEXT) return bad(`An answer can be ${MAX_TEXT} characters at most. This one has ${text.length}.`);
  const at = new Date().toISOString(), id = randomBytes(6).toString("hex");
  try {
    // the thread first: a message is never put under a person who has no thread
    const thread = await change(key, "SET #s = :s, lastAt = :t, lastFrom = :team, lastTeamAt = :t, unreadForPerson = :yes, unreadForTeam = :no, updatedAt = :t, lastText = :x, lastTextAt = :t ADD #c :one",
      { ":s": "answered", ":t": at, ":team": "team", ":yes": true, ":no": false, ":one": 1, ":x": peek(text) }, { "#s": "status", "#c": "count" });
    await db.send(new PutCommand({ TableName: TABLE, Item: { pk: key, sk: `MSG#${at}#${id}`, id, at, from: "team", text } }));
    return json(200, { ok: true, thread: shape(thread), message: { id, at, from: "team", text } });
  } catch (err) { if (gone(err)) return bad("Unknown thread."); throw err; }
}
/** { id } closes a thread. The person writing again opens it. */
export async function supportClose(body) {
  const key = pk(body.id);
  if (!key) return bad("Unknown thread.");
  try { return json(200, { ok: true, thread: shape(await change(key, "SET #s = :s", { ":s": "closed" }, { "#s": "status" })) }); }
  catch (err) { if (gone(err)) return bad("Unknown thread."); throw err; }
}
