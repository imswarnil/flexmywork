// The few ways the table is read and written. Every key comes from scope.keyOf, from the token's id;
// `db` is the table as that one person (scope.tableFor), so AWS refuses anything outside their rows.
import { GetCommand, PutCommand, UpdateCommand, DeleteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { randomBytes, createHash } from "node:crypto";
import { TABLE, keyOf } from "./scope.mjs";

export const ID = /^\d{8}T\d{9}Z-[0-9a-f]{12}$/;   // 20261225T101500123Z-1a2b3c4d5e6f
/** An id made here, never taken from the request. It starts with the time, so ids sort by time. */
export const newId = (now = new Date().toISOString()) => `${now.replace(/[-:.]/g, "")}-${randomBytes(6).toString("hex")}`;
/** A skill is known by its name, whatever the capitals: its id is made from the name. */
export const skillId = (name) => createHash("sha256").update(name.toLowerCase()).digest("hex").slice(0, 16);
export const today = () => new Date().toISOString().slice(0, 10);
const missing = (err) => err?.name === "ConditionalCheckFailedException";

export const get = async (db, sub, sk) => (await db.send(new GetCommand({ TableName: TABLE, Key: keyOf(sub, sk) }))).Item;
/** The same, never a moment behind the last write. For what decides whether someone may come in (grants.mjs). */
export const sure = async (db, sub, sk) => (await db.send(new GetCommand({ TableName: TABLE, Key: keyOf(sub, sk), ConsistentRead: true }))).Item;

/** Writes a whole row. With `fresh`, only when nothing is there. */
export const put = (db, sub, sk, item, { fresh = false } = {}) => db.send(new PutCommand({
  TableName: TABLE, Item: { ...item, ...keyOf(sub, sk) }, ConditionExpression: fresh ? "attribute_not_exists(pk)" : undefined,
}));

/**
 * Changes some fields of a row and answers the row as it now is. A value of "" or undefined takes the
 * field off. With `mustExist`, a row that is not there is not made: the answer is null.
 */
export async function patch(db, sub, sk, fields, { mustExist = false, touch = true } = {}) {
  const set = [], remove = [], names = {}, values = {};
  if (touch) { set.push("updatedAt = :t", "createdAt = if_not_exists(createdAt, :t)"); values[":t"] = new Date().toISOString(); }
  for (const [k, v] of Object.entries(fields)) {
    names[`#${k}`] = k;
    if (v === "" || v === undefined) remove.push(`#${k}`);
    else { set.push(`#${k} = :${k}`); values[`:${k}`] = v; }
  }
  if (!set.length && !remove.length) return get(db, sub, sk);
  try {
    const out = await db.send(new UpdateCommand({
      TableName: TABLE, Key: keyOf(sub, sk),
      UpdateExpression: `${set.length ? `SET ${set.join(", ")}` : ""}${remove.length ? ` REMOVE ${remove.join(", ")}` : ""}`.trim(),
      ConditionExpression: mustExist ? "attribute_exists(pk)" : undefined,   // an id that is not this person's finds nothing, and nothing is made
      ExpressionAttributeNames: Object.keys(names).length ? names : undefined,
      ExpressionAttributeValues: Object.keys(values).length ? values : undefined, ReturnValues: "ALL_NEW",
    }));
    return out.Attributes;
  } catch (err) {
    if (missing(err)) return null;
    throw err;
  }
}

/**
 * Changes fields of a row only while its `rev` is still `rev`, and raises `rev` by one in the same
 * write. Answers the row as it now is, or null when someone else saved first (or the row is gone).
 */
export async function patchAtRev(db, sub, sk, fields, rev) {
  const names = { "#rev": "rev" }, values = { ":was": rev, ":next": rev + 1 }, set = ["#rev = :next"];
  for (const [k, v] of Object.entries(fields)) { names[`#${k}`] = k; values[`:${k}`] = v; set.push(`#${k} = :${k}`); }
  try {
    const out = await db.send(new UpdateCommand({ TableName: TABLE, Key: keyOf(sub, sk), UpdateExpression: `SET ${set.join(", ")}`, ConditionExpression: "#rev = :was",
      ExpressionAttributeNames: names, ExpressionAttributeValues: values, ReturnValues: "ALL_NEW" }));
    return out.Attributes;
  } catch (err) {
    if (missing(err)) return null;
    throw err;
  }
}

/** Removes a row. True when it was there. */
export const del = async (db, sub, sk) => !!(await db.send(new DeleteCommand({ TableName: TABLE, Key: keyOf(sub, sk), ReturnValues: "ALL_OLD" }))).Attributes;

const query = (db, sub, prefix, more) => db.send(new QueryCommand({
  TableName: TABLE,
  KeyConditionExpression: prefix ? "pk = :pk AND begins_with(sk, :e)" : "pk = :pk",
  ExpressionAttributeValues: prefix ? { ":pk": keyOf(sub).pk, ":e": prefix } : { ":pk": keyOf(sub).pk },
  ...more,
}));

/** One page of rows whose key starts with `prefix`, newest first. `before` is the sort key to start after. */
export async function page(db, sub, prefix, { limit, before } = {}) {
  const out = await query(db, sub, prefix, { ScanIndexForward: false, Limit: limit, ExclusiveStartKey: before ? keyOf(sub, before) : undefined });
  return { items: out.Items || [], more: !!out.LastEvaluatedKey };
}

/** Every row whose key starts with `prefix` (all of the person's rows when it is ""), newest first, up to `max`. `more` goes into the query as it is. */
export async function all(db, sub, prefix, max = Infinity, more) {
  const items = [];
  let start;
  do {
    const out = await query(db, sub, prefix, { ...more, ScanIndexForward: false, ExclusiveStartKey: start, Limit: Number.isFinite(max) ? max - items.length : undefined });
    items.push(...(out.Items || []));
    start = out.LastEvaluatedKey;
  } while (start && items.length < max);
  return items;
}

export async function count(db, sub, prefix) {
  let n = 0, start;
  do {
    const out = await query(db, sub, prefix, { Select: "COUNT", ExclusiveStartKey: start });
    n += out.Count || 0; start = out.LastEvaluatedKey;
  } while (start);
  return n;
}

/**
 * Counts one more of something for this person today, in a row that deletes itself (TTL attribute
 * `expiresAt`). Answers false, and counts nothing, when today's `max` is already reached, or would be passed by `n` at once.
 */
export async function bump(db, sub, what, max, n = 1) {
  if (n > max) return false;
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: keyOf(sub, `COUNT#${today()}`),
      UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD #c :one",
      ConditionExpression: "attribute_not_exists(#c) OR #c < :max",
      ExpressionAttributeNames: { "#c": what },
      ExpressionAttributeValues: { ":one": n, ":max": max - n + 1, ":x": Math.floor(Date.now() / 1000) + 2 * 86400 },
    }));
    return true;
  } catch (err) {
    if (missing(err)) return false;
    throw err;
  }
}
