// The app's tables in one SQLite file. The app API talks to a DynamoDB client through `send(command)`; this
// answers the same five commands with the same answers and the same errors. A command, an option or an expression
// it does not know is refused, never ignored.
//
// The space of each person is kept here, where AWS keeps it for the hosted version: `personTable(store, sub)`
// refuses every key that is not that one person's, whatever the code above it asks for.
import { DatabaseSync } from "node:sqlite";
import { TABLE, SUPPORT_TABLE, SITECHAT_TABLE, BILLING_TABLE, SUB } from "../../services/app/src/scope.mjs";
import { reader, invalid } from "./expressions.mjs";

const named = (name) => Object.assign(new Error(name), { name });
const OPTIONS = {
  GetCommand: ["Key", "ConsistentRead", "ProjectionExpression"],   // every read here is up to date
  PutCommand: ["Item", "ConditionExpression"],
  UpdateCommand: ["Key", "UpdateExpression", "ConditionExpression", "ReturnValues"],
  DeleteCommand: ["Key", "ConditionExpression", "ReturnValues"],
  QueryCommand: ["KeyConditionExpression", "ScanIndexForward", "Limit", "ExclusiveStartKey", "Select", "ConsistentRead", "ProjectionExpression"],
};
const ALWAYS = ["TableName", "ExpressionAttributeNames", "ExpressionAttributeValues"];
const RETURNS = { UpdateCommand: "ALL_NEW", DeleteCommand: "ALL_OLD" };

/** Opens the file (":memory:" for tests) and makes what is missing. */
export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA secure_delete = ON; PRAGMA foreign_keys = ON");
  db.exec(`CREATE TABLE IF NOT EXISTS rows (tbl TEXT NOT NULL, pk TEXT NOT NULL, sk TEXT NOT NULL, data TEXT NOT NULL, expires INTEGER, PRIMARY KEY (tbl, pk, sk)) STRICT;
    CREATE INDEX IF NOT EXISTS rows_expire ON rows (expires) WHERE expires IS NOT NULL`);
  const sql = {
    get: db.prepare("SELECT data FROM rows WHERE tbl = ? AND pk = ? AND sk = ?"),
    set: db.prepare("INSERT INTO rows (tbl, pk, sk, data, expires) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET data = excluded.data, expires = excluded.expires"),
    del: db.prepare("DELETE FROM rows WHERE tbl = ? AND pk = ? AND sk = ?"),
    down: db.prepare("SELECT data FROM rows WHERE tbl = ? AND pk = ? AND substr(sk, 1, length(?)) = ? AND (? IS NULL OR sk < ?) ORDER BY sk DESC LIMIT ?"),
    up: db.prepare("SELECT data FROM rows WHERE tbl = ? AND pk = ? AND substr(sk, 1, length(?)) = ? AND (? IS NULL OR sk > ?) ORDER BY sk ASC LIMIT ?"),
    old: db.prepare("DELETE FROM rows WHERE expires < ?"),
  };
  return {
    db,
    get: (t, pk, sk) => { const r = sql.get.get(t, pk, sk); return r && JSON.parse(r.data); },
    set: (t, row) => { sql.set.run(t, row.pk, row.sk, JSON.stringify(row), Number.isFinite(row.expiresAt) ? Math.floor(row.expiresAt) : null); },
    del: (t, pk, sk) => { sql.del.run(t, pk, sk); },
    list: (t, pk, prefix, { up, after = null, limit }) => sql[up ? "up" : "down"].all(t, pk, prefix, prefix, after, after, limit).map((r) => JSON.parse(r.data)),
    /** Rows that say when they end (`expiresAt`, in seconds) go once that has passed. */
    sweep: () => sql.old.run(Math.floor(Date.now() / 1000)),
    /** All or nothing, also when another process (user.mjs) has the file open. */
    whole(work) {
      db.exec("BEGIN IMMEDIATE");
      try { const out = work(); db.exec("COMMIT"); return out; }
      catch (err) { db.exec("ROLLBACK"); throw err; }
    },
    close: () => db.close(),
  };
}

/** A value as it will be read back: what is undefined falls away, and what JSON would quietly change is refused. */
export function plain(v) {
  if (v === null || typeof v === "string" || typeof v === "boolean" || Number.isFinite(v)) return v;
  if (Array.isArray(v)) return v.filter((x) => x !== undefined).map(plain);
  if (v && typeof v === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(v))) return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, plain(x)]));
  throw invalid(`cannot keep a ${v?.constructor?.name ?? typeof v}`);
}
function keyOf(key, whole = true) {
  if (typeof key?.pk !== "string" || typeof key?.sk !== "string" || !key.pk || !key.sk || (whole && Object.keys(key).length !== 2)) throw invalid("a key is pk and sk, both text");
  return key;
}

/** One command. `may(table, pk)` is asked with the partition the command really reaches, before anything is read. */
export function run(store, cmd, may) {
  const name = cmd?.constructor?.name, input = Object.fromEntries(Object.entries(cmd?.input ?? {}).filter(([, v]) => v !== undefined));
  if (!Object.hasOwn(OPTIONS, name)) throw invalid(`this command is not known here: ${name}`);
  for (const k of Object.keys(input)) if (!ALWAYS.includes(k) && !OPTIONS[name].includes(k)) throw invalid(`${name} with ${k} is not known here`);
  if (input.ReturnValues !== undefined && !["NONE", RETURNS[name]].includes(input.ReturnValues)) throw invalid(`${name} cannot give back ${input.ReturnValues}`);
  const t = input.TableName, read = reader(input), back = input.ReturnValues === RETURNS[name];

  if (name === "QueryCommand") {
    const { pk, prefix } = read.key(input.KeyConditionExpression), only = read.only(input.ProjectionExpression);
    read.end();
    may(t, pk);
    if (input.Select !== undefined && input.Select !== "COUNT") throw invalid(`a query cannot select ${input.Select}`);
    const start = input.ExclusiveStartKey && keyOf(input.ExclusiveStartKey);
    if (start && start.pk !== pk) throw invalid("a query starts in its own partition");
    const limit = input.Limit ?? 1000;
    if (!Number.isInteger(limit) || limit < 1) throw invalid("a limit is 1 or more");
    const found = store.list(t, pk, prefix, { up: input.ScanIndexForward !== false, after: start?.sk, limit: limit + 1 });
    const Items = found.slice(0, limit), last = Items.at(-1);
    return { ...(input.Select === "COUNT" ? {} : { Items: Items.map(only) }), Count: Items.length, LastEvaluatedKey: found.length > limit ? { pk, sk: last.sk } : undefined };
  }

  const { pk, sk } = name === "PutCommand" ? keyOf(input.Item, false) : keyOf(input.Key);
  may(t, pk);
  if (name === "GetCommand") { const only = read.only(input.ProjectionExpression); read.end(); return { Item: only(store.get(t, pk, sk)) }; }
  const holds = read.condition(input.ConditionExpression), change = name === "UpdateCommand" ? read.update(input.UpdateExpression) : null;
  read.end();
  return store.whole(() => {
    const was = store.get(t, pk, sk);
    if (!holds(was)) throw named("ConditionalCheckFailedException");
    if (name === "DeleteCommand") { store.del(t, pk, sk); return back ? { Attributes: was } : {}; }
    const now = plain(name === "PutCommand" ? input.Item : change(was ?? { pk, sk }));
    store.set(t, now);
    return back ? { Attributes: now } : {};
  });
}

/** The tables as one person: only rows under USER#<their id>, whatever is asked. */
export function personTable(store, sub) {
  if (typeof sub !== "string" || !SUB.test(sub)) throw new Error("bad sub");
  const own = `USER#${sub}`;
  return { async send(cmd) {
    return run(store, cmd, (table, pk) => {
      if (table === BILLING_TABLE) throw named("ResourceNotFoundException");   // no payments here: the app API takes this for "never set up"
      if (![TABLE, SUPPORT_TABLE, SITECHAT_TABLE].includes(table) || pk !== own) throw named("AccessDeniedException");
    });
  } };
}
/** The tables without a person. This edition has no public page, no talks and no visits, so nothing may be reached. */
export const nobody = () => ({ async send() { throw named("AccessDeniedException"); } });

/** For user.mjs: everything one person kept. */
export const forgetPerson = (store, sub) => store.db.prepare("DELETE FROM rows WHERE pk = ?").run(`USER#${sub}`);
