// The admin API's rules, checked without AWS: every AWS call is replaced by a fake.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { CloudWatchClient } from "@aws-sdk/client-cloudwatch";
import { CostExplorerClient } from "@aws-sdk/client-cost-explorer";
import { BudgetsClient } from "@aws-sdk/client-budgets";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { ISSUER, APP_CLIENT, ADMIN_CLIENT } from "../../api/src/token.mjs";

const list = new Map([
  ["ada@example.com", { email: "ada@example.com", status: "active", topics: new Set(["product", "tips"]), segments: new Set(["waitlist", "wall"]), createdAt: new Date().toISOString(), source: "landing", wall: "1", message: "Hello wall", noteAt: "2026-12-24T10:00:00.000Z", welcomeSentAt: "x" }],
  ["bob@example.com", { email: "bob@example.com", status: "unsubscribed", createdAt: "2026-12-01T00:00:00.000Z", source: "contact" }],
  ["#stats", { email: "#stats", visits: 40, signups: 2 }],
  ["#votes", { email: "#votes", documents: 3, "work-log": 5 }],
]);
const contact = new Map([
  ["2026-12-24T09:00:00.000Z#aaaa", { id: "2026-12-24T09:00:00.000Z#aaaa", createdAt: "2026-12-24T09:00:00.000Z", status: "new", name: "Cy", email: "cy@example.com", topic: "idea", message: "Please add dark mode." }],
  ["#day#2026-12-24", { id: "#day#2026-12-24", n: 1 }],
]);
let billCalls = 0;
const asked = [];
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name;
  asked.push({ name, ...i });
  if (name === "ScanCommand") {
    if (i.TableName === "flexmywork-contact") return { Items: [...contact.values()].filter((r) => r.createdAt) };
    return { Items: [...list.values()].filter((r) => r.status).map(({ email, message, ...rest }) => rest) };   // what the projection leaves
  }
  if (name === "QueryCommand") return { Items: [...list.values()].filter((r) => r.wall).map((r) => ({ email: r.email, message: r.message, noteAt: r.noteAt })) };
  if (name === "GetCommand") return { Item: list.get(i.Key.email) };
  if (name === "UpdateCommand") {
    if (i.TableName === "flexmywork-contact") {
      const m = contact.get(i.Key.id);
      if (!m?.createdAt) throw Object.assign(new Error("no"), { name: "ConditionalCheckFailedException" });
      m.status = i.ExpressionAttributeValues[":s"]; return {};
    }
    const r = list.get(i.Key.email) || { email: i.Key.email };
    if (i.UpdateExpression.startsWith("REMOVE")) { delete r.wall; delete r.message; }
    else for (const [k, n] of Object.entries(i.ExpressionAttributeNames)) r[n] = i.ExpressionAttributeValues[k === "#k" ? ":off" : k === "#d" ? ":d" : ":a"];
    list.set(i.Key.email, r); return {};
  }
  throw new Error("unexpected " + name);
});
mock.method(DynamoDBClient.prototype, "send", async () => ({ Table: { ItemCount: 4, TableSizeBytes: 900 } }));
mock.method(SESv2Client.prototype, "send", async () => ({ SendQuota: { Max24HourSend: 50000, SentLast24Hours: 3, MaxSendRate: 14 }, ProductionAccessEnabled: true, SendingEnabled: true }));
mock.method(CloudWatchClient.prototype, "send", async (cmd) => ({ MetricDataResults: cmd.input.MetricDataQueries.map((q) => ({ Id: q.Id, Timestamps: [new Date("2026-12-23"), new Date("2026-12-24")], Values: [10, 5] })) }));
mock.method(CostExplorerClient.prototype, "send", async (cmd) => {
  billCalls += 1;
  if (cmd.constructor.name === "GetCostForecastCommand") return { Total: { Amount: "0.5" } };
  const byService = cmd.input.GroupBy[0].Key === "SERVICE";
  return { ResultsByTime: [{ Groups: (byService ? [["Amazon CloudFront", "0.20"], ["AWS Lambda", "1.10"], ["Tax", "0.00001"]] : [["Usage", "1.30"], ["Credit", "-1.00"]]).map(([k, a]) => ({ Keys: [k], Metrics: { UnblendedCost: { Amount: a } } })) }] };
});
mock.method(BudgetsClient.prototype, "send", async () => ({ Budget: { BudgetLimit: { Amount: "40.0", Unit: "USD" } } }));
mock.method(CognitoIdentityProviderClient.prototype, "send", async () => ({ UserPool: { EstimatedNumberOfUsers: 1 } }));

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwks = [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (claims = {}) => {
  const body = `${b64({ alg: "RS256", kid: "k1" })}.${b64({ iss: ISSUER, token_use: "id", aud: ADMIN_CLIENT, sub: "owner-1", "cognito:groups": ["owner"], exp: Math.floor(Date.now() / 1000) + 600, ...claims })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
};
const { makeHandler } = await import("../src/handler.mjs");
const handler = makeHandler({ jwks });
const call = async (method, path, body, t = token()) => {
  const res = await handler({ requestContext: { http: { method } }, headers: t ? { "x-fmw-token": t } : {}, rawPath: path, body: body ? JSON.stringify(body) : undefined });
  return { status: res.statusCode, text: res.body, ...JSON.parse(res.body) };
};

test("nothing opens without an owner or admin token made for the admin page", async () => {
  for (const [method, path] of [["GET", "/api/overview"], ["GET", "/api/messages"], ["POST", "/api/email"], ["POST", "/api/wall-remove"]]) {
    assert.equal((await call(method, path, { key: "emails", on: false }, null)).status, 401, "no token");
    assert.equal((await call(method, path, { key: "emails", on: false }, token({ "cognito:groups": ["user"] }))).status, 401, "signed in, wrong group");
    assert.equal((await call(method, path, { key: "emails", on: false }, token({ "cognito:groups": undefined }))).status, 401, "no group");
    assert.equal((await call(method, path, { key: "emails", on: false }, token({ aud: APP_CLIENT }))).status, 401, "a token from the app");
    assert.equal((await call(method, path, { key: "emails", on: false }, token({ exp: 1 }))).status, 401, "expired");
  }
  assert.equal(list.get("#settings"), undefined, "nothing was changed");
});

test("the list is numbers only: no address in overview or newsletter", async () => {
  const o = await call("GET", "/api/overview");
  assert.deepEqual([o.status, o.visits, o.signups, o.list.active, o.list.unsubscribed, o.newMessages], [200, 40, 2, 1, 1, 1]);
  assert.equal(o.votes[0].id, "work-log");
  const n = await call("GET", "/api/newsletter");
  assert.deepEqual([n.active, n.unsubscribed, n.welcomed, n.notes, n.bySource.landing], [1, 1, 1, 1, 1]);
  assert.equal(n.topics.find((t) => t.id === "product").people, 1);
  assert.equal(n.days.length, 30);
  assert.equal(n.days.at(-1).joined, 1);
  assert.ok(!o.text.includes("@") && !n.text.includes("@"));
  const scan = asked.find((a) => a.name === "ScanCommand" && a.TableName === "flexmywork-newsletter");
  assert.ok(!/\bemail\b|token/.test(scan.ProjectionExpression), "the address and link secret are never asked for");
});

test("email can be stopped and started, one journey or all of it", async () => {
  const before = await call("GET", "/api/email");
  assert.deepEqual([before.on, before.journeys.find((j) => j.key === "welcome").on, before.account.sent], [true, true, 3]);
  assert.equal((await call("POST", "/api/email", { key: "password", on: false })).status, 400);
  assert.equal((await call("POST", "/api/email", { key: "welcome", on: "no" })).status, 400);
  const off = await call("POST", "/api/email", { key: "welcome", on: false });
  assert.equal(off.journeys.find((j) => j.key === "welcome").on, false);
  assert.equal(list.get("#settings").welcomeOff, true);
  assert.equal((await call("POST", "/api/email", { key: "emails", on: false })).on, false);
  assert.equal((await call("GET", "/api/overview")).emailStopped, true);
  assert.equal((await call("POST", "/api/email", { key: "emails", on: true })).on, true);
  assert.equal(before.journeys.find((j) => j.key === "signinCode").stop, false, "the sign-in code cannot be stopped");
});

test("messages can be read and marked done; a note can be taken off the wall", async () => {
  const m = await call("GET", "/api/messages");
  assert.deepEqual([m.messages.length, m.messages[0].name], [1, "Cy"]);
  assert.equal((await call("POST", "/api/message", { id: m.messages[0].id, status: "done" })).status, 200);
  assert.equal((await call("POST", "/api/message", { id: "#day#2026-12-24", status: "done" })).status, 400, "a counter is not a message");
  assert.equal((await call("POST", "/api/message", { id: m.messages[0].id, status: "deleted" })).status, 400);
  const w = await call("GET", "/api/wall");
  assert.equal(w.notes[0].message, "Hello wall");
  assert.ok(/^[a-f0-9]{20}$/.test(w.notes[0].id), "a note is named by a scramble, not by the address");
  assert.deepEqual([w.notes[0].email, w.notes[0].name], ["ada@example.com", ""], "who wrote it, for the signed-in owner");
  for (const t of [null, token({ "cognito:groups": ["user"] }), token({ aud: APP_CLIENT })]) { const shut = await call("GET", "/api/wall", null, t); assert.equal(shut.status, 401); assert.ok(!shut.text.includes("@") && !shut.notes, "and for nobody else"); }
  assert.equal((await call("POST", "/api/wall-remove", { id: "nope" })).status, 400);
  assert.equal((await call("POST", "/api/wall-remove", { id: w.notes[0].id })).status, 200);
  assert.equal((await call("GET", "/api/wall")).notes.length, 0);
  assert.equal(list.get("ada@example.com").status, "active", "the person stays on the list");
});

test("usage and cost: totals, the biggest service first, and the bill is read once", async () => {
  const u = await call("GET", "/api/usage");
  assert.deepEqual([u.functions[0].calls, u.functions[0].errors, u.site.requests, u.tables[0].rows, u.accounts], [15, 15, 15, 4, 1]);
  const c = await call("GET", "/api/costs");
  assert.deepEqual(c.byService.map((s) => s.service), ["AWS Lambda", "Amazon CloudFront"]);
  assert.deepEqual([Number(c.used.toFixed(2)), c.credits, Number(c.toPay.toFixed(2)), Number(c.forecast.toFixed(2)), c.budget.limit], [1.3, 1, 0.3, 1.8, 40]);
  const calls = billCalls;
  assert.equal((await call("GET", "/api/costs")).used, c.used);
  assert.equal(billCalls, calls, "the second look comes from what was kept");
  assert.equal((await call("GET", "/api/unknown")).status, 400);
  assert.equal((await call("DELETE", "/api/wall")).status, 405);
});

test("the newer routes are closed without a token too", async () => {
  for (const [method, path] of [["GET", "/api/support"], ["POST", "/api/support-thread"], ["POST", "/api/support-reply"], ["POST", "/api/support-close"], ["POST", "/api/post-import"], ["POST", "/api/template-test"],
    ["GET", "/api/signin-email"], ["POST", "/api/signin-email"], ["POST", "/api/signin-email-test"], ["POST", "/api/message-reply"], ["POST", "/api/message-preview"]]) {
    assert.equal((await call(method, path, { id: "x" }, null)).status, 401, path);
    assert.equal((await call(method, path, { id: "x" }, token({ "cognito:groups": ["user"] }))).status, 401, path + ", wrong group");
  }
});
