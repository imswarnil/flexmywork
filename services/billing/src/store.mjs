// The table flexmywork-billing (services/DATA.md). Keys:
//   USER#<account> / PLAN          the plan the app reads
//   USER#<account> / SUB#<id>      what we last heard of one subscription
//   USER#<account> / ASKED         the person opened a checkout with us, and the one that is open now
//   USER#<account> / BOOST#<id>    one boost of a project, and BOOSTING, the checkout open for one (boost.mjs)
//   USER#<account> / COUNT#<day>   how often they asked today (deletes itself)
//   EVENT#<webhook id> / EVENT     a webhook we have seen (deletes itself)
// No card data is ever sent to us, so none is here.
import { GetCommand, PutCommand, UpdateCommand, DeleteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

export const TABLE = process.env.BILLING_TABLE || "flexmywork-billing";
export const PEOPLE = process.env.PEOPLE_TABLE || "flexmywork-newsletter";
export const PROJECTS = process.env.PROJECTS_TABLE || "flexmywork-projects";
export const ACCOUNT = /^[0-9A-Za-z-]{8,64}$/;
const EVENT_ID = /^[\x21-\x7e]{1,200}$/;
const missed = (err) => err?.name === "ConditionalCheckFailedException";
const seconds = (days) => Math.floor(Date.now() / 1000) + days * 86400;

export function keyOf(account, sk) {
  if (typeof account !== "string" || !ACCOUNT.test(account)) throw new Error("bad account");
  return { pk: `USER#${account}`, sk };
}

export function makeStore(db) {
  const get = async (Key) => (await db.send(new GetCommand({ TableName: TABLE, Key, ConsistentRead: true }))).Item;
  return {
    get: (account, sk) => get(keyOf(account, sk)),
    async rows(account, prefix) {
      const items = [];
      let start;
      do {
        const out = await db.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: "pk = :pk AND begins_with(sk, :s)", ExpressionAttributeValues: { ":pk": keyOf(account).pk, ":s": prefix }, ConsistentRead: true, ExclusiveStartKey: start }));
        items.push(...(out.Items || [])); start = out.LastEvaluatedKey;
      } while (start);
      return items;
    },
    subs(account) { return this.rows(account, "SUB#"); },
    /** A card that is on the project board now, or null. The table may not be there yet. */
    async card(id) {
      try { return (await db.send(new GetCommand({ TableName: PROJECTS, Key: { pk: "LIVE", sk: id }, ConsistentRead: true }))).Item || null; }
      catch (err) { if (["ResourceNotFoundException", "AccessDeniedException"].includes(err?.name)) { console.error("billing board", err.name); return null; } throw err; }
    },
    /** What one boost counts for, on the shelf of its week. Older news never goes over newer: `rev` is the row's own. */
    async tellBoard({ week, id, ...row }) {
      try {
        await db.send(new PutCommand({ TableName: PROJECTS, Item: { pk: `WEEK#${week}`, sk: id, ...row }, ConditionExpression: "attribute_not_exists(pk) OR #rev < :rev", ExpressionAttributeNames: { "#rev": "rev" }, ExpressionAttributeValues: { ":rev": row.rev } }));
      } catch (err) { if (!missed(err)) throw err; }
    },
    /**
     * Reads a row, lets `fn` make the next one, and writes it only if nobody changed it in between (our own
     * `rev`, and `updatedAt`, which the console also sets). Tries again when somebody did. `fn` answering
     * null changes nothing.
     */
    async change(account, sk, fn) {
      for (let n = 0; n < 6; n += 1) {
        const old = await get(keyOf(account, sk)), next = await fn(old);
        if (!next) return old;
        const names = { "#r": "rev", "#u": "updatedAt" }, values = {}, holds = [];
        for (const [name, was, v] of [["#r", old?.rev, ":r"], ["#u", old?.updatedAt, ":u"]]) {
          if (was === undefined) holds.push(`attribute_not_exists(${name})`); else { holds.push(`${name} = ${v}`); values[v] = was; }
        }
        const row = { ...next, ...keyOf(account, sk), rev: (old?.rev || 0) + 1, updatedAt: new Date().toISOString() };
        try {
          await db.send(new PutCommand({ TableName: TABLE, Item: row, ConditionExpression: holds.join(" AND "), ExpressionAttributeNames: names, ...(Object.keys(values).length ? { ExpressionAttributeValues: values } : {}) }));
          return row;
        } catch (err) { if (!missed(err)) throw err; }
      }
      throw Object.assign(new Error("busy"), { name: "Busy" });
    },
    /** One more today. False when `max` is reached. */
    async bump(account, what, max) {
      try {
        await db.send(new UpdateCommand({ TableName: TABLE, Key: keyOf(account, `COUNT#${new Date().toISOString().slice(0, 10)}`), UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD #c :one",
          ConditionExpression: "attribute_not_exists(#c) OR #c < :max", ExpressionAttributeNames: { "#c": what }, ExpressionAttributeValues: { ":one": 1, ":max": max, ":x": seconds(2) } }));
        return true;
      } catch (err) { if (missed(err)) return false; throw err; }
    },
    /**
     * Takes one webhook to work on. "new": it is ours to do. "done": it was done before. "busy": another call
     * is on it, or died on it less than a minute ago.
     */
    async claim(id) {
      if (!EVENT_ID.test(id)) throw new Error("bad event id");
      const Key = { pk: `EVENT#${id}`, sk: "EVENT" }, now = Date.now();
      try {
        await db.send(new PutCommand({ TableName: TABLE, Item: { ...Key, step: "working", at: now, expiresAt: seconds(60) }, ConditionExpression: "attribute_not_exists(pk) OR (#s = :w AND #a < :old)",
          ExpressionAttributeNames: { "#s": "step", "#a": "at" }, ExpressionAttributeValues: { ":w": "working", ":old": now - 60000 } }));
        return "new";
      } catch (err) { if (!missed(err)) throw err; }
      return (await get(Key))?.step === "done" ? "done" : "busy";
    },
    finish: (id) => db.send(new UpdateCommand({ TableName: TABLE, Key: { pk: `EVENT#${id}`, sk: "EVENT" }, UpdateExpression: "SET #s = :d", ExpressionAttributeNames: { "#s": "step" }, ExpressionAttributeValues: { ":d": "done" } })),
    release: (id) => db.send(new DeleteCommand({ TableName: TABLE, Key: { pk: `EVENT#${id}`, sk: "EVENT" } })),
    /** The plan on the person's row in the master table, for the console. Only on a row that is there, and nothing else on it. */
    async tellPeople(email, plan, by) {
      if (!email) return;
      try {
        await db.send(new UpdateCommand({ TableName: PEOPLE, Key: { email }, UpdateExpression: "SET #p = :p, #b = :b, #u = :u", ConditionExpression: "attribute_exists(email)",
          ExpressionAttributeNames: { "#p": "plan", "#b": "planBy", "#u": "updatedAt" }, ExpressionAttributeValues: { ":p": plan, ":b": by, ":u": new Date().toISOString() } }));
      } catch (err) { if (!missed(err)) console.error("billing people error", err?.name || "error"); }   // the plan itself is saved; this is a copy
    },
  };
}
