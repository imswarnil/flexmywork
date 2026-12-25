// The app API's rules, checked without AWS. The table is a fake that behaves like the narrowed sign-in:
// a client made for one person is refused any key that is not that person's, as AWS would refuse it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { ISSUER, APP_CLIENT, ADMIN_CLIENT } from "../../api/src/token.mjs";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";

const rows = new Map();   // "pk|sk" -> row
const asked = [];         // every call: who the client was made for, and the partition it named
const denied = () => Object.assign(new Error("denied"), { name: "AccessDeniedException" });
const failed = () => Object.assign(new Error("condition"), { name: "ConditionalCheckFailedException" });

const fakeTable = (sub) => ({
  async send(cmd) {
    const i = cmd.input, name = cmd.constructor.name;
    const pk = i.Key?.pk ?? i.Item?.pk ?? i.ExpressionAttributeValues?.[":pk"];
    asked.push({ sub, name, pk });
    if (pk !== `USER#${sub}` || (i.ExclusiveStartKey && i.ExclusiveStartKey.pk !== pk)) throw denied();
    const at = (k) => `${k.pk}|${k.sk}`;
    const N = (n) => i.ExpressionAttributeNames?.[n] ?? n, V = (v) => i.ExpressionAttributeValues[v];
    const holds = (row) => {
      const c = i.ConditionExpression;
      if (!c) return true;
      if (c === "attribute_exists(pk)") return !!row;
      if (c === "attribute_not_exists(pk)") return !row;
      if (c === "attribute_not_exists(n) OR n < :max") return !row || row.n === undefined || row.n < V(":max");
      throw new Error("unexpected condition " + c);
    };
    if (name === "GetCommand") return { Item: rows.get(at(i.Key)) };
    if (name === "PutCommand") { if (!holds(rows.get(at(i.Item)))) throw failed(); rows.set(at(i.Item), { ...i.Item }); return {}; }
    if (name === "DeleteCommand") { rows.delete(at(i.Key)); return {}; }
    if (name === "UpdateCommand") {
      const old = rows.get(at(i.Key));
      if (!holds(old)) throw failed();
      const row = { ...i.Key, ...old };
      const [, set = "", rest = ""] = i.UpdateExpression.match(/^SET (.*?)(?: (REMOVE .*| ?ADD .*))?$/);
      for (const part of set.split(/, (?![^(]*\))/)) {
        const [left, right] = part.split(" = ");
        const keep = right.match(/^if_not_exists\((\S+), (\S+)\)$/);
        if (keep) row[N(left)] ??= V(keep[2]); else row[N(left)] = V(right);
      }
      if (rest.trim().startsWith("REMOVE")) for (const n of rest.trim().slice(7).split(", ")) delete row[N(n)];
      if (rest.trim().startsWith("ADD")) { const [, n, v] = rest.trim().split(" "); row[n] = (row[n] || 0) + V(v); }
      rows.set(at(i.Key), row);
      return { Attributes: row };
    }
    if (name === "QueryCommand") {
      let list = [...rows.values()].filter((r) => r.pk === pk && r.sk.startsWith(V(":e"))).sort((a, b) => (a.sk < b.sk ? 1 : -1));
      if (i.Select === "COUNT") return { Count: list.length };
      if (i.ExclusiveStartKey) list = list.filter((r) => r.sk < i.ExclusiveStartKey.sk);
      const page = list.slice(0, i.Limit);
      return { Items: page, LastEvaluatedKey: list.length > page.length ? { pk, sk: page.at(-1).sk } : undefined };
    }
    throw new Error("unexpected " + name);
  },
});

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwks = [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (claims = {}) => {
  const body = `${b64({ alg: "RS256", kid: "k1" })}.${b64({ iss: ISSUER, token_use: "id", aud: APP_CLIENT, sub: ADA, exp: Math.floor(Date.now() / 1000) + 600, ...claims })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
};
const ADA = "11111111-aaaa-4aaa-8aaa-111111111111", BOB = "22222222-bbbb-4bbb-8bbb-222222222222";
const ada = token(), bob = token({ sub: BOB });

let tablesMade = 0;
const handler = makeHandler({ jwks, tableFor: async (sub) => { tablesMade += 1; return fakeTable(sub); } });
const call = async (method, path, body, t = ada, query) => {
  const res = await handler({ requestContext: { http: { method } }, headers: t ? { "x-fmw-token": t } : {}, rawPath: path, queryStringParameters: query, body: body ? JSON.stringify(body) : undefined });
  return { status: res.statusCode, text: res.body, ...JSON.parse(res.body) };
};
const AWS_KEY = "AKIA" + "IOSFODNN7EXAMPLE";   // the example from AWS's own documentation, split so scanners stay quiet
const entriesOf = (sub) => [...rows.values()].filter((r) => r.pk === `USER#${sub}` && r.sk.startsWith("ENTRY#"));

test("nothing opens without a token made for the app", async () => {
  for (const [method, path] of [["GET", "/api/me"], ["POST", "/api/me"], ["GET", "/api/entries"], ["POST", "/api/entry"], ["POST", "/api/entry-remove"]]) {
    const body = { text: "Hello", name: "X", id: "x" };
    assert.equal((await call(method, path, body, null)).status, 401, "no token");
    assert.equal((await call(method, path, body, token({ aud: ADMIN_CLIENT }))).status, 401, "a token from the admin page");
    assert.equal((await call(method, path, body, token({ exp: 1 }))).status, 401, "expired");
    assert.equal((await call(method, path, body, token({ token_use: "access" }))).status, 401, "not an id token");
    assert.equal((await call(method, path, body, token({ sub: "x#y" }))).status, 401, "an id that could not be a key");
    assert.equal((await call(method, path, body, ada.slice(0, -4) + "AAAA")).status, 401, "a changed signature");
  }
  assert.equal(rows.size, 0, "nothing was written");
  assert.equal(tablesMade, 0, "the table was never opened");
});

test("the profile is saved, trimmed, and read back with counts", async () => {
  assert.deepEqual([(await call("GET", "/api/me")).name, (await call("GET", "/api/me")).counts.entries], ["", 0]);
  const saved = await call("POST", "/api/me", { name: "  Ada   L. ", headline: "Engineer\nwho writes", email: "ada@example.com", plan: "paid" });
  assert.deepEqual([saved.status, saved.name, saved.headline], [200, "Ada L.", "Engineer who writes"]);
  const row = rows.get(`USER#${ADA}|PROFILE`);
  assert.deepEqual(Object.keys(row).sort(), ["createdAt", "headline", "name", "pk", "sk", "updatedAt"], "only the fields we name are kept");
  assert.equal((await call("POST", "/api/me", { headline: "Only this" })).name, "Ada L.", "a field not sent is left alone");
  assert.equal((await call("POST", "/api/me", { name: "x".repeat(LIMITS.name + 1) })).status, 422);
  assert.equal((await call("POST", "/api/me", { name: 7 })).status, 422);
  assert.equal((await call("POST", "/api/me", {})).status, 400);
  assert.equal((await call("POST", "/api/me", { headline: `my key is ${AWS_KEY}` })).status, 422);
  assert.equal((await call("GET", "/api/me")).headline, "Only this");
  assert.equal((await call("GET", "/api/me", null, bob)).name, "", "another person has their own, empty profile");
});

let first;
test("an entry is created with an id made here, then edited in place", async () => {
  const made = await call("POST", "/api/entry", { id: undefined, text: "  Shipped the   thing.\u0007 ", kind: "learned", tags: ["#Apex", "apex", " data-prep "], link: " Dashboard Hub ", project: "Hub", date: "2026-12-24", private: true, userId: BOB, pk: `USER#${BOB}`, sk: "PROFILE" });
  assert.equal(made.status, 200);
  first = made.entry;
  assert.match(first.id, /^\d{8}T\d{9}Z-[0-9a-f]{12}$/);
  assert.deepEqual([first.text, first.kind, first.tags, first.links, first.project, first.date, first.private], ["Shipped the thing.", "learned", ["apex", "data-prep"], ["Dashboard Hub"], "Hub", "2026-12-24", true]);
  assert.ok(!made.text.includes("USER#") && !made.text.includes(ADA), "no key and no person id in the answer");
  assert.equal(rows.get(`USER#${ADA}|ENTRY#${first.id}`).pk, `USER#${ADA}`, "stored under the token's id, whatever the body said");
  assert.equal(entriesOf(BOB).length, 0);

  const plain = await call("POST", "/api/entry", { text: "Second" });
  assert.deepEqual([plain.entry.kind, plain.entry.tags, plain.entry.private, plain.entry.date], ["shipped", [], false, new Date().toISOString().slice(0, 10)]);

  const edited = await call("POST", "/api/entry", { id: first.id, text: "Shipped it.", project: "", private: false });
  assert.deepEqual([edited.status, edited.entry.id, edited.entry.text, edited.entry.project, edited.entry.private, edited.entry.kind, edited.entry.tags], [200, first.id, "Shipped it.", undefined, false, "learned", ["apex", "data-prep"]]);
  assert.equal(entriesOf(ADA).length, 2, "an edit makes no new row");
  assert.equal((await call("POST", "/api/entry", { id: "20200101T000000000Z-000000000000", text: "Ghost" })).status, 400, "an id that does not exist is not created");
  assert.equal((await call("POST", "/api/entry", { id: "PROFILE", text: "Ghost" })).status, 400);
  assert.equal(entriesOf(ADA).length, 2);
});

test("every field is checked", async () => {
  for (const bad of [{}, { text: "   " }, { text: 5 }, { text: "x".repeat(LIMITS.entryText + 1) }, { text: "ok", kind: "boasted" }, { text: "ok", tags: "apex" },
    { text: "ok", tags: Array.from({ length: LIMITS.tags + 1 }, (_, n) => `t${n}`) }, { text: "ok", tags: ["has space"] }, { text: "ok", links: ["x".repeat(LIMITS.linkLength + 1)] },
    { text: "ok", date: "2026-02-31" }, { text: "ok", date: "tomorrow" }, { text: "ok", date: "2999-01-01" }, { text: "ok", private: "yes" }, { text: "ok", project: "p".repeat(LIMITS.project + 1) }]) {
    assert.equal((await call("POST", "/api/entry", bad)).status, 422, JSON.stringify(bad).slice(0, 60));
  }
  assert.equal((await call("POST", "/api/entry", { text: "x".repeat(LIMITS.bodyBytes) })).status, 400, "too large a request");
  const res = await handler({ requestContext: { http: { method: "POST" } }, headers: { "x-fmw-token": ada }, rawPath: "/api/entry", body: "[1]" });
  assert.equal(res.statusCode, 400);
  assert.equal((await call("GET", "/api/unknown")).status, 400);
  assert.equal((await call("POST", "/api/entries", { text: "ok" })).status, 400);
  assert.equal((await call("DELETE", "/api/entry")).status, 405);
  assert.equal(entriesOf(ADA).length, 2);
});

test("text that holds a real key is refused, ordinary text is not", async () => {
  const secrets = [`key ${AWS_KEY} for the bucket`, "sk_live_" + "4eC39HqLyjWDarjtT1zdp7dc", "-----BEGIN RSA PRIVATE KEY-----\nMIIE", "-----BEGIN PRIVATE KEY-----",
    "ghp_" + "a1B2".repeat(9), "Authorization: Bearer abcdefghijklmnopqrstuvwxyz012345", ada, "token " + "aB3dE5gH7jK9".repeat(4)];
  for (const text of secrets) {
    const res = await call("POST", "/api/entry", { text });
    assert.deepEqual([res.status, /key or a password/.test(res.error)], [422, true], text.slice(0, 24));
  }
  assert.equal((await call("POST", "/api/entry", { text: "fine", links: ["sk_live_" + "4eC39HqLyjWDarjtT1zdp7dc"] })).status, 422, "in a link too");
  assert.equal((await call("POST", "/api/entry", { id: first.id, text: `now with ${AWS_KEY}` })).status, 422, "on an edit too");
  assert.equal(entriesOf(ADA).length, 2, "none was stored");
  for (const text of ["Rotated the API key and wrote down how in the password manager guide.", "Fixed commit 9fceb02d0ae598e95dc970b74767f19372d61af8 on main.", "Read https://example.com/docs/how-to-build-a-dashboard-with-many-many-words-in-the-address today."]) {
    assert.equal((await call("POST", "/api/entry", { text })).status, 200, text.slice(0, 24));
  }
  assert.equal(entriesOf(ADA).length, 5);
});

test("one person can never read, edit or remove another's entry, even with its id", async () => {
  const before = { ...rows.get(`USER#${ADA}|ENTRY#${first.id}`) };
  const list = await call("GET", "/api/entries", null, bob);
  assert.deepEqual([list.status, list.entries.length], [200, 0], "Bob's log is empty");
  assert.equal((await call("GET", "/api/entries", null, bob, { before: first.id })).entries.length, 0, "Ada's id as a cursor shows nothing of hers");
  assert.equal((await call("GET", "/api/me", null, bob)).counts.entries, 0);

  const edit = await call("POST", "/api/entry", { id: first.id, text: "Bob was here", userId: ADA, sub: ADA, pk: `USER#${ADA}` }, bob);
  assert.equal(edit.status, 400, "to Bob, Ada's entry does not exist");
  assert.equal((await call("POST", "/api/entry-remove", { id: first.id, userId: ADA }, bob)).status, 200);
  assert.deepEqual(rows.get(`USER#${ADA}|ENTRY#${first.id}`), before, "Ada's entry is untouched and still there");
  assert.equal(entriesOf(BOB).length, 0, "and nothing was made for Bob");
  assert.equal((await call("GET", "/api/entries", null, bob, { sub: ADA, userId: ADA })).entries.length, 0, "the query cannot choose the person");

  const bobs = asked.filter((a) => a.sub === BOB);
  assert.ok(bobs.length >= 6 && bobs.every((a) => a.pk === `USER#${BOB}`), "every key Bob's requests made was Bob's");
  assert.ok(asked.every((a) => a.pk === `USER#${a.sub}`), "and no request ever named a partition that was not its own");
  await assert.rejects(fakeTable(BOB).send({ constructor: { name: "GetCommand" }, input: { Key: { pk: `USER#${ADA}`, sk: "PROFILE" } } }), { name: "AccessDeniedException" });
});

test("the log is read newest first, a page at a time, and an entry can be removed", async (t) => {
  rows.delete(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });   // each entry a moment after the last, as in life
  for (let n = 0; n < LIMITS.page + 5; n++) { t.mock.timers.tick(1000); assert.equal((await call("POST", "/api/entry", { text: `Entry ${n}` })).status, 200); }
  const total = entriesOf(ADA).length;
  const one = await call("GET", "/api/entries");
  assert.equal(one.entries.length, LIMITS.page);
  assert.equal(one.entries[0].text, `Entry ${LIMITS.page + 4}`, "the newest is first");
  assert.deepEqual(one.entries.map((e) => e.id), one.entries.map((e) => e.id).sort().reverse());
  assert.equal(one.next, one.entries.at(-1).id);
  const two = await call("GET", "/api/entries", null, ada, { before: one.next });
  assert.deepEqual([two.entries.length, two.next], [total - LIMITS.page, null]);
  assert.equal(new Set([...one.entries, ...two.entries].map((e) => e.id)).size, total, "no entry twice, none missed");
  assert.equal((await call("GET", "/api/entries", null, ada, { before: "ENTRY#x" })).status, 400);
  assert.equal((await call("GET", "/api/me")).counts.entries, total);

  assert.equal((await call("POST", "/api/entry-remove", { id: first.id })).status, 200);
  assert.equal(rows.has(`USER#${ADA}|ENTRY#${first.id}`), false);
  assert.equal((await call("POST", "/api/entry-remove", { id: first.id })).status, 200, "removing twice is fine");
  assert.equal((await call("POST", "/api/entry-remove", { id: "PROFILE" })).status, 400);
  assert.equal((await call("POST", "/api/entry-remove", {})).status, 400);
  assert.ok(rows.has(`USER#${ADA}|PROFILE`), "the profile cannot be removed through an entry id");
  assert.equal((await call("POST", "/api/entry", { id: first.id, text: "Back?" })).status, 400, "a removed entry cannot be edited back");
});

test("new entries stop at the daily limit; edits and tomorrow still work", async () => {
  const day = new Date().toISOString().slice(0, 10), key = `USER#${ADA}|COUNT#${day}`;
  const counter = rows.get(key);
  assert.equal(counter.n, LIMITS.page + 5);
  assert.ok(counter.expiresAt > Date.now() / 1000 + 86400 && counter.expiresAt < Date.now() / 1000 + 3 * 86400, "the counter deletes itself");
  counter.n = LIMITS.entriesPerDay - 1;
  const last = await call("POST", "/api/entry", { text: "The last one today" });
  assert.equal(last.status, 200);
  const over = await call("POST", "/api/entry", { text: "One too many" });
  assert.deepEqual([over.status, /limit/.test(over.error)], [422, true]);
  assert.equal(rows.get(key).n, LIMITS.entriesPerDay, "a refused entry is not counted");
  assert.equal((await call("POST", "/api/entry", { id: last.entry.id, text: "Edited after the limit" })).status, 200);
  assert.equal((await call("GET", "/api/me")).counts.today, LIMITS.entriesPerDay);
  assert.equal((await call("POST", "/api/entry", { text: "Bob is not held back by Ada" }, bob)).status, 200);
  rows.delete(key);
  assert.equal((await call("POST", "/api/entry", { text: "A new day" })).status, 200);
});

test("a failure says nothing about the data", async () => {
  const broken = makeHandler({ jwks, tableFor: async () => { throw Object.assign(new Error("secret detail about Ada"), { name: "AccessDenied" }); } });
  const seen = [];
  const original = console.error; console.error = (...a) => seen.push(a.join(" "));
  try {
    const res = await broken({ requestContext: { http: { method: "POST" } }, headers: { "x-fmw-token": ada }, rawPath: "/api/entry", body: JSON.stringify({ text: "Private words" }) });
    assert.equal(res.statusCode, 500);
    assert.ok(!res.body.includes("secret detail"));
  } finally { console.error = original; }
  assert.deepEqual(seen, ["app error entry AccessDenied"], "the log has the route and the error's name, nothing else");
});
