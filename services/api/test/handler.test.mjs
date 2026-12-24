// The handler's rules, checked without AWS: every database and mail call is replaced by a fake.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";

const rows = new Map();
const sent = [];
mock.method(SESv2Client.prototype, "send", async (cmd) => { sent.push(cmd.input); return {}; });
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name;
  if (name === "PutCommand") {
    if (rows.has(i.Item.email)) throw Object.assign(new Error("exists"), { name: "ConditionalCheckFailedException" });
    rows.set(i.Item.email, { ...i.Item }); return {};
  }
  if (name === "GetCommand") return { Item: rows.get(i.Key.email) };
  if (name === "UpdateCommand") {
    const row = rows.get(i.Key.email);
    const v = i.ExpressionAttributeValues || {};
    if (i.ConditionExpression?.includes("#s = :active") && row?.status !== "active") throw Object.assign(new Error("no"), { name: "ConditionalCheckFailedException" });
    if (i.ConditionExpression?.includes("score < :s") && row.score >= v[":s"]) throw Object.assign(new Error("no"), { name: "ConditionalCheckFailedException" });
    if (!row) { rows.set(i.Key.email, {}); }
    const r = rows.get(i.Key.email);
    if (v[":m"]) { r.message = v[":m"]; r.gif = v[":g"]; r.wall = "1"; r.noteAt = v[":t"]; }
    if (v[":u"]) { r.status = "unsubscribed"; delete r.wall; }
    if (v[":a"]) r.status = "active";
    if (v[":s"]) r.score = v[":s"];
    return {};
  }
  if (name === "QueryCommand") return { Items: [...rows.values()].filter((r) => r.wall).map((r) => ({ email: r.email, message: r.message, gif: r.gif, noteAt: r.noteAt })) };
  throw new Error("unexpected " + name);
});

const { handler } = await import("../src/handler.mjs");
const call = async (method, path, body) => {
  const res = await handler({ requestContext: { http: { method } }, rawPath: path, body: body ? JSON.stringify(body) : undefined });
  return { status: res.statusCode, ...JSON.parse(res.body) };
};

test("signing up stores the address and sends one welcome email", async () => {
  assert.equal((await call("POST", "/api/subscribe", { email: "not-an-email" })).status, 400);
  const a = await call("POST", "/api/subscribe", { email: " Ada@Example.com " });
  assert.deepEqual([a.status, a.already], [200, false]);
  assert.ok(rows.has("ada@example.com"));
  assert.equal(sent.length, 1);
  assert.match(sent[0].Content.Simple.Body.Html.Data, /unsubscribe\?e=ada%40example\.com/);
  const again = await call("POST", "/api/subscribe", { email: "ada@example.com" });
  assert.equal(again.already, true);
  assert.equal(sent.length, 1, "no second welcome email");
});
test("bots that fill the hidden field are ignored", async () => {
  const r = await call("POST", "/api/subscribe", { email: "bot@example.com", website: "http://spam" });
  assert.equal(r.status, 200);
  assert.ok(!rows.has("bot@example.com"));
});
test("only people on the list can pin a note; links and bad GIFs are refused", async () => {
  assert.equal((await call("POST", "/api/wall", { email: "stranger@example.com", message: "hello there" })).status, 422);
  assert.equal((await call("POST", "/api/wall", { email: "ada@example.com", message: "see https://spam.example" })).status, 400);
  assert.equal((await call("POST", "/api/wall", { email: "ada@example.com", message: "nice", gif: "https://evil.example/x.gif" })).status, 400);
  assert.equal((await call("POST", "/api/wall", { email: "ada@example.com", message: "Shipping this!", gif: "https://giphy.com/gifs/dance-abc123DEF45" })).status, 200);
});
test("the wall never returns an email address", async () => {
  const r = await call("GET", "/api/wall");
  assert.equal(r.notes.length, 1);
  assert.deepEqual(Object.keys(r.notes[0]).sort(), ["createdAt", "gif", "message"]);
  assert.ok(!JSON.stringify(r).includes("ada@"));
});
test("unsubscribing needs the token from the email and takes the note down", async () => {
  assert.equal((await call("POST", "/api/unsubscribe", { email: "ada@example.com", token: "guess" })).status, 400);
  assert.equal((await call("POST", "/api/unsubscribe", { email: "ada@example.com" })).status, 400);
  assert.equal(rows.get("ada@example.com").status, "active");
  assert.equal((await call("POST", "/api/unsubscribe", { email: "ada@example.com", token: rows.get("ada@example.com").token })).status, 200);
  assert.equal(rows.get("ada@example.com").status, "unsubscribed");
  assert.equal((await call("GET", "/api/wall")).notes.length, 0);
});
test("unknown routes and oversized bodies are refused", async () => {
  assert.equal((await call("POST", "/api/nope", { a: 1 })).status, 400);
  assert.equal((await call("DELETE", "/api/wall")).status, 405);
  const big = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/subscribe", body: JSON.stringify({ email: "a@b.co", pad: "x".repeat(5000) }) });
  assert.equal(big.statusCode, 400);
});

test("public lists may be cached by the CDN, everything else may not", async () => {
  const { handler } = await import("../src/handler.mjs");
  const get = (path) => handler({ requestContext: { http: { method: "GET" } }, rawPath: path });
  assert.match((await get("/api/wall")).headers["cache-control"], /s-maxage=30/);
  assert.match((await get("/api/scores")).headers["cache-control"], /s-maxage=30/);
  assert.equal((await get("/api/nope")).headers["cache-control"], "no-store");
});
