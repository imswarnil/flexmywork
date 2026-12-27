// A small stand-in for the tables, the mailbox, the pictures and the sign-in service. The expressions are really
// evaluated, and it is strict where DynamoDB is: reserved words, unused names, empty sets and empty keys throw.
import { mock } from "node:test";
import { readFileSync } from "node:fs";
import { generateKeyPairSync, sign } from "node:crypto";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { S3Client } from "@aws-sdk/client-s3";
import { CloudWatchClient } from "@aws-sdk/client-cloudwatch";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { ISSUER, APP_CLIENT, ADMIN_CLIENT } from "../../api/src/token.mjs";

export const LIST = "flexmywork-newsletter", CONTACT = "flexmywork-contact", SUPPORT = "flexmywork-support", SIGNALS = "flexmywork-signals", BILLING = "flexmywork-billing", PROJECTS = "flexmywork-projects";
const KEYS = { [LIST]: ["email"], [CONTACT]: ["id"], [SUPPORT]: ["pk", "sk"], [SIGNALS]: ["pk", "sk"], [BILLING]: ["pk", "sk"], [PROJECTS]: ["pk", "sk"] };
// the words from DynamoDB's list of reserved ones that our field names could meet
const RESERVED = new Set(`action add all and any array as asc between by case class column comment condition connection copy count counter create current cursor data database date day days default delete desc describe domain drop
  duration each else end error exists explain false file files filter first flag float for format from function general get global go grant group grouping hash having hidden host hour hours id_ identity if in include index inner
  input insert int integer into is items join key keys language large last left length level like limit list local location log long lower map match max maxlen member merge method min minute minutes mod mode modify month name names
  national natural new next no none not null number numeric object of off offset old on online only open operation option or order out outer output over owner parameter partition password path percent permission position power
  prepare previous primary private process processed project public purge queue range raw read record reference region release rename repeat replace request reset resource result return role row rows rule save scan schema scope
  scroll search second section segment segments select session set share similar size skip some sort source space split start state statement static statistics status storage store string subset sum sync table then time timestamp
  to token total trigger true truncate ttl type undefined unique unit unknown update upper url usage use user users using uuid value values varchar variable view views visible wait when where while window with work wrapped write year zone`.split(/\s+/));
const invalid = (m) => Object.assign(new Error(m), { name: "ValidationException" });
const failed = () => Object.assign(new Error("condition"), { name: "ConditionalCheckFailedException" });

export const tables = { [LIST]: new Map(), [CONTACT]: new Map(), [SUPPORT]: new Map(), [SIGNALS]: new Map(), [BILLING]: new Map(), [PROJECTS]: new Map() };
export const calls = [], mails = [], files = new Map(), pool = new Map();
export const quota = { Max24HourSend: 50000, SentLast24Hours: 0, MaxSendRate: 14 };
export const hooks = { before: null, mail: null, accounts: null };   // a test can step in: just before a write, on a send, on the sign-in service
const idOf = (table, item) => KEYS[table].map((k) => { const v = item[k]; if (typeof v !== "string" || !v) throw invalid(`empty key ${k}`); return v; }).join("|");
export const put = (table, item) => { tables[table].set(idOf(table, item), structuredClone(item)); return item; };
export const get = (table, ...key) => tables[table].get(key.join("|"));
export const list = (key) => get(LIST, key);
export function reset() { for (const t of Object.values(tables)) t.clear(); calls.length = 0; mails.length = 0; files.clear(); pool.clear(); Object.assign(hooks, { before: null, mail: null, accounts: null, missing: null }); Object.assign(quota, { Max24HourSend: 50000, SentLast24Hours: 0 }); }

/** The project board keeps to the real policy file: a call AWS would refuse is refused here. */
const boardRules = JSON.parse(readFileSync(new URL("../../../infra/admin-api-role-policy.json", import.meta.url), "utf8")).Statement.filter((s) => String(s.Resource).endsWith(`table/${PROJECTS}`));
function mayBoard(name, i) {
  const pk = i.Key?.pk ?? i.Item?.pk ?? i.ExpressionAttributeValues[":pk"], word = `dynamodb:${name === "Query" ? name : `${name}Item`}`;
  const like = (p) => (p.endsWith("*") ? pk.startsWith(p.slice(0, -1)) : pk === p);
  if (!boardRules.some((s) => [s.Action].flat().includes(word) && s.Condition["ForAllValues:StringLike"]["dynamodb:LeadingKeys"].some(like))) throw Object.assign(new Error(`${word} ${pk}`), { name: "AccessDeniedException" });
}
function reader(input) {
  const names = input.ExpressionAttributeNames || {}, values = input.ExpressionAttributeValues || {}, used = new Set();
  const lex = (s) => s.match(/<>|<=|>=|[()=<>,+]|[#:]?[A-Za-z_][A-Za-z0-9_.]*|\S/g) || [];
  const nameOf = (t) => {
    if (t.startsWith("#")) { used.add(t); if (!(t in names)) throw invalid(`no name ${t}`); return names[t]; }
    if (!/^[A-Za-z_]\w*$/.test(t)) throw invalid(`bad name ${t}`);
    if (RESERVED.has(t.toLowerCase())) throw invalid(`reserved word ${t}`);
    return t;
  };
  const valueOf = (t) => { used.add(t); if (!(t in values) || values[t] === undefined) throw invalid(`no value ${t}`); const v = values[t]; if (v instanceof Set && !v.size) throw invalid("empty set"); return v; };
  const has = (box, v) => (box instanceof Set ? box.has(v) : Array.isArray(box) ? box.includes(v) : typeof box === "string" && box.includes(v));
  // a condition: gives a function of the item
  const condition = (text) => {
    const t = lex(text); let i = 0;
    const eat = (x) => { if (t[i++] !== x) throw invalid(`expected ${x} in ${text}`); };
    const operand = () => { const x = t[i++]; if (x.startsWith(":")) { const v = valueOf(x); return () => v; } const n = nameOf(x); return (r) => r?.[n]; };
    const one = () => {
      if (t[i] === "NOT") { i++; const f = one(); return (r) => !f(r); }
      if (t[i] === "(") { i++; const f = any(); eat(")"); return f; }
      if (["attribute_exists", "attribute_not_exists"].includes(t[i])) { const not = t[i++] === "attribute_not_exists"; eat("("); const n = nameOf(t[i++]); eat(")"); return (r) => (r?.[n] === undefined) === not; }
      if (["begins_with", "contains"].includes(t[i])) { const f = t[i++]; eat("("); const a = operand(); eat(","); const b = operand(); eat(")"); return (r) => (f === "contains" ? has(a(r), b(r)) : typeof a(r) === "string" && a(r).startsWith(b(r))); }
      const a = operand(), op = t[i++], b = operand();
      return (r) => { const x = a(r), y = b(r); if (op === "=") return x === y; if (op === "<>") return x !== y; if (x === undefined || y === undefined || typeof x !== typeof y) return false; return op === "<" ? x < y : op === "<=" ? x <= y : op === ">" ? x > y : x >= y; };
    };
    const all = () => { const l = [one()]; while (t[i] === "AND") { i++; l.push(one()); } return (r) => l.every((f) => f(r)); };
    const any = () => { const l = [all()]; while (t[i] === "OR") { i++; l.push(all()); } return (r) => l.some((f) => f(r)); };
    const f = any(); if (i !== t.length) throw invalid(`left over in ${text}`); return f;
  };
  const update = (text, was) => {
    const t = lex(text), r = structuredClone(was); let i = 0;
    const val = () => {
      const x = t[i++]; let v;
      if (["if_not_exists", "list_append"].includes(x)) { i++; let a, b; if (x === "if_not_exists") { a = was[nameOf(t[i++])]; i++; b = val(); v = a === undefined ? b : a; } else { a = val(); i++; b = val(); if (!Array.isArray(a) || !Array.isArray(b)) throw invalid("list_append needs lists"); v = [...a, ...b]; } i++; }
      else v = x.startsWith(":") ? valueOf(x) : was[nameOf(x)];
      if (t[i] === "+") { i++; v += val(); }
      return structuredClone(v);
    };
    const touched = new Set(), touch = (n) => { if (touched.has(n)) throw invalid(`two paths overlap: ${n}`); touched.add(n); return n; };
    while (i < t.length) {
      const verb = t[i++];
      do {
        if (t[i] === ",") i++;
        const n = touch(nameOf(t[i++]));
        if (verb === "SET") { if (t[i++] !== "=") throw invalid(text); r[n] = val(); }
        else if (verb === "REMOVE") delete r[n];
        else if (verb === "ADD") { const v = valueOf(t[i++]); if (v instanceof Set) r[n] = new Set([...(r[n] || []), ...v]); else r[n] = (r[n] || 0) + v; }
        else if (verb === "DELETE") { const v = valueOf(t[i++]); const left = new Set([...(r[n] || [])].filter((x) => !v.has(x))); if (left.size) r[n] = left; else delete r[n]; }
        else throw invalid(`unknown ${verb}`);
      } while (t[i] === ",");
    }
    return r;
  };
  const fields = (text) => { const l = text && text.split(",").map((x) => nameOf(x.trim())); return (r) => (l ? Object.fromEntries(l.filter((n) => r[n] !== undefined).map((n) => [n, structuredClone(r[n])])) : structuredClone(r)); };
  const done = () => { for (const k of [...Object.keys(names), ...Object.keys(values)]) if (!used.has(k)) throw invalid(`not used: ${k}`); };
  return { condition, update, fields, done };
}
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name.replace("Command", "");
  calls.push({ name, ...i });
  if (name === "BatchWrite") {
    for (const [table, asks] of Object.entries(i.RequestItems)) { if (!asks.length || asks.length > 25) throw invalid("batch size"); for (const a of asks) tables[table].delete(idOf(table, a.DeleteRequest.Key)); }
    return {};
  }
  if (i.TableName === PROJECTS) mayBoard(name, i);
  const rows = tables[i.TableName];
  if (hooks.missing?.includes(i.TableName)) throw Object.assign(new Error("no table"), { name: "ResourceNotFoundException" });
  if (!rows) throw Object.assign(new Error("no table " + i.TableName), { name: "AccessDeniedException" });
  const x = reader(i), keep = i.FilterExpression ? x.condition(i.FilterExpression) : () => true;
  if (name === "Get") { const r = rows.get(idOf(i.TableName, i.Key)); return { Item: r && structuredClone(r) }; }
  if (name === "Scan") { const f = x.fields(i.ProjectionExpression); x.done(); return { Items: [...rows.values()].filter(keep).map(f) }; }
  if (name === "Query") {
    const c = x.condition(i.KeyConditionExpression), f = x.fields(i.ProjectionExpression); x.done();
    const by = i.IndexName === "wall-index" ? "noteAt" : i.IndexName === "inbox" ? "lastAt" : "sk";
    const hit = [...rows.values()].filter((r) => c(r) && keep(r)).sort((a, b) => String(a[by]).localeCompare(String(b[by])));
    if (i.ScanIndexForward === false) hit.reverse();
    return { Items: hit.slice(0, i.Limit).map(f) };
  }
  await hooks.before?.(name, i);
  const key = i.Item ? idOf(i.TableName, i.Item) : idOf(i.TableName, i.Key), was = rows.get(key);
  const fine = i.ConditionExpression ? x.condition(i.ConditionExpression)(was) : true;
  if (name === "Delete") { x.done(); if (!fine) throw failed(); rows.delete(key); return {}; }
  if (name === "Put") { x.done(); if (!fine) throw failed(); rows.set(key, structuredClone(i.Item)); return {}; }
  if (name === "Update") { const next = x.update(i.UpdateExpression, was || { ...i.Key }); x.done(); if (!fine) throw failed(); rows.set(key, next); return i.ReturnValues ? { Attributes: structuredClone(next) } : {}; }
  throw new Error("unexpected " + name);
});
mock.method(DynamoDBClient.prototype, "send", async (cmd) => { if (hooks.missing?.includes(cmd.input.TableName)) throw Object.assign(new Error("no table"), { name: "ResourceNotFoundException" }); return { Table: { ItemCount: 1, TableSizeBytes: 10 } }; });
mock.method(SESv2Client.prototype, "send", async (cmd) => {
  if (cmd.constructor.name === "GetAccountCommand") return { SendQuota: quota, SendingEnabled: true, ProductionAccessEnabled: true };
  const i = cmd.input, s = i.Content.Simple, mail = { to: i.Destination.ToAddresses[0], from: i.FromEmailAddress, reply: i.ReplyToAddresses, subject: s.Subject.Data, html: s.Body.Html.Data, text: s.Body.Text.Data, headers: s.Headers || [] };
  await hooks.mail?.(mail);
  mails.push(mail); return {};
});
mock.method(S3Client.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name;
  if (name === "PutObjectCommand") { files.set(i.Key, { size: i.Body.length, type: i.ContentType, at: new Date() }); return {}; }
  if (name === "DeleteObjectCommand") { files.delete(i.Key); return {}; }
  if (name === "ListObjectsV2Command") return { Contents: [...files].filter(([k]) => k.startsWith(i.Prefix)).map(([Key, f]) => ({ Key, Size: f.size, LastModified: f.at })) };
  throw new Error("unexpected " + name);
});
mock.method(CloudWatchClient.prototype, "send", async (cmd) => ({ MetricDataResults: cmd.input.MetricDataQueries.map((q) => ({ Id: q.Id, Timestamps: [], Values: [] })) }));
/** An account in the pool: { email, sub, status: CONFIRMED | FORCE_CHANGE_PASSWORD, groups, enabled, created }. */
export const account = (email, o = {}) => pool.set(email, { sub: `sub-${email.split("@")[0]}`, status: "CONFIRMED", groups: ["user"], enabled: true, created: new Date("2026-12-01T00:00:00.000Z"), ...o, email });
const attrs = (a) => [{ Name: "email", Value: a.email }, { Name: "sub", Value: a.sub }];
mock.method(CognitoIdentityProviderClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name;
  await hooks.accounts?.(name, i);
  const user = (a) => ({ Username: a.sub, Attributes: attrs(a), UserAttributes: attrs(a), UserStatus: a.status, Enabled: a.enabled, UserCreateDate: a.created, UserLastModifiedDate: a.created });
  const all = [...pool.values()], find = () => { const a = all.find((x) => x.sub === i.Username || x.email === i.Username); if (!a) throw Object.assign(new Error("no user"), { name: "UserNotFoundException" }); return a; };
  if (name === "ListUsersCommand") { const m = i.Filter?.match(/^(\w+)\s*\^?=\s*"(.*)"$/); return { Users: all.filter((a) => !m || (m[1] === "email" ? a.email === m[2] : a.sub === m[2])).map(user) }; }
  if (name === "ListGroupsCommand") return { Groups: ["owner", "admin", "user"].map((GroupName) => ({ GroupName })) };
  if (name === "ListUsersInGroupCommand") return { Users: all.filter((a) => a.groups.includes(i.GroupName)).map(user) };
  if (name === "AdminListGroupsForUserCommand") return { Groups: find().groups.map((GroupName) => ({ GroupName })) };
  if (name === "AdminGetUserCommand") return user(find());
  if (name === "AdminDeleteUserCommand") { pool.delete(find().email); return {}; }
  if (name === "AdminDisableUserCommand" || name === "AdminEnableUserCommand") { find().enabled = name === "AdminEnableUserCommand"; return {}; }
  if (name === "DescribeUserPoolCommand") return { UserPool: { EstimatedNumberOfUsers: pool.size } };
  throw new Error("unexpected " + name);
});

// nothing in these tests goes out to the network, and nothing private is ever logged
export const logged = [];
for (const k of ["log", "error"]) { mock.method(console, k, (...a) => { logged.push(a.map(String).join(" ")); }); }
export const fetched = [];
mock.method(globalThis, "fetch", async (url) => { fetched.push(String(url)); throw Object.assign(new Error("no network"), { name: "NoNetwork" }); });

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const OWNER = "owner@example.com";
export const token = (claims = {}) => {
  const body = `${b64({ alg: "RS256", kid: "k1" })}.${b64({ iss: ISSUER, token_use: "id", aud: ADMIN_CLIENT, sub: "sub-owner", email: OWNER, "cognito:groups": ["owner"], exp: Math.floor(Date.now() / 1000) + 600, ...claims })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
};
export const strangers = () => ({ "no token": null, "signed in, wrong group": token({ "cognito:groups": ["user"] }), "a token from the app": token({ aud: APP_CLIENT }), expired: token({ exp: 1 }) });
const { makeHandler } = await import("../src/handler.mjs");
export const handler = makeHandler({ jwks: [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }] });
const call = async (method, path, body, t = token()) => {
  const [rawPath, q] = path.split("?"), res = await handler({ requestContext: { http: { method } }, headers: t ? { "x-fmw-token": t } : {}, rawPath: `/api/${rawPath}`, queryStringParameters: Object.fromEntries(new URLSearchParams(q || "")), body: body ? JSON.stringify(body) : undefined });
  return { status: res.statusCode, text: res.body, ...JSON.parse(res.body), code: res.statusCode };
};
export const GET = (path, t) => call("GET", path, null, t), POST = (path, body = {}, t) => call("POST", path, body, t);
export const ago = (days, ms = 0) => new Date(Date.now() - days * 86400000 + ms).toISOString();
/** A person on the list. */
export const person = (email, o = {}) => put(LIST, { email, status: "active", token: `t-${email.split("@")[0]}`, createdAt: ago(20), consentAt: ago(20), source: "landing", topics: new Set(["product", "launch", "tips"]), segments: new Set(["waitlist"]), ...o });
/** Put last in every file: a part that failed quietly is still a fault, and no address may reach the log. */
export const quiet = (assert) => () => { const wrong = logged.filter((l) => /ValidationException|TypeError|ReferenceError|AccessDenied|@/.test(l)); assert.deepEqual([...new Set(wrong)], []); };
