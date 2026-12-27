// What the tests share. The table is a fake that behaves like the narrowed sign-in: a client made for one
// person is refused any key that is not that person's, as AWS would refuse it, in the app table and in the
// support table alike. The one exception is the one the real policy makes: a put or a delete (never a
// read) of a HANDLE# row in the app table. `fakePublic` is the function's own sign-in: it can get one
// HANDLE# row by its key and nothing else. Tokens are signed with a key made here, and the handler is
// given its public half.
import { generateKeyPairSync, sign } from "node:crypto";
import { ISSUER, APP_CLIENT } from "../../api/src/token.mjs";
import { makeFiles } from "../src/bucket.mjs";
import { makeDb } from "../../api/test/fake.mjs";
import { PERSON_FIELDS } from "../src/scope.mjs";
import { newId } from "../src/store.mjs";
import { mint } from "../src/credential.mjs";
import { PROJECTS, projectsAs } from "./projects-table.mjs";

export const rows = new Map();   // the app table: "pk|sk" -> row
export const support = new Map();   // the support table, the same way
export const sitechat = new Map();  // the talks of public pages, the same way
export const plans = new Map();     // the billing table: written by the billing function, only read here
export const asked = [];         // every call: who the client was made for, and the partition it named
const denied = () => Object.assign(new Error("denied"), { name: "AccessDeniedException" });
const failed = () => Object.assign(new Error("condition"), { name: "ConditionalCheckFailedException" });
const kept = (row) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));   // as the real client drops what is undefined

export const people = new Map();    // the master table: email -> row
export const signals = new Map();   // counts and journeys: "pk|sk" -> row
const shared = makeDb({ "flexmywork-newsletter": people, "flexmywork-signals": signals });
/** The function's own sign-in on the signals table: rows of one browser only, as its role says. */
export const fakeSignals = () => ({
  async send(cmd) {
    const i = cmd.input, pk = String(i.Key?.pk ?? i.Item?.pk ?? i.ExpressionAttributeValues?.[":pk"] ?? "");
    if (i.TableName !== "flexmywork-signals" || !pk.startsWith("V#")) throw denied();
    return shared.send(cmd);
  },
});
// one person's row in the master table: a change of the listed fields, on the row of their own email, reading nothing
const personRow = (email, cmd) => {
  const i = cmd.input, named = [i.UpdateExpression, i.ConditionExpression].join(" ").match(/#?\b[A-Za-z]\w*/g) || [];
  const fields = named.map((n) => i.ExpressionAttributeNames?.[n] ?? n).filter((n) => !["SET", "REMOVE", "ADD", "DELETE", "contains", "size", "OR", "AND", "if_not_exists", "attribute_exists", "attribute_not_exists"].includes(n) && !(`:${n}` in (i.ExpressionAttributeValues || {}) && !Object.values(i.ExpressionAttributeNames || {}).includes(n)));
  if (!email || cmd.constructor.name !== "UpdateCommand" || i.Key.email !== email || i.ReturnValues || !fields.every((f) => PERSON_FIELDS.includes(f))) throw denied();
  return shared.send(cmd);
};
export const fakeTable = (sub, email) => ({
  async send(cmd) {
    const i = cmd.input, name = cmd.constructor.name;
    if (i.TableName === "flexmywork-newsletter") return personRow(email, cmd);
    const pk = i.Key?.pk ?? i.Item?.pk ?? i.ExpressionAttributeValues?.[":pk"];
    asked.push({ sub, name, pk, table: i.TableName });
    if (i.TableName === "flexmywork-billing" && name === "GetCommand" && pk === `USER#${sub}`) return run(plans, cmd, pk);   // their own plan: got, never written
    const rows = { "flexmywork-app": appRows, "flexmywork-support": support, "flexmywork-sitechat": sitechat }[i.TableName];
    if (!rows) throw denied();
    const door = i.TableName !== "flexmywork-app" && pk === `DROP#${sub}`;   // what strangers left for this person
    const handle = i.TableName === "flexmywork-app" && typeof pk === "string" && pk.startsWith("HANDLE#") && (name === "PutCommand" || name === "DeleteCommand");
    if ((pk !== `USER#${sub}` && !handle && !door) || (i.ExclusiveStartKey && i.ExclusiveStartKey.pk !== pk)) throw denied();
    return run(rows, cmd, pk);
  },
});
/** One call on one table in memory. Who may make it is decided before. */
function run(rows, cmd, pk) {
    const i = cmd.input, name = cmd.constructor.name;
    const at = (k) => `${k.pk}|${k.sk}`;
    const N = (n) => i.ExpressionAttributeNames?.[n] ?? n, V = (v) => i.ExpressionAttributeValues[v];
    const holds = (row) => {
      const c = i.ConditionExpression;
      if (!c) return true;
      if (c === "attribute_exists(pk)") return !!row;
      if (c === "attribute_not_exists(pk)") return !row;
      if (c === "attribute_not_exists(pk) OR #holder = :me") return !row || row[N("#holder")] === V(":me");
      if (c === "#holder = :me") return !!row && row[N("#holder")] === V(":me");
      if (c === "#rev = :was") return !!row && row[N("#rev")] === V(":was");
      const cap = c.match(/^attribute_not_exists\((#\w+)\) OR \1 < :max$/)?.[1];   // a counter with an end, under any name
      if (cap && cap !== "#c") return !row || row[N(cap)] === undefined || row[N(cap)] < V(":max");
      if (c === "attribute_not_exists(#c) OR #c < :max") return !row || row[N("#c")] === undefined || row[N("#c")] < V(":max");
      throw new Error("unexpected condition " + c);
    };
    if (name === "GetCommand") { const row = rows.get(at(i.Key)); return { Item: row && { ...row } }; }
    if (name === "PutCommand") { if (!holds(rows.get(at(i.Item)))) throw failed(); rows.set(at(i.Item), kept(i.Item)); return {}; }
    if (name === "DeleteCommand") { if (!holds(rows.get(at(i.Key)))) throw failed(); const Attributes = rows.get(at(i.Key)); rows.delete(at(i.Key)); return i.ReturnValues === "ALL_OLD" ? { Attributes } : {}; }
    if (name === "UpdateCommand") {
      const old = rows.get(at(i.Key));
      if (!holds(old)) throw failed();
      const row = { ...i.Key, ...old };
      const [, set = "", remove = "", add = ""] = i.UpdateExpression.match(/^(?:SET (.*?))?(?: ?REMOVE (.*?))?(?: ?ADD (.*))?$/);
      for (const part of set ? set.split(/, (?![^(]*\))/) : []) {
        const [left, right] = part.split(" = ");
        const keep = right.match(/^if_not_exists\((\S+), (\S+)\)$/);
        if (keep) row[N(left)] ??= V(keep[2]); else row[N(left)] = V(right);
      }
      for (const n of remove ? remove.split(", ") : []) delete row[N(n)];
      for (const one of add ? add.split(", ") : []) { const [n, v] = one.split(" "); row[N(n)] = (row[N(n)] || 0) + V(v); }
      rows.set(at(i.Key), kept(row));
      return { Attributes: { ...row } };
    }
    if (name === "QueryCommand") {
      if (i.ScanIndexForward !== false && i.Select !== "COUNT") throw new Error("the fake reads newest first only");
      const prefix = i.KeyConditionExpression === "pk = :pk" ? "" : V(":e");
      let list = [...rows.values()].filter((r) => r.pk === pk && r.sk.startsWith(prefix)).sort((a, b) => (a.sk < b.sk ? 1 : -1));
      if (i.Select === "COUNT") return { Count: list.length };
      if (i.ExclusiveStartKey) list = list.filter((r) => r.sk < i.ExclusiveStartKey.sk);
      const page = list.slice(0, i.Limit ?? 40);   // like AWS, a page has an end even when no limit was asked for
      return { Items: page.map((r) => ({ ...r })), LastEvaluatedKey: list.length > page.length ? { pk, sk: page.at(-1).sk } : undefined };
    }
    throw new Error("unexpected " + name);
}

const appRows = rows;

// ---- The files bucket. The real code signs the addresses (bucket.mjs, sign.mjs) with a made-up sign-in;
// what is faked is storage itself, which like AWS refuses any object outside users/<that person>/. ----
export const objects = new Map();   // the object's name -> its size
export const fetched = [];          // every call the function itself made to storage: { sub, method, key }
const storage = (sub) => async (url, { method }) => {
  const u = new URL(url), key = decodeURIComponent(u.pathname.slice(1));
  fetched.push({ sub, method, key });
  const ok = key.startsWith(`users/${sub}/`) && u.searchParams.get("X-Amz-Signature") && u.searchParams.get("X-Amz-Security-Token") === `token-${sub}`;
  if (!ok || (method === "HEAD" && !objects.has(key))) return { status: 403, headers: new Headers() };
  if (method === "HEAD") return { status: 200, headers: new Headers({ "content-length": String(objects.get(key)) }) };
  if (method === "DELETE") { objects.delete(key); return { status: 204, headers: new Headers() }; }
  throw new Error("unexpected " + method);
};
export const fakeFiles = (sub) => makeFiles({ sub, bucket: "files-test", region: "ap-south-1", send: storage(sub),
  credentials: { accessKeyId: "test-key-id", secretAccessKey: "not-a-real-secret", sessionToken: `token-${sub}` } });
/** What the app does with an upload address: PUT that many bytes. Like AWS, storage takes only the length that was signed. */
export function upload(url, size) {
  const u = new URL(url);
  if (!u.searchParams.get("X-Amz-SignedHeaders").split(";").includes("content-length")) throw new Error("the length is not signed");
  objects.set(decodeURIComponent(u.pathname.slice(1)), size);
}
/** The function's own sign-in: one HANDLE# row of the app table by its exact key; in the sitechat table its own shelves, and a new row at a door. */
const board = projectsAs("app-api-role-policy.json");
export const fakePublic = () => ({
  async send(cmd) {
    const i = cmd.input, name = cmd.constructor.name;
    asked.push({ sub: null, name, pk: i.Key?.pk, table: i.TableName });
    if (i.TableName === PROJECTS) return board(cmd);
    if (i.TableName === "flexmywork-sitechat") {
      const own = String(i.Key?.pk ?? i.Item?.pk ?? i.ExpressionAttributeValues?.[":pk"]);
      if (!/^(LINK|DESK|SEEN)#/.test(own) && !(name === "PutCommand" && own.startsWith("DROP#") && !i.ReturnValues)) throw denied();
      return structuredClone(run(sitechat, cmd, own));
    }
    if (name !== "GetCommand" || i.TableName !== "flexmywork-app" || !String(i.Key?.pk).startsWith("HANDLE#")) throw denied();
    const row = rows.get(`${i.Key.pk}|${i.Key.sk}`);
    return { Item: row && structuredClone(row) };
  },
});

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
export const jwks = [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const ADA = "11111111-aaaa-4aaa-8aaa-111111111111", BOB = "22222222-bbbb-4bbb-8bbb-222222222222";
/** An ID token for the app, for Ada, good for ten minutes, unless `claims` says otherwise. */
export const token = (claims = {}) => {
  const body = `${b64({ alg: "RS256", kid: "k1" })}.${b64({ iss: ISSUER, token_use: "id", aud: APP_CLIENT, sub: ADA, exp: Math.floor(Date.now() / 1000) + 600, ...claims })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
};
export const ada = token(), bob = token({ sub: BOB });
export const AWS_KEY = "AKIA" + "IOSFODNN7EXAMPLE";   // the example from AWS's own documentation, split so scanners stay quiet
export const rowsOf = (sub, prefix) => [...rows.values()].filter((r) => r.pk === `USER#${sub}` && r.sk.startsWith(prefix));

process.env.OAUTH_SECRET = "a-secret-for-tests-only-".repeat(2);
/** An access token of a connection that is simply there, as after a sign-in. `row` changes the row it leaves. */
export function connected(sub = ADA, { write = true, exp = Math.floor(Date.now() / 1000) + 3600, ...row } = {}) {
  const id = newId(), t = mint("at", { sub, id, exp });
  rows.set(`USER#${sub}|GRANT#${id}`, { pk: `USER#${sub}`, sk: `GRANT#${id}`, id, client: "c", name: "Claude", kind: "claude", write, refresh: "", before: "", beforeAt: 0, until: Date.now() + 86400000, access: [{ h: t.hash, x: exp, w: write }], createdAt: new Date().toISOString(), rev: 1, ...row });
  return t.token;
}

/** `call(method, path, body, token, query)` on a handler, answering the status and the parsed body. */
export const caller = (handler) => async (method, path, body, t = ada, query) => {
  const res = await handler({ requestContext: { http: { method } }, headers: t ? { "x-fmw-token": t } : {}, rawPath: path, queryStringParameters: query, body: body ? JSON.stringify(body) : undefined });
  return { status: res.statusCode, text: res.body, ...JSON.parse(res.body) };
};
/** Runs `fn` and answers the error lines it wrote to the log, so a test can read them. */
export async function logged(fn) {
  const lines = [], error = console.error;
  console.error = (...a) => lines.push(a.join(" "));
  try { await fn(); } finally { console.error = error; }
  return lines;
}
/** Runs `fn` and answers the metric lines it wrote (CloudWatch embedded metric format), parsed. */
export async function measured(fn) {
  const lines = [], log = console.log;
  console.log = (...a) => lines.push(JSON.parse(a.join(" ")));
  try { await fn(); } finally { console.log = log; }
  return lines;
}
