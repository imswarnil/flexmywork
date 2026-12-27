// The newer parts of the admin API, checked without AWS: one user's history, many users at once, the list
// as a file, saved segments, the audience of a newsletter, its report and archive, pictures (words, where
// used, delete), whether a post is live, the overview over a chosen number of days, health, last month's
// bill, when each email last went out, and the activity log.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { S3Client } from "@aws-sdk/client-s3";
import { CloudWatchClient } from "@aws-sdk/client-cloudwatch";
import { CostExplorerClient } from "@aws-sdk/client-cost-explorer";
import { BudgetsClient } from "@aws-sdk/client-budgets";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { ISSUER, ADMIN_CLIENT } from "../../api/src/token.mjs";

const today = new Date().toISOString(), ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const M = "https://flexmywork.com/media/2026/12/";
const person = (email, extra = {}) => ({ email, status: "active", token: "tok-" + email, topics: new Set(["product", "tips"]), segments: new Set(["waitlist"]), createdAt: ago(2), source: "landing", ...extra });
const CAMPAIGN = "2026-12-20T10:00:00.000Z#aaaaaaaa", DRAFT = "2026-12-25T10:00:00.000Z#bbbbbbbb";
const list = new Map([
  ["ada@example.com", person("ada@example.com", { wall: "1", message: "Hello wall", noteAt: today, score: 420, wpm: 61, scoreAt: ago(1), game: "1", welcomeSentAt: ago(2), sentCount: 2, lastEmail: "A first look", lastSentAt: ago(1), lastCampaign: CAMPAIGN, consentAt: ago(2) })],
  ["bob@example.com", person("bob@example.com", { topics: new Set(["tips"]), source: "blog", createdAt: ago(40) })],
  ["cy@example.com", person("cy@example.com", { status: "unsubscribed", unsubscribedAt: ago(3), lastCampaign: CAMPAIGN, createdAt: ago(35) })],
  ["dee@example.com", person("dee@example.com", { segments: new Set(["waitlist", "player"]), source: undefined })],
  ["=cmd@example.com", person("=cmd@example.com", { topics: new Set(["launch"]) })],
  ["#stats", { email: "#stats", visits: 40, signups: 2 }],
  [`#day#${today.slice(0, 10)}`, { email: `#day#${today.slice(0, 10)}`, visits: 9, signups: 2 }],
  [`#day#${ago(8).slice(0, 10)}`, { email: `#day#${ago(8).slice(0, 10)}`, visits: 5, signups: 1 }],
  [`#campaign#${CAMPAIGN}`, { email: `#campaign#${CAMPAIGN}`, subject: "A first look", state: "sent", topic: "product", sent: 3, failed: 1, sentAt: ago(4), body: `Look.\n\n![A screen](${M}screen.png)` }],
  [`#campaign#${DRAFT}`, { email: `#campaign#${DRAFT}`, subject: "Doors open", state: "draft", topic: "product", body: "Soon." }],
  ["#post#a-post", { email: "#post#a-post", title: "A post", status: "published", date: "2026-12-20", cover: `${M}cover.png`, body: "Words." }],
  ["#post#a-draft", { email: "#post#a-draft", title: "A draft", status: "draft", date: "2026-12-26", cover: "", body: "Not yet." }],
  ["#content", { email: "#content", board: JSON.stringify({ roadmap: [{ id: "work-log", title: "The work log" }], changelog: [{ id: "c1", date: "2026-12-10", title: "The guestbook", body: `Notes.\n\n![A note](${M}note.gif)` }] }), drafts: JSON.stringify([{ id: "c2", date: ago(2).slice(0, 10), title: "Not out yet", status: "draft" }, { id: "c3", date: "2099-01-01", title: "Far off", status: "draft" }]) }],
]);
const contact = new Map([
  ["m1", { id: "m1", createdAt: today, status: "new", name: "Dee", email: "dee@example.com", topic: "idea", message: "Please add dark mode." }],
  ["m2", { id: "m2", createdAt: ago(5), status: "answered", name: "Ravi", email: "ravi@example.com", topic: "other", message: "Thanks.", replies: [{ at: ago(4), text: "Thank you." }] }],
]);
const files = [{ Key: "media/2026/12/screen.png", Size: 1000, LastModified: new Date(ago(3)) }, { Key: "media/2026/12/cover.png", Size: 2000, LastModified: new Date(ago(2)) },
  { Key: "media/2026/12/note.gif", Size: 3000, LastModified: new Date(ago(1)) }, { Key: "media/2026/12/spare.png", Size: 4000, LastModified: new Date() }];
const sent = [], deleted = [], metricsAsked = [];
let failWrites = false;

// a small stand-in for the update language: SET a = :x, a = if_not_exists(a, :x); ADD and DELETE on numbers and sets; REMOVE
function apply(item, i) {
  const n = (k) => (i.ExpressionAttributeNames || {})[k] || k, v = i.ExpressionAttributeValues || {};
  const parts = i.UpdateExpression.split(/\s*\b(SET|ADD|DELETE|REMOVE)\b\s*/).filter(Boolean);
  for (let p = 0; p < parts.length; p += 2) for (const piece of parts[p + 1].split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean)) {
    if (parts[p] === "SET") { const [left, right] = piece.split(/\s*=\s*/), key = n(left); if (right.startsWith("if_not_exists")) { if (item[key] === undefined) item[key] = v[right.match(/(:\w+)\)/)[1]]; } else item[key] = v[right]; }
    else if (parts[p] === "REMOVE") delete item[n(piece)];
    else { const [k, val] = piece.split(/\s+/), key = n(k), x = v[val];
      if (x instanceof Set) { const have = new Set(item[key] || []); for (const one of x) parts[p] === "ADD" ? have.add(one) : have.delete(one); item[key] = have; } else item[key] = (item[key] || 0) + x; }
  }
}
const refuse = () => { throw Object.assign(new Error("no"), { name: "ConditionalCheckFailedException" }); };
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name, v = i.ExpressionAttributeValues || {}, f = i.FilterExpression || "";
  if (i.TableName === "flexmywork-support") return { Items: [{ pk: "USER#abcd1234-0001", status: "open", lastAt: today, lastFrom: "person", unreadForTeam: true, count: 1, createdAt: today }] };
  const table = i.TableName === "flexmywork-contact" ? contact : list, key = i.Key && (i.Key.email ?? i.Key.id);
  if (name === "ScanCommand") {
    if (table === contact) return { Items: [...contact.values()] };
    const all = [...list.values()];
    if (f.includes("email = :b")) return { Items: all.filter((r) => [v[":p"], v[":c"], v[":e"]].some((p) => r.email.startsWith(p)) || r.email === v[":b"]) };
    if (v[":p"]) return { Items: all.filter((r) => r.email.startsWith(v[":p"])) };
    if (f.startsWith("lastCampaign = :id")) return { Items: all.filter((r) => r.lastCampaign === v[":id"] && r.status === v[":u"]) };
    if (v[":tp"]) return { Items: all.filter((r) => r.status === "active" && r.topics?.has(v[":tp"]) && (!v[":sg"] || r.segments?.has(v[":sg"])) && (!v[":wo"] || !r.segments?.has(v[":wo"]))
      && (!v[":src"] || r.source === v[":src"] || (f.includes("attribute_not_exists(#src)") && r.source === undefined)) && (!v[":id"] || r.lastCampaign !== v[":id"])) };
    const isPerson = (r) => r.status && !(v[":h"] && r.email.startsWith(v[":h"]));
    if (v[":a"]) return { Items: all.filter((r) => isPerson(r) && r.status === v[":a"]) };
    return { Items: all.filter(isPerson) };
  }
  if (name === "QueryCommand") return { Items: [...list.values()].filter((r) => r.wall) };
  if (name === "GetCommand") return { Item: table.get(key) };
  if (name === "DeleteCommand") { if (i.ConditionExpression && !table.get(key)?.status) refuse(); table.delete(key); return {}; }
  if (name === "UpdateCommand") {
    if (failWrites && String(key).startsWith("#act#")) throw new Error("the table is away");
    const have = table.get(key), c = i.ConditionExpression || "";
    if ((c === "attribute_exists(email)" && !have) || (c === "attribute_exists(#s)" && !have?.status) || (c === "#s = :a" && have?.status !== v[":a"])) refuse();
    const item = have || (table === list ? { email: key } : { id: key });
    apply(item, i); table.set(key, item);
    return { Attributes: item };
  }
  throw new Error("unexpected " + name);
});
mock.method(DynamoDBClient.prototype, "send", async () => ({ Table: { ItemCount: 4, TableSizeBytes: 900 } }));
mock.method(SESv2Client.prototype, "send", async (cmd) => { if (cmd.constructor.name === "GetAccountCommand") return { SendQuota: { Max24HourSend: 100, SentLast24Hours: 0 } }; sent.push(cmd.input); return {}; });
mock.method(S3Client.prototype, "send", async (cmd) => { if (cmd.constructor.name === "DeleteObjectCommand") { deleted.push(cmd.input.Key); return {}; } return { Contents: files.filter((x) => !deleted.includes(x.Key)) }; });
// every number is the same two days: 10, then 5. A share of failed requests is 2 on both days.
mock.method(CloudWatchClient.prototype, "send", async (cmd) => { metricsAsked.push(cmd.input); return { MetricDataResults: cmd.input.MetricDataQueries.map((q) => ({ Id: q.Id, Timestamps: [new Date(ago(2)), new Date(ago(1))],
  Values: ["send", "delivery", "bounce", "complaint", "reject"].includes(q.Id) ? [10, 5] : q.Id.startsWith("e") ? [1, 0] : q.Id.startsWith("t") ? [0, 0] : q.Id.startsWith("s") && q.Id !== "send" ? [2, 2] : q.Id.startsWith("d") ? [100, 400] : q.Id.startsWith("p") ? [300, 900] : [10, 5] })) }; });
let billAsked = [];
mock.method(CostExplorerClient.prototype, "send", async (cmd) => {
  billAsked.push(cmd.input);
  if (cmd.constructor.name === "GetCostForecastCommand") return { Total: { Amount: "0.5" } };
  const byService = cmd.input.GroupBy[0].Key === "SERVICE", lastMonth = cmd.input.TimePeriod.End.endsWith("-01");
  return { ResultsByTime: [{ Groups: (byService ? (lastMonth ? [["AWS Lambda", "2.00"], ["Amazon Route 53", "0.50"]] : [["Amazon CloudFront", "0.20"], ["AWS Lambda", "1.10"]]) : [["Usage", "1.30"], ["Credit", "-1.00"]]).map(([k, a]) => ({ Keys: [k], Metrics: { UnblendedCost: { Amount: a } } })) }] };
});
mock.method(BudgetsClient.prototype, "send", async () => ({ Budget: { BudgetLimit: { Amount: "40.0", Unit: "USD" } } }));
mock.method(CognitoIdentityProviderClient.prototype, "send", async () => ({ UserPool: { EstimatedNumberOfUsers: 1 }, Users: [], Groups: [] }));
// the live site's own list of posts: one is a file in the repository, and one of ours is live
const realFetch = globalThis.fetch;
let siteUp = true;
globalThis.fetch = async (url, opt) => {
  if (String(url) !== "https://flexmywork.com/blog/posts.json") return realFetch(url, opt);
  if (!siteUp) throw new Error("away");
  return { ok: true, json: async () => ({ ok: true, posts: [{ slug: "a-post", title: "A post", description: "x", tag: "Notes", date: "2026-12-20", from: "file", body: "" }, { slug: "live-one", title: "Live", description: "x", tag: "Notes", date: "2026-12-21", from: "console" }] }) };
};

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwks = [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (claims = {}) => {
  const body = `${b64({ alg: "RS256", kid: "k1" })}.${b64({ iss: ISSUER, token_use: "id", aud: ADMIN_CLIENT, sub: "owner-1", email: "owner@example.com", "cognito:groups": ["owner"], exp: Math.floor(Date.now() / 1000) + 600, ...claims })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
};
const { makeHandler } = await import("../src/handler.mjs");
const m = await import("../src/manage.mjs");
const blog = await import("../src/blog.mjs");
const activity = await import("../src/activity.mjs");
const handler = makeHandler({ jwks });
const call = async (method, path, body, t = token(), query) => {
  const res = await handler({ requestContext: { http: { method } }, headers: t ? { "x-fmw-token": t } : {}, rawPath: path, queryStringParameters: query, body: body ? JSON.stringify(body) : undefined });
  return { status: res.statusCode, text: res.body, ...JSON.parse(res.body) };
};
const out = async (p) => { const r = await p; return { status: r.statusCode, ...JSON.parse(r.body) }; };
const lines = () => [...list.keys()].filter((k) => k.startsWith("#act#")).map((k) => list.get(k));

test("every new route is closed without an owner or admin token", async () => {
  for (const [method, path] of [["GET", "/api/health"], ["GET", "/api/activity"], ["POST", "/api/person-read"], ["POST", "/api/people-bulk"], ["POST", "/api/people-export"], ["POST", "/api/people-saved"],
    ["POST", "/api/campaign-audience"], ["POST", "/api/campaign-report"], ["POST", "/api/campaign-archive"], ["POST", "/api/post-live"], ["POST", "/api/media-alt"], ["POST", "/api/media-remove"]]) {
    assert.equal((await call(method, path, { id: "x" }, null)).status, 401, path);
    assert.equal((await call(method, path, { id: "x" }, token({ "cognito:groups": ["user"] }))).status, 401, path + ", wrong group");
  }
});

test("one user's history: what the list knows, and never the secret in their links", async () => {
  const r = await call("POST", "/api/person-read", { email: "ADA@example.com" });
  assert.equal(r.status, 200);
  assert.deepEqual([r.person.sent, r.person.lastEmail, r.person.note.message, r.person.note.gif, r.person.score.score, r.person.score.onBoard, r.person.source], [2, "A first look", "Hello wall", false, 420, true, "landing"]);
  assert.ok(r.person.welcomeAt && r.person.joined && !r.text.includes("tok-"), "the token stays in the table");
  assert.equal((await call("POST", "/api/person-read", { email: "#stats" })).status, 400, "a counter is not a person");
  assert.equal((await call("POST", "/api/person-read", { email: "nobody@example.com" })).status, 400);
  assert.equal((await out(m.personRead({ email: "bob@example.com" }))).person.note, null);
  assert.equal(lines().length, 0, "a look is not written to the activity log");
});

test("many users at once: labels, unsubscribe, and delete only with the words typed", async () => {
  const two = ["bob@example.com", "dee@example.com"];
  assert.equal((await out(m.peopleBulk({ action: "nope", emails: two }))).status, 400);
  assert.equal((await out(m.peopleBulk({ action: "add-segment", segment: "made-up", emails: two }))).status, 400);
  assert.equal((await out(m.peopleBulk({ action: "add-segment", segment: "user", emails: [] }))).status, 400);
  assert.equal((await out(m.peopleBulk({ action: "add-segment", segment: "user", emails: ["#stats"] }))).status, 400, "a counter cannot be chosen");
  assert.deepEqual(await out(m.peopleBulk({ action: "add-segment", segment: "user", emails: [...two, "gone@example.com"] })), { status: 200, ok: true, done: 2, skipped: 1 });
  assert.ok(list.get("bob@example.com").segments.has("user") && list.get("dee@example.com").segments.has("user") && !list.has("gone@example.com"), "nobody is made by a label");
  await out(m.peopleBulk({ action: "remove-segment", segment: "user", emails: two }));
  assert.ok(!list.get("bob@example.com").segments.has("user") && list.get("bob@example.com").segments.has("waitlist"));
  const un = await out(m.peopleBulk({ action: "unsubscribe", emails: ["ada@example.com", "cy@example.com"] }));
  assert.deepEqual([un.done, un.skipped], [1, 1], "Cy had left already");
  assert.ok(list.get("ada@example.com").status === "unsubscribed" && !list.get("ada@example.com").wall && !list.get("ada@example.com").game, "the note and the score leave with them");
  list.set("ada@example.com", person("ada@example.com", { wall: "1", message: "Hello wall", noteAt: today, lastCampaign: CAMPAIGN, welcomeSentAt: ago(2) }));
  assert.equal((await out(m.peopleBulk({ action: "delete", emails: ["cy@example.com"] }))).status, 400, "nothing typed");
  assert.equal((await out(m.peopleBulk({ action: "delete", emails: ["cy@example.com"], confirm: "delete 2" }))).status, 400, "the wrong number");
  assert.ok(list.has("cy@example.com"));
  assert.equal((await out(m.peopleBulk({ action: "delete", emails: ["cy@example.com"], confirm: "Delete 1" }))).done, 1);
  assert.ok(!list.has("cy@example.com") && list.has("#stats"));
  list.set("cy@example.com", person("cy@example.com", { status: "unsubscribed", unsubscribedAt: ago(3), lastCampaign: CAMPAIGN, createdAt: ago(35) }));
});

test("the list as a file: the owner alone, and no cell a spreadsheet would run", async () => {
  assert.equal((await call("POST", "/api/people-export", {}, token({ "cognito:groups": ["admin"] }))).status, 400, "an admin may not take the list away");
  const all = await call("POST", "/api/people-export", {});
  assert.equal(all.rows, 5);
  assert.ok(all.csv.startsWith("email,status,gets,labels,joined,source,emails_sent,last_email,left\n"));
  assert.ok(all.csv.includes("\n'=cmd@example.com,"), "a formula is made plain text");
  assert.ok(!all.csv.includes("tok-") && !all.csv.includes("#stats"));
  const some = await call("POST", "/api/people-export", { emails: ["bob@example.com"] });
  assert.deepEqual([some.rows, some.csv.trim().split("\n").length], [1, 2]);
  const kept = lines().filter((l) => l.action === "Exported the list as a file");
  assert.deepEqual([kept.map((l) => l.n).sort(), kept[0].kind], [[1, 5], "user"], "each export is in the activity log, as a count");
});

test("saved segments keep choices from fixed lists, and nothing typed in the search box", async () => {
  assert.equal((await out(m.peopleSaved({ saved: "x" }))).status, 400);
  assert.equal((await out(m.peopleSaved({ saved: [{ name: "" }] }))).status, 400);
  assert.equal((await out(m.peopleSaved({ saved: Array.from({ length: 13 }, (_, i) => ({ name: "Segment " + i })) }))).status, 400);
  const r = await out(m.peopleSaved({ saved: [{ name: "Blog readers <b>", status: "active", topic: "tips", segment: "nope", source: "blog", note: "yes", q: "ada@example.com" }] }));
  assert.deepEqual([r.saved[0].status, r.saved[0].topic, r.saved[0].segment, r.saved[0].source, r.saved[0].note, r.saved[0].q], ["active", "tips", "", "blog", "yes", undefined]);
  const read = await out(m.peopleList());
  assert.equal(read.saved[0].name, "Blog readers <b>");
  assert.ok(!list.get("#admin#saved").people.includes("@"), "no address is kept");
  assert.ok(!read.people.some((p) => p.email.startsWith("#")), "the saved row is not a person");
});

test("the audience of a newsletter: a label, without a label, and where they joined", async () => {
  const n = async (c) => (await out(m.campaignAudience(c))).audience;
  assert.deepEqual(await out(m.campaignAudience({ topic: "product" })), { status: 200, ok: true, audience: 2, active: 4 });
  assert.equal(await n({ topic: "tips" }), 3);
  assert.equal(await n({ topic: "tips", segment: "player" }), 1);
  assert.equal(await n({ topic: "tips", without: "player" }), 2);
  assert.equal(await n({ topic: "tips", source: "blog" }), 1);
  assert.equal(await n({ topic: "tips", source: "landing" }), 2, "a person with no source kept counts as landing");
  assert.equal(await n({ topic: "tips", segment: "player", without: "player" }), 1, "the same label cannot be both asked for and left out");
  assert.equal(await n({ topic: "tips", source: "Not A Source" }), 3, "a source that is not a plain word is ignored");
  const made = await out(m.campaignWrite({ subject: "For the blog", body: "Hello.", topic: "tips", without: "player", source: "blog" }));
  const row = list.get(`#campaign#${made.id}`);
  assert.deepEqual([made.audience, row.without, row.source], [1, "player", "blog"]);
  list.delete(`#campaign#${made.id}`);
});

test("a test first, then a send that stops when the audience moved", async () => {
  const made = await out(m.campaignWrite({ subject: "We are open", body: "Hello.", topic: "tips" }));
  const tested = await out(m.campaignTest({ id: made.id }, { email: "owner@example.com" }));
  assert.ok(tested.testedAt && list.get(`#campaign#${made.id}`).testedAt === tested.testedAt);
  assert.deepEqual(sent.at(-1).Destination.ToAddresses, ["owner@example.com"]);
  const before = sent.length;
  const moved = await out(m.campaignSend({ id: made.id, expect: 7 }));
  assert.equal(moved.status, 422);
  assert.ok(moved.error.includes("3 people, not 7") && sent.length === before, "nobody got it");
  const done = await out(m.campaignSend({ id: made.id, expect: 3 }));
  assert.deepEqual([done.done, done.sent, done.failed], [true, 3, 0]);
  const row = list.get(`#campaign#${made.id}`);
  assert.deepEqual([row.state, row.audience, !!row.startedAt], ["sent", 3, true]);
  assert.equal((await out(m.campaignSend({ id: made.id, expect: 99 }))).done, true, "one that went out is not sent again");
  list.delete(`#campaign#${made.id}`);
  for (const p of list.values()) if (p.lastCampaign === made.id) p.lastCampaign = undefined;
});

test("the report of a newsletter says what we counted, and no more", async () => {
  assert.equal((await call("POST", "/api/campaign-report", { id: "nope" })).status, 400);
  assert.equal((await call("POST", "/api/campaign-report", { id: DRAFT })).status, 400, "a draft has no report");
  const r = (await call("POST", "/api/campaign-report", { id: CAMPAIGN })).report;
  assert.deepEqual([r.sent, r.failed, r.audience, r.left], [3, 1, null, 1], "an older one kept no audience; Cy left after it");
  assert.deepEqual(r.day, { send: 15, delivery: 15, bounce: 15, complaint: 15 }, "the email service's numbers for that whole day");
  assert.ok(!("opened" in r) && !("delivered" in r), "nothing we cannot know");
  list.get("cy@example.com").unsubscribedAt = ago(30);
  assert.equal((await out(m.campaignReport({ id: CAMPAIGN }))).report.left, 0, "someone who left before it does not count");
  assert.equal((await out(m.campaignReport({ id: CAMPAIGN }))).report.day, null, "without the metrics the rest still reads");
  list.get("cy@example.com").unsubscribedAt = ago(3);
});

test("the archive keeps a newsletter and takes it off the list", async () => {
  assert.equal((await call("POST", "/api/campaign-archive", { id: "nope" })).status, 400);
  assert.equal((await call("POST", "/api/campaign-archive", { id: "2026-12-01T10:00:00.000Z#cccccccc" })).status, 400, "one that does not exist is not made");
  assert.equal((await call("POST", "/api/campaign-archive", { id: CAMPAIGN })).archived, true);
  assert.equal(list.get(`#campaign#${CAMPAIGN}`).archived, true);
  assert.equal((await call("POST", "/api/campaign-archive", { id: CAMPAIGN, on: false })).archived, false);
  assert.ok(list.get(`#campaign#${CAMPAIGN}`).state === "sent" && list.get(`#campaign#${CAMPAIGN}`).sent === 3, "what went out is untouched");
});

test("pictures: where each is used, its words, and deleting", async () => {
  const d = await out(m.mediaList());
  const by = Object.fromEntries(d.files.map((x) => [x.name, x]));
  assert.deepEqual(by["screen.png"].usedIn.map((u) => [u.kind, u.sent]), [["newsletter", true]], "a sent newsletter still shows it in inboxes");
  assert.deepEqual(by["cover.png"].usedIn.map((u) => [u.kind, u.id]), [["post", "a-post"]]);
  assert.deepEqual(by["note.gif"].usedIn.map((u) => u.kind), ["changelog"]);
  assert.deepEqual(by["spare.png"].usedIn, []);
  assert.equal((await out(m.mediaAlt({ url: "https://example.com/media/x.png", alt: "x" }))).status, 400, "only our own pictures");
  assert.equal((await out(m.mediaAlt({ url: M + "../secret.png", alt: "x" }))).status, 400);
  assert.equal((await out(m.mediaAlt({ url: M + "spare.png", alt: "  A spare\npicture  " }))).alt, "A spare picture");
  assert.equal((await out(m.mediaList())).files.find((x) => x.name === "spare.png").alt, "A spare picture");
  const used = await out(m.mediaRemove({ url: M + "cover.png" }));
  assert.deepEqual([used.status, used.usedIn.length, deleted.length], [422, 1, 0], "a picture in use is not deleted by one press");
  assert.equal((await out(m.mediaRemove({ url: "https://flexmywork.com/index.html" }))).status, 400, "nothing outside the pictures folder");
  assert.equal((await out(m.mediaRemove({ url: M + "spare.png" }))).status, 200);
  assert.deepEqual(deleted, ["media/2026/12/spare.png"]);
  assert.equal(JSON.parse(list.get("#admin#media").alts)["media/2026/12/spare.png"], undefined, "its words go with it");
  assert.equal((await out(m.mediaRemove({ url: M + "cover.png", force: true }))).wasUsedIn, 1);
  assert.ok(!(await out(m.mediaList())).files.some((x) => x.name === "cover.png"));
});

test("whether the live site shows a post yet", async () => {
  blog.forgetSite();
  assert.equal((await call("POST", "/api/post-live", { slug: "Not A Slug" })).status, 400);
  assert.deepEqual(await out(blog.postLive({ slug: "live-one" })), { status: 200, ok: true, known: true, live: true, from: "console", title: "Live", url: "https://flexmywork.com/blog/live-one" });
  assert.equal((await out(blog.postLive({ slug: "a-draft" }))).live, false);
  siteUp = false;
  assert.equal((await out(blog.postLive({ slug: "live-one" }))).live, true, "what was read is kept for a while");
  const fresh = await out(blog.postLive({ slug: "live-one", fresh: true }));
  assert.deepEqual([fresh.known, fresh.live], [false, false], "the site did not answer, and we say so");
  siteUp = true; blog.forgetSite();
});

test("the overview over a chosen number of days, beside the days before", async () => {
  const d = await call("GET", "/api/overview", null, token(), { days: "7" });
  assert.deepEqual([d.range, d.trend.length, d.list.days.length], [7, 7, 7]);
  assert.deepEqual([d.trend.at(-1).visits, d.today.signups, d.before.visits, d.before.signups], [9, 2, 5, 1]);
  assert.deepEqual([d.before.joined, d.before.left], [0, 0]);
  assert.deepEqual(d.needs, { messages: 1, support: 1, projects: 0, newsletterDrafts: 1, stoppedSends: 0, failedSends: 1, postDrafts: 1, fileWins: 1, changelogDrafts: 1 });
  assert.deepEqual(d.feed.map((x) => x.kind).filter((k, i, a) => a.indexOf(k) === i).sort(), ["guestbook", "message", "newsletter", "support", "user"]);
  assert.ok(d.feed.every((x) => !/@|Dee|dark mode|Hello wall/.test(JSON.stringify(x))), "a line says what kind of thing happened, never who or what");
  assert.equal((await call("GET", "/api/overview", null, token(), { days: "5000" })).range, 30, "an unknown range is the usual one");
  assert.equal((await call("GET", "/api/overview")).trend.length, 30, "the page as it was still gets thirty days");
  assert.equal((await call("GET", "/api/overview")).before.joined, 2, "Bob and Cy joined in the thirty days before these thirty");
  const far = await call("GET", "/api/overview", null, token(), { days: "90" });
  assert.deepEqual([far.before.joined, far.list.days.reduce((n, x) => n + x.joined, 0)], [0, 5], "over ninety days they are inside the range");
});

test("health: each function's calls, errors and speed, and the site's failed requests", async () => {
  const d = await call("GET", "/api/health", null, token(), { days: "14" });
  assert.deepEqual([d.days, d.functions.length], [14, 5]); assert.deepEqual([typeof d.room.peak, typeof d.room.away, typeof d.mail.sent], ["number", "number", "number"]);
  const f = d.functions[0];
  assert.deepEqual([f.name, f.calls, f.errors, f.throttles, f.ms, f.slowMs, f.state], ["flexmywork-subscribe", 15, 1, 0, 200, 900, "bad"], "the average weighs each day by its calls");
  assert.deepEqual([d.site.requests, d.site.failed5], [15, 2]);
  assert.ok(!d.text.includes("LastModified") && !("deployedAt" in f), "when it was published is not read");
  const asked = metricsAsked.at(-1) && metricsAsked.find((q) => q.MetricDataQueries.some((x) => x.Id === "p0"));
  assert.equal(Math.round((asked.EndTime - asked.StartTime) / 86400000), 14);
});

test("usage and email follow the chosen days too", async () => {
  assert.equal((await call("GET", "/api/usage", null, token(), { days: "7" })).days, 7);
  assert.equal((await call("GET", "/api/usage")).days, 30);
  const e = await call("GET", "/api/email", null, token(), { days: "90" });
  assert.equal(e.days, 90);
  const by = Object.fromEntries(e.journeys.map((j) => [j.key, j]));
  assert.ok(by.welcome.last && by.welcome.stops && by.welcome.template === "welcome");
  assert.ok(by.newsletter.last && by.reply.last && by.contactNotice.last, "what the tables record");
  assert.deepEqual([by.signinCode.last, by.update.last], [null, null], "what nothing records is not made up");
  assert.ok(by.signinCode.lastIs.startsWith("Not recorded"));
});

test("the bill: last month beside this one", async () => {
  billAsked = [];
  const c = await call("GET", "/api/costs");
  assert.deepEqual(c.last.byService.map((s) => s.service), ["AWS Lambda", "Amazon Route 53"]);
  assert.deepEqual([c.last.used, c.last.month.length], [2.5, 7]);
  assert.ok(c.dayOfMonth >= 1 && c.daysInMonth >= 28);
  const asked = billAsked.length;
  assert.equal((await call("GET", "/api/costs")).last.used, 2.5);
  assert.equal(billAsked.length, asked, "kept, so the bill is not read again");
});

test("a test of an email as it goes out today, from the saved words", async () => {
  list.set("#email#reply", { email: "#email#reply", subject: "About your note", body: "Hello {name},\n\n{answer}", updatedAt: today });
  assert.equal((await out(m.templateTest({ id: "reply", saved: true }, { email: "owner@example.com" }))).status, 200);
  assert.deepEqual([sent.at(-1).Content.Simple.Subject.Data, sent.at(-1).Destination.ToAddresses[0]], ["[Test] About your note", "owner@example.com"]);
  assert.equal((await out(m.templateTest({ id: "reply", saved: true }, {}))).status, 400, "only to the signed-in owner");
  list.delete("#email#reply");
});

test("the activity log: what was done and when, never who or what it said", async () => {
  for (const k of [...list.keys()]) if (k.startsWith("#act#")) list.delete(k);
  activity.forget();
  await call("POST", "/api/email", { key: "welcome", on: false });
  await call("POST", "/api/email", { key: "welcome", on: true });
  await call("POST", "/api/people-bulk", { action: "add-segment", segment: "github", emails: ["bob@example.com", "dee@example.com"] });
  await call("POST", "/api/campaign", { subject: "A secret subject", body: "Secret words.", topic: "tips" });
  await call("POST", "/api/campaign", { subject: "A secret subject, again", body: "Secret words.", topic: "tips" });
  await call("POST", "/api/person", { email: "nobody@example.com", status: "active" });   // fails: no line
  await call("POST", "/api/campaign-audience", { topic: "tips" });                          // a look: no line
  await call("POST", "/api/search", { q: "bob" });
  const d = await call("GET", "/api/activity");
  assert.deepEqual(d.items.map((x) => x.action).sort(), ["Added a label to users", "Saved a newsletter draft", "Started the welcome email", "Stopped the welcome email"], "a draft that saves itself is one line; a change that failed is none");
  assert.deepEqual(d.items.find((x) => x.kind === "user").n, 2);
  assert.ok(d.items.every((x) => Object.keys(x).every((k) => ["at", "action", "kind", "n"].includes(k))));
  assert.ok(!/@|secret|bob|owner/i.test(JSON.stringify(lines())), "no address, subject or name is in a row");
  assert.ok(lines().every((l) => !("status" in l)), "a line is never counted as a person");
  assert.equal((await out(m.peopleList())).people.length, 5);
  // a line older than half a year is deleted when the log is read
  list.set("#act#2025-01-01T00:00:00.000Z#abc123", { email: "#act#2025-01-01T00:00:00.000Z#abc123", action: "Uploaded a picture", kind: "picture", at: "2025-01-01T00:00:00.000Z" });
  assert.equal((await call("GET", "/api/activity")).items.length, 4);
  assert.ok(!list.has("#act#2025-01-01T00:00:00.000Z#abc123"));
  // a line that cannot be written never undoes the change
  failWrites = true;
  assert.equal((await call("POST", "/api/email", { key: "contactNotice", on: false })).status, 200);
  assert.equal(list.get("#settings").contactNoticeOff, true);
  failWrites = false;
  assert.equal(await activity.record("not-a-route", {}, {}), false);
  assert.equal(await activity.record("campaign-send", { id: "x" }, { done: false, left: 40 }), false, "a send is one line, when it is done");
  assert.equal(await activity.record("campaign-send", { id: "x" }, { done: true, sent: 40 }), true);
});
