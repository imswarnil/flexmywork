// The handler's rules, checked without AWS: every database and mail call is replaced by a fake.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";

const rows = new Map();
const sent = [];
const messages = [];
let contactToday = 0;
mock.method(SESv2Client.prototype, "send", async (cmd) => { sent.push(cmd.input); return {}; });
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name;
  if (i.TableName === "flexmywork-contact") {
    if (name === "PutCommand") { messages.push({ ...i.Item }); return {}; }
    if (contactToday >= i.ExpressionAttributeValues[":max"]) throw Object.assign(new Error("cap"), { name: "ConditionalCheckFailedException" });
    contactToday += 1; return {};
  }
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
    if (v[":one"] instanceof Set) {   // a vote: a set of card ids on the voter's row
      const have = new Set(row?.items || []), id = v[":id"], del = i.UpdateExpression.startsWith("DELETE");
      const fine = del ? have.has(id) : (!row?.items || (have.size < v[":most"] && !have.has(id)));
      if (!fine) throw Object.assign(new Error("no"), { name: "ConditionalCheckFailedException" });
      del ? have.delete(id) : have.add(id);
      rows.set(i.Key.email, { ...(row || {}), items: have, expiresAt: v[":x"] }); return {};
    }
    if (v[":n"] !== undefined) { const f = i.ExpressionAttributeNames["#v"]; const r0 = row || {}; r0[f] = (r0[f] || 0) + v[":n"]; rows.set(i.Key.email, r0); return {}; }
    if (!row) { rows.set(i.Key.email, {}); }
    const r = rows.get(i.Key.email);
    if (v[":inc"]) { const f = i.ExpressionAttributeNames["#f"]; r[f] = (r[f] || 0) + v[":inc"]; }
    if (v[":m"]) { r.message = v[":m"]; r.gif = v[":g"]; r.wall = "1"; r.noteAt = v[":t"]; }
    if (v[":u"]) { r.status = "unsubscribed"; delete r.wall; }
    if (v[":a"]) r.status = "active";
    if (v[":tp"]) r.topics = v[":tp"];
    if (v[":max"]) { if ((r.n || 0) >= v[":max"]) throw Object.assign(new Error("cap"), { name: "ConditionalCheckFailedException" }); r.n = (r.n || 0) + 1; }
    if (v[":seg"]) r.segments = new Set([...(r.segments || []), ...v[":seg"]]);
    if (v[":s"]) r.score = v[":s"];
    return {};
  }
  if (name === "QueryCommand") return { Items: [...rows.values()].filter((r) => r.wall).map((r) => ({ email: r.email, message: r.message, gif: r.gif, noteAt: r.noteAt })) };
  throw new Error("unexpected " + name);
});

process.env.VOTE_SALT = "test-salt";
process.env.SETTINGS_TTL_MS = "0";
const { handler } = await import("../src/handler.mjs");
const call = async (method, path, body, headers) => {
  const res = await handler({ requestContext: { http: { method, sourceIp: "130.176.0.1" } }, headers, rawPath: path, body: body ? JSON.stringify(body) : undefined });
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
test("a new person gets every topic and the waitlist segment; pinning a note adds a segment", async () => {
  const row = rows.get("ada@example.com");
  assert.deepEqual([...row.topics].sort(), ["launch", "product", "tips"]);
  assert.deepEqual([...row.segments].sort(), ["waitlist", "wall"]);
  assert.ok(row.consentAt);
});
test("preferences need the token, can be read and changed, and never accept unknown topics", async () => {
  const token = rows.get("ada@example.com").token;
  assert.equal((await call("POST", "/api/preferences", { email: "ada@example.com", token: "guess" })).status, 400);
  const now = await call("POST", "/api/preferences", { email: "ada@example.com", token });
  assert.equal(now.subscribed, true);
  assert.equal(now.topics.length, 3);
  assert.equal(now.choices.length, 3);
  const saved = await call("POST", "/api/preferences", { email: "ada@example.com", token, topics: ["tips", "everything", "tips"] });
  assert.deepEqual(saved.topics, ["tips"]);
  assert.deepEqual([...rows.get("ada@example.com").topics], ["tips"]);
  assert.ok(!JSON.stringify(now).includes("ada@"));
});
test("the welcome email stops at the daily cap, but people still join", async () => {
  const before = sent.length;
  const key = [...rows.keys()].find((k) => k.startsWith("#welcome#"));
  rows.get(key).n = 300;
  const r = await call("POST", "/api/subscribe", { email: "late@example.com" });
  assert.equal(r.status, 200);
  assert.ok(rows.has("late@example.com"));
  assert.equal(sent.length, before);
});
test("unsubscribing needs the token from the email and takes the note down", async () => {
  assert.equal((await call("POST", "/api/unsubscribe", { email: "ada@example.com", token: "guess" })).status, 400);
  assert.equal((await call("POST", "/api/unsubscribe", { email: "ada@example.com" })).status, 400);
  assert.equal(rows.get("ada@example.com").status, "active");
  assert.equal((await call("POST", "/api/unsubscribe", { email: "ada@example.com", token: rows.get("ada@example.com").token })).status, 200);
  assert.equal(rows.get("ada@example.com").status, "unsubscribed");
  assert.equal((await call("GET", "/api/wall")).notes.length, 0);
  const token = rows.get("ada@example.com").token;
  assert.equal((await call("POST", "/api/preferences", { email: "ada@example.com", token })).subscribed, false);
  // choosing a topic again brings them back; choosing none takes them off
  assert.equal((await call("POST", "/api/preferences", { email: "ada@example.com", token, topics: ["product"] })).subscribed, true);
  assert.equal(rows.get("ada@example.com").status, "active");
  await call("POST", "/api/preferences", { email: "ada@example.com", token, topics: [] });
  assert.equal(rows.get("ada@example.com").status, "unsubscribed");
});
test("unknown routes and oversized bodies are refused", async () => {
  assert.equal((await call("POST", "/api/nope", { a: 1 })).status, 400);
  assert.equal((await call("DELETE", "/api/wall")).status, 405);
  const big = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/subscribe", body: JSON.stringify({ email: "a@b.co", pad: "x".repeat(9000) }) });
  assert.equal(big.statusCode, 400);
});

test("public lists may be cached by the CDN, everything else may not", async () => {
  const { handler } = await import("../src/handler.mjs");
  const get = (path) => handler({ requestContext: { http: { method: "GET" } }, rawPath: path });
  assert.match((await get("/api/wall")).headers["cache-control"], /s-maxage=30/);
  assert.match((await get("/api/scores")).headers["cache-control"], /s-maxage=30/);
  assert.equal((await get("/api/nope")).headers["cache-control"], "no-store");
});

test("a contact message is stored, the owner is told, and the list grows only when asked", async () => {
  const good = { name: "Grace", email: "Grace@Example.com", topic: "idea", message: "Could the log import my old notes?" };
  assert.equal((await call("POST", "/api/contact", { ...good, name: "" })).status, 400);
  assert.equal((await call("POST", "/api/contact", { ...good, email: "nope" })).status, 400);
  assert.equal((await call("POST", "/api/contact", { ...good, message: "hi" })).status, 400);
  assert.equal((await call("POST", "/api/contact", { ...good, website: "x" })).status, 200);
  assert.equal(messages.length, 0);

  const before = sent.length;
  assert.equal((await call("POST", "/api/contact", { ...good, topic: "made-up" })).status, 200);
  assert.equal(messages.length, 1);
  assert.deepEqual([messages[0].email, messages[0].topic, messages[0].newsletter, messages[0].status], ["grace@example.com", "other", false, "new"]);
  assert.equal(sent.length, before + 1);
  assert.deepEqual(sent.at(-1).Destination.ToAddresses, ["admin@flexmywork.com"]);
  assert.deepEqual(sent.at(-1).ReplyToAddresses, ["grace@example.com"]);
  assert.equal(rows.has("grace@example.com"), false);

  assert.equal((await call("POST", "/api/contact", { ...good, newsletter: true })).status, 200);
  assert.equal(rows.get("grace@example.com").status, "active");
  assert.equal(rows.get("grace@example.com").source, "contact");

  contactToday = 1e9;
  assert.equal((await call("POST", "/api/contact", good)).status, 429);
  assert.equal(messages.length, 2);
});

test("visits, sign-ups and people here now are counted, with nothing about the visitor kept", async () => {
  const before = JSON.parse((await handler({ requestContext: { http: { method: "GET" } }, rawPath: "/api/stats" })).body);
  const post = (path, body) => handler({ requestContext: { http: { method: "POST" } }, rawPath: path, body: JSON.stringify(body) });
  await post("/api/hit", { first: true });
  await post("/api/hit", { first: false });
  await post("/api/subscribe", { email: "counted@example.com" });
  const res = await handler({ requestContext: { http: { method: "GET" } }, rawPath: "/api/stats" });
  const after = JSON.parse(res.body);
  assert.equal(res.statusCode, 200);
  assert.equal(after.visits, before.visits + 1);
  assert.equal(after.signups, before.signups + 1);
  assert.ok(after.live >= 2);
  assert.deepEqual(Object.keys(rows.get("#stats")).sort(), ["signups", "visits"]);
});

test("a visitor has one vote, can move it, and cannot fake another address", async () => {
  const me = { "x-fmw-ip": "203.0.113.7" };
  const first = await call("POST", "/api/vote", { item: "resume-from-log" }, me);
  assert.deepEqual([first.status, first.mine, first.max], [200, ["resume-from-log"], 1]);
  const second = await call("POST", "/api/vote", { item: "work-log" }, me);
  assert.equal(second.status, 422, "one vote only");
  assert.deepEqual(second.mine, ["resume-from-log"]);
  // a made-up forwarded address changes nothing: only the header CloudFront writes is read
  assert.equal((await call("POST", "/api/vote", { item: "work-log" }, { ...me, "x-forwarded-for": "9.9.9.9" })).status, 422);
  assert.equal((await call("POST", "/api/vote", { item: "work-log" }, { "x-forwarded-for": "9.9.9.9" })).status, 422, "no address from CloudFront, no vote");
  assert.equal((await call("POST", "/api/vote", { item: "not-a-card" }, me)).status, 400);
  assert.equal((await call("GET", "/api/votes")).votes["resume-from-log"], 1);
  // take it back, then use it somewhere else
  assert.deepEqual((await call("POST", "/api/vote", { item: "resume-from-log", on: false }, me)).mine, []);
  assert.equal((await call("POST", "/api/vote", { item: "work-log" }, me)).status, 200);
  const counts = (await call("GET", "/api/votes")).votes;
  assert.deepEqual([counts["resume-from-log"], counts["work-log"]], [0, 1]);
  // someone else, on another network, has their own vote; one IPv6 home counts as one
  assert.equal((await call("POST", "/api/vote", { item: "work-log" }, { "x-fmw-ip": "2001:db8:1:2:aaaa::1" })).status, 200);
  assert.equal((await call("POST", "/api/vote", { item: "resume-from-log" }, { "x-fmw-ip": "2001:db8:1:2:bbbb::9" })).status, 422);
  assert.ok(![...rows.keys()].some((k) => k.includes("203.0.113.7")), "the address itself is never stored");
  assert.equal((await call("POST", "/api/vote", { item: "resume-from-log", token: "not.a.token" }, me)).status, 422, "a bad sign-in token gets no votes");
});

test("the admin switch stops the welcome email, not the signup", async () => {
  rows.set("#settings", { welcomeOff: true });
  const before = sent.length;
  assert.equal((await call("POST", "/api/subscribe", { email: "switch@example.com" })).status, 200);
  assert.equal(sent.length, before, "no welcome email while it is switched off");
  rows.set("#settings", { emailsOff: true });
  await call("POST", "/api/contact", { name: "Ada", email: "ada2@example.com", topic: "question", message: "A question about the product." });
  assert.equal(sent.length, before, "no notice either when all email is stopped");
  rows.delete("#settings");
});

test("a visit's source becomes one of a fixed set of names", async () => {
  const { sourceName } = await import("../src/handler.mjs");
  assert.deepEqual(["https://www.google.co.in/search?q=x", "instagram", "l.instagram.com", "t.co", "", "https://flexmywork.com/blog", "evil.example/<script>", "news.ycombinator.com"].map(sourceName),
    ["google", "instagram", "instagram", "x", "direct", "direct", "other", "hackernews"]);
  await call("POST", "/api/hit", { first: true, from: "https://www.google.com/" });
  assert.equal(rows.get(`#src#${new Date().toISOString().slice(0, 7)}`).google, 1);
});

test("an edited roadmap replaces the built-in cards for reading and voting", async () => {
  assert.equal((await call("GET", "/api/board")).board, null);
  rows.set("#content", { board: JSON.stringify({ roadmap: [{ id: "new-card", title: "New", note: "", state: "planned" }], changelog: [] }) });
  assert.equal((await call("GET", "/api/board")).board.roadmap[0].id, "new-card");
  assert.deepEqual(Object.keys((await call("GET", "/api/votes")).votes), ["new-card"]);
  assert.equal((await call("POST", "/api/vote", { item: "documents" }, { "x-fmw-ip": "198.51.100.9" })).status, 400);
  assert.equal((await call("POST", "/api/vote", { item: "new-card" }, { "x-fmw-ip": "198.51.100.9" })).status, 200);
  rows.delete("#content");
});

test("published posts are given with their words; drafts never are", async () => {
  const none = await call("GET", "/api/posts");
  assert.deepEqual([none.status, none.version, none.posts], [200, "0", []]);
  const post = (status) => ({ title: "A note", description: "About the note.", tag: "Notes", date: "2027-01-05", updatedAt: "2027-01-05T10:00:00.000Z", status, body: "## Hello" });
  rows.set("#post#out", { email: "#post#out", ...post("published"), cover: "https://flexmywork.com/media/2027/01/a.png", coverAlt: "A desk" });
  rows.set("#post#kept", { email: "#post#kept", ...post("draft") });
  rows.set("#posts", { version: "v2", slugs: ["out", "kept", "gone"] });
  const res = await handler({ requestContext: { http: { method: "GET" } }, rawPath: "/api/posts" });
  assert.equal(res.headers["cache-control"], "public, max-age=0, s-maxage=30");
  const out = JSON.parse(res.body);
  assert.deepEqual([out.version, out.posts.length, out.posts[0].slug, out.posts[0].body, out.posts[0].coverAlt, out.posts[0].status], ["v2", 1, "out", "## Hello", "A desk", undefined]);
  for (const k of ["#post#out", "#post#kept", "#posts"]) rows.delete(k);
});
