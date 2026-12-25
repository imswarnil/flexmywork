// The captcha check, without Cloudflare or AWS: the call out is a fake, and so are the database and mail.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { verifyCaptcha } from "../src/captcha.mjs";

const answer = (body, status = 200) => { const calls = []; const fetch = async (url, init) => { calls.push({ url, init }); return { status, json: async () => body }; }; return { fetch, calls }; };
const quiet = () => mock.method(console, "error", () => {});

test("without a secret the check is skipped and nothing is asked", async () => {
  const f = answer({ success: false });
  assert.equal(await verifyCaptcha("anything", { secret: "", fetch: f.fetch }), true);
  assert.equal(await verifyCaptcha(undefined, { secret: undefined, fetch: f.fetch }), true);
  assert.equal(f.calls.length, 0);
});
test("a missing, odd or over-long token is refused without asking", async () => {
  const f = answer({ success: true });
  for (const t of [undefined, "", 7, {}, "x".repeat(2049)]) assert.equal(await verifyCaptcha(t, { secret: "s", fetch: f.fetch }), false);
  assert.equal(f.calls.length, 0);
});
test("Cloudflare's yes and no are followed", async () => {
  assert.equal(await verifyCaptcha("tok", { secret: "s", fetch: answer({ success: true }).fetch }), true);
  assert.equal(await verifyCaptcha("tok", { secret: "s", fetch: answer({ success: false, "error-codes": ["invalid-input-response"] }).fetch }), false);
});
test("only the secret and the token are sent", async () => {
  const f = answer({ success: true });
  await verifyCaptcha("tok en&x=1", { secret: "sec ret", fetch: f.fetch });
  const { url, init } = f.calls[0], sent = new URLSearchParams(init.body);
  assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.equal(init.method, "POST");
  assert.equal(init.headers["content-type"], "application/x-www-form-urlencoded");
  assert.deepEqual([...sent.keys()].sort(), ["response", "secret"]);
  assert.deepEqual([sent.get("secret"), sent.get("response")], ["sec ret", "tok en&x=1"]);
  assert.ok(init.signal instanceof AbortSignal);
});
test("when Cloudflare cannot be asked the form still works, and neither token nor secret is logged", async () => {
  const log = quiet();
  assert.equal(await verifyCaptcha("tok-123", { secret: "sec-456", fetch: answer({}, 503).fetch }), true);
  assert.equal(await verifyCaptcha("tok-123", { secret: "sec-456", fetch: async () => { throw Object.assign(new Error("tok-123 sec-456"), { name: "TimeoutError" }); } }), true);
  assert.equal(await verifyCaptcha("tok-123", { secret: "sec-456", fetch: answer({ odd: 1 }).fetch }), true);
  assert.equal(await verifyCaptcha("tok-123", { secret: "sec-456", fetch: async () => ({ status: 200, json: async () => { throw new SyntaxError("not json"); } }) }), true);
  const said = JSON.stringify(log.mock.calls.map((c) => c.arguments));
  assert.equal(log.mock.calls.length, 4);
  assert.ok(!said.includes("tok-123") && !said.includes("sec-456"));
  log.mock.restore();
});

// ---- the router ----
const writes = [], mails = [];
mock.method(SESv2Client.prototype, "send", async (cmd) => { mails.push(cmd.input); return {}; });
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const name = cmd.constructor.name;
  if (name === "GetCommand") return { Item: undefined };
  if (name === "QueryCommand") return { Items: [] };
  writes.push(name); return {};
});
let cloudflare = { success: true };
const asked = [];
mock.method(globalThis, "fetch", async (url, init) => { asked.push({ url: String(url), init }); return { status: 200, json: async () => cloudflare }; });
process.env.VOTE_SALT = "test-salt";
process.env.SETTINGS_TTL_MS = "0";
const { handler } = await import("../src/handler.mjs");
const call = async (method, path, body, headers) => {
  const res = await handler({ requestContext: { http: { method } }, headers, rawPath: path, body: body ? JSON.stringify(body) : undefined });
  return { status: res.statusCode, ...JSON.parse(res.body) };
};
const FORMS = [
  ["/api/subscribe", { email: "ada@example.com" }],
  ["/api/contact", { name: "Ada", email: "ada@example.com", topic: "question", message: "When does it open for everyone?", newsletter: true }],
  ["/api/wall", { email: "ada@example.com", message: "hello there" }],
  ["/api/scores", { email: "ada@example.com", name: "Ada", score: 900, wpm: 60 }],
];
const fresh = () => { writes.length = 0; mails.length = 0; asked.length = 0; };

test("with a secret, a form without a token is refused and nothing is written or sent", async () => {
  process.env.TURNSTILE_SECRET = "sec";
  fresh();
  for (const [path, body] of FORMS) {
    const r = await call("POST", path, body);
    assert.deepEqual([r.status, r.ok, r.captcha], [400, false, true], path);
    assert.match(r.error, /not a robot/);
  }
  assert.deepEqual([writes.length, mails.length, asked.length], [0, 0, 0]);
});
test("with a secret, a token Cloudflare refuses stops the form", async () => {
  process.env.TURNSTILE_SECRET = "sec";
  cloudflare = { success: false }; fresh();
  for (const [path, body] of FORMS) assert.equal((await call("POST", path, { ...body, captcha: "bad" })).captcha, true, path);
  assert.deepEqual([writes.length, mails.length, asked.length], [0, 0, 4]);
});
test("with a secret, a good token lets each form through, asked once per request", async () => {
  process.env.TURNSTILE_SECRET = "sec";
  cloudflare = { success: true };
  for (const [path, body] of FORMS) {
    fresh();
    const r = await call("POST", path, { ...body, captcha: "good" });
    assert.deepEqual([r.status, r.ok], [200, true], path);
    assert.equal(asked.length, 1, path);   // contact with the newsletter box joins the list without a second check
    assert.equal(new URLSearchParams(asked[0].init.body).get("response"), "good");
    assert.ok(writes.length > 0, path);
  }
});
test("votes, page counts and the lists are never checked", async () => {
  process.env.TURNSTILE_SECRET = "sec";
  fresh();
  assert.equal((await call("POST", "/api/hit", { first: true })).status, 200);
  const v = await call("POST", "/api/vote", {}, { "x-fmw-ip": "203.0.113.9" });
  assert.deepEqual([v.status, v.captcha], [200, undefined]);
  assert.equal((await call("GET", "/api/wall")).status, 200);
  const u = await call("POST", "/api/unsubscribe", { email: "ada@example.com", token: "nope" });
  assert.equal(u.captcha, undefined);
  assert.equal(asked.length, 0);
});
test("without a secret the forms work as before, token or not", async () => {
  delete process.env.TURNSTILE_SECRET;
  fresh();
  for (const [path, body] of FORMS) assert.equal((await call("POST", path, body)).status, 200, path);
  assert.equal((await call("POST", "/api/subscribe", { email: "bob@example.com", captcha: "whatever" })).status, 200);
  assert.equal(asked.length, 0);
});
test("a full contact message with a full-length token fits", async () => {
  delete process.env.TURNSTILE_SECRET;
  const r = await call("POST", "/api/contact", { name: "Ada", email: "ada@example.com", topic: "question", message: "m".repeat(2000), captcha: "t".repeat(2048) });
  assert.equal(r.status, 200);
});
