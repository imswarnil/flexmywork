// Counts, journeys, linking, cases and the `none` status (services/DATA.md), checked without AWS.
import { test, mock, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { makeDb } from "./fake.mjs";

const db = makeDb(), sent = [];
const people = db.table("flexmywork-newsletter"), cases = db.table("flexmywork-contact"), signals = db.table("flexmywork-signals");
let refuse = null;   // a table that is not there
mock.method(SESv2Client.prototype, "send", async (cmd) => { sent.push(cmd.input); return {}; });
mock.method(DynamoDBDocumentClient.prototype, "send", (cmd) => {
  if (cmd.input.TableName === refuse) throw Object.assign(new Error("no table for ada@example.com"), { name: "ResourceNotFoundException" });
  return db.send(cmd);
});
process.env.SETTINGS_TTL_MS = "0";
const { handler } = await import("../src/handler.mjs");
const { LIMITS, OPEN_VALUES, ACTIONS, pageOf, whereOf, isBot } = await import("../src/signals.mjs");

const PHONE = { "user-agent": "Mozilla/5.0 (iPhone)", "cloudfront-viewer-country": "IN", "cloudfront-viewer-country-region-name": "Maharashtra", "cloudfront-is-mobile-viewer": "true", "cloudfront-is-tablet-viewer": "false" };
const VID = "abcdefghijklmnopqrstu_", OTHER = "ABCDEFGHIJKLMNOPQRSTU-";
const post = async (route, body, headers) => {
  const res = await handler({ requestContext: { http: { method: "POST" } }, headers, rawPath: `/api/${route}`, body: JSON.stringify(body) });
  return { status: res.statusCode, ...JSON.parse(res.body) };
};
const get = async (route) => JSON.parse((await handler({ requestContext: { http: { method: "GET" } }, rawPath: `/api/${route}` })).body);
const day = () => new Date().toISOString().slice(0, 10);
const counts = () => Object.fromEntries([...signals.values()].filter((r) => r.pk === `DAY#${day()}`).map((r) => [r.sk, r.n]));
const journey = (vid) => [...signals.values()].filter((r) => r.pk === `V#${vid}` && r.sk !== "ABOUT");
const about = (vid) => signals.get(`V#${vid}|ABOUT`);
const quiet = async (fn) => { const lines = [], real = console.error; console.error = (...a) => lines.push(a.join(" ")); try { await fn(); } finally { console.error = real; } return lines; };
beforeEach(() => { people.clear(); cases.clear(); signals.clear(); sent.length = 0; refuse = null; });

test("a visit is counted by place, device, source, hour and first page, and nothing about the visitor is kept", async () => {
  await post("hit", { first: true, from: "https://www.google.com/search?q=secret", page: "/blog" }, { ...PHONE, "x-fmw-ip": "203.0.113.9", referer: "https://flexmywork.com/x?email=a" });
  await post("hit", { first: false }, PHONE);
  assert.deepEqual(counts(), { "visit#all": 1, "from#google": 1, "country#IN": 1, "region#IN/Maharashtra": 1, "device#phone": 1, [`hour#${new Date().toISOString().slice(11, 13)}`]: 1, "enter#/blog": 1 });
  const kept = JSON.stringify([...signals.values(), ...people.values()]);
  for (const no of ["203.0.113", "iPhone", "secret", "google.com", "email=a"]) assert.ok(!kept.includes(no), no);
  const life = signals.get(`DAY#${day()}|visit#all`).expiresAt - Date.now() / 1000;
  assert.ok(life > 399 * 86400 && life <= 400 * 86400);
});

test("an old page's hit still works, with an unknown place", async () => {
  assert.equal((await post("hit", { first: true, from: "" })).status, 200);
  assert.deepEqual([counts()["visit#all"], counts()["country#ZZ"], counts()["from#direct"], people.get("#stats").visits], [1, 1, 1, 1]);
  assert.ok(!Object.keys(counts()).some((k) => /^(region|device|enter)#/.test(k)));
});

test("before the table exists a hit still answers and still counts the old way", async () => {
  refuse = "flexmywork-signals";
  const lines = await quiet(async () => {
    assert.equal((await post("hit", { first: true })).status, 200);
    assert.equal((await post("signal", { events: [{ type: "view", page: "/" }] })).status, 500);
    assert.deepEqual([(await post("subscribe", { email: "ada@example.com", vid: VID })).status, people.get("ada@example.com").status], [200, "active"], "joining never waits for it");
  });
  assert.equal(people.get("#stats").visits, 1);
  assert.ok(lines.length >= 3 && lines.every((l) => !l.includes("ada@")), "error names only, never the message");
});

test("robots are not counted", async () => {
  for (const ua of ["Googlebot/2.1", "Mozilla/5.0 HeadlessChrome/140", "curl/8.4", "facebookexternalhit/1.1", "Mozilla/5.0 (compatible; bingbot/2.0)"]) {
    await post("hit", { first: true }, { "user-agent": ua });
    assert.equal((await post("signal", { events: [{ type: "view", page: "/" }] }, { "user-agent": ua })).status, 200);
  }
  assert.equal(signals.size, 0);
  assert.equal(people.size, 0);
  assert.ok(!isBot({ headers: { "user-agent": "Mozilla/5.0 (Linux; Android 13; CUBOT X70)" } }), "a phone brand is not a robot");
});

test("where a visitor is comes from CloudFront's headers and is checked", () => {
  assert.deepEqual(whereOf({ headers: PHONE }), { country: "IN", region: "Maharashtra", device: "phone" });
  assert.deepEqual(whereOf({ headers: { ...PHONE, "cloudfront-viewer-country-region-name": "%C3%8Ele-de-France", "cloudfront-is-tablet-viewer": "true" } }), { country: "IN", region: "Île-de-France", device: "tablet" });
  assert.deepEqual(whereOf({ headers: { "cloudfront-viewer-country": "<b>", "cloudfront-viewer-country-region-name": "x", "user-agent": "Mozilla/5.0 (Windows NT 10.0)" } }), { country: "", region: "", device: "computer" });
  assert.deepEqual(whereOf({ headers: { ...PHONE, "cloudfront-viewer-country-region-name": "<script>#" } }).region, "");
  assert.deepEqual(whereOf({}), { country: "", region: "", device: "" });
});

test("a batch counts views, steps, exits and named actions; anything else in it is dropped", async () => {
  const out = await post("signal", { events: [
    { type: "view", page: "/" }, { type: "view", page: "/blog/", before: "/" }, { type: "view", page: "/blog", before: "/blog" }, { type: "exit", page: "/blog" },
    { type: "action", name: "join", page: "/" }, { type: "action", name: "join", page: "/?q=1" }, { type: "action", name: "made_up", page: "/" }, { type: "action", name: "constructor" },
    { type: "view", page: "/blog?email=ada@example.com" }, { type: "view", page: "https://evil.example/" }, { type: "view", page: "/" + "a".repeat(80) }, { type: "view", page: "/../x" }, null, 7, [],
  ] });
  assert.equal(out.status, 200);
  assert.deepEqual(counts(), { "view#/": 1, "view#/blog": 2, "step#/>/blog": 1, "exit#/blog": 1, "action#join": 2 });
  assert.deepEqual(out.keys, Array(15).fill(null), "no journey without a yes");
  assert.equal([...signals.values()].filter((r) => r.pk.startsWith("V#")).length, 0);
  assert.deepEqual([pageOf("/"), pageOf("/blog/"), pageOf("//x"), pageOf("blog"), pageOf("/a b"), pageOf("/a%40b"), pageOf(3)], ["/", "/blog", "", "", "", "", ""]);
});

test("a batch that is too long, empty or not a batch is refused", async () => {
  const view = { type: "view", page: "/" };
  for (const body of [{}, { events: [] }, { events: "x" }, { events: Array(21).fill(view) }]) assert.equal((await post("signal", body)).status, 400);
  assert.equal((await post("signal", { events: [view], pad: "x".repeat(9000) })).status, 400);
  assert.equal(signals.size, 0);
  assert.equal((await post("signal", { events: Array(20).fill(view) })).status, 200);
  assert.equal(counts()["view#/"], 20);
});

test("a day holds at most 400 different values; past that they are counted as other", async () => {
  for (let i = 0; i < 24; i += 1) await post("signal", { events: Array.from({ length: 20 }, (_, k) => ({ type: "view", page: `/p-${i}-${k}` })) });
  const c = counts();
  assert.equal(Object.keys(c).length, OPEN_VALUES + 1);
  assert.equal(c["view#other"], 480 - OPEN_VALUES);
  assert.ok(Object.keys(c).length <= LIMITS.values);
  await post("signal", { events: [{ type: "view", page: "/p-0-0" }, { type: "action", name: "join" }] });
  assert.equal(counts()["view#/p-0-0"], 2, "a value that has a row goes on counting");
  assert.equal(counts()["action#join"], 1, "the fixed lists always have room");
});

test("one network address is held back after its daily limit, from memory only", async () => {
  const from = { "x-fmw-ip": "198.51.100.77", "user-agent": "Mozilla/5.0" }, twenty = { events: Array(20).fill({ type: "action", name: "vote" }) };
  for (let i = 0; i < 105; i += 1) assert.equal((await post("signal", twenty, from)).status, 200);
  assert.equal(counts()["action#vote"], LIMITS.perAddress);
  await post("signal", twenty, { ...from, "x-fmw-ip": "198.51.100.78" });
  assert.equal(counts()["action#vote"], LIMITS.perAddress + 20);
  assert.ok(!JSON.stringify([...signals.values()]).includes("198.51"));
});

test("a journey is kept only with a yes and a good id", async () => {
  const events = [{ type: "view", page: "/", ago: 5 }, { type: "action", name: "film_play", page: "/" }, { type: "exit", page: "/" }];
  for (const more of [{ vid: VID }, { consent: true }, { consent: "yes", vid: VID }, { consent: true, vid: "short" }, { consent: true, vid: VID + "x" }, { consent: true, vid: "abcdefghijklmnopqrst#!" }]) await post("signal", { events, ...more }, PHONE);
  assert.equal([...signals.values()].filter((r) => r.pk.startsWith("V#")).length, 0);

  const out = await post("signal", { events, consent: true, vid: VID, visit: "visit-0001", first: true, from: "instagram.com" }, PHONE);
  const rows = journey(VID);
  assert.equal(rows.length, 2, "an exit is only counted");
  assert.deepEqual([out.keys.length, out.keys[0], out.keys[1], out.keys[2]], [3, rows.find((r) => r.type === "view").sk, null, null]);
  const { sk, expiresAt, ...view } = rows.find((r) => r.type === "view");
  assert.match(sk, /^\d{4}-\d\d-\d\dT[\d:.]+Z#[0-9a-f]{4}$/);
  assert.deepEqual(view, { pk: `V#${VID}`, type: "view", page: "/", site: "web", visit: "visit-0001" });
  assert.ok(expiresAt - Date.now() / 1000 <= 90 * 86400);
  assert.deepEqual([rows.find((r) => r.type === "action").name], ["film_play"]);
  const a = about(VID);
  assert.deepEqual([a.visits, a.country, a.region, a.device, a.from, a.email], [1, "IN", "Maharashtra", "phone", "instagram", undefined]);

  // time on the page arrives later, for the row that was answered; a made-up row is not made
  await post("signal", { events: [{ type: "time", key: out.keys[0], secs: 42.4 }, { type: "time", key: "2026-01-01T00:00:00.000Z#abcd", secs: 5 }, { type: "time", key: "ABOUT", secs: 5 }], consent: true, vid: VID });
  assert.equal(journey(VID).find((r) => r.type === "view").secs, 42);
  assert.equal(journey(VID).length, 2);
  await post("signal", { events: [{ type: "view", page: "/blog" }], consent: true, vid: VID, first: true, from: "google.com" });
  assert.deepEqual([about(VID).visits, about(VID).from, about(VID).firstAt], [2, "instagram", a.firstAt], "the first source stays");
});

test("one journey has a daily limit, and starts again the next day", async () => {
  const batch = { events: Array(20).fill({ type: "view", page: "/" }), consent: true, vid: VID };
  for (let i = 0; i < 20; i += 1) await post("signal", batch);
  assert.equal(journey(VID).length, LIMITS.perVisitor);
  assert.equal(counts()["view#/"], 400, "the counts go on");
  about(VID).dayAt = "2026-01-01";
  await post("signal", { ...batch, events: batch.events.slice(0, 3) });
  assert.equal(journey(VID).length, LIMITS.perVisitor + 3);
});

test("joining links the browser to the person; forgetting deletes every row of it", async () => {
  await post("signal", { events: [{ type: "view", page: "/blog" }], consent: true, vid: VID, first: true, from: "t.co" }, PHONE);
  assert.equal((await post("subscribe", { email: "Ada@example.com", vid: VID }, PHONE)).status, 200);
  const ada = people.get("ada@example.com");
  assert.deepEqual([[...ada.visitors], ada.country, ada.region, ada.device, ada.firstFrom, ada.firstPage], [[VID], "IN", "Maharashtra", "phone", "x", "/blog"]);
  assert.equal(about(VID).email, "ada@example.com");
  await post("signal", { events: [{ type: "view", page: "/" }], consent: true, vid: OTHER });
  for (const vid of [undefined, "x", 7, `${VID}#`]) assert.equal((await post("forget-visitor", { vid })).status, 400);
  const out = await post("forget-visitor", { vid: VID });
  assert.deepEqual(out, { status: 200, ok: true, done: true }, "the answer never says who it was");
  assert.deepEqual([journey(VID).length, about(VID), people.get("ada@example.com").visitors], [0, undefined, undefined]);
  assert.equal(journey(OTHER).length, 1, "another browser is left alone");
  assert.equal((await post("forget-visitor", { vid: VID })).done, true, "twice is fine");
});

test("a long journey is forgotten whole", async () => {
  for (let i = 0; i < 250; i += 1) { const sk = `2026-12-01T00:00:00.${String(i).padStart(3, "0")}Z#abcd`; signals.set(`V#${VID}|${sk}`, { pk: `V#${VID}`, sk, type: "view" }); }
  signals.set(`V#${VID}|ABOUT`, { pk: `V#${VID}`, sk: "ABOUT" });
  assert.equal((await post("forget-visitor", { vid: VID })).done, true);
  assert.equal(signals.size, 0);
});

test("a person is linked to at most five browsers, and a guestbook note links too", async () => {
  await post("subscribe", { email: "ada@example.com" });
  const vids = "123456".split("").map((c) => c.repeat(22));
  for (const vid of vids.slice(0, 5)) assert.equal((await post("wall", { email: "ada@example.com", message: "Hello there", vid })).status, 200);
  assert.equal((await post("wall", { email: "ada@example.com", message: "Hello there", vid: vids[5] })).status, 200, "the note is pinned all the same");
  assert.deepEqual([...people.get("ada@example.com").visitors], vids.slice(0, 5));
  assert.equal(about(vids[5]), undefined, "a browser that found no room is not named");
  await post("wall", { email: "nobody@example.com", message: "Hello there", vid: vids[5] });
  assert.ok(!people.has("nobody@example.com") && !about(vids[5]));
});

const letter = { name: "Grace", email: "Grace@Example.com", topic: "bug", message: "The page is empty for me." };
test("a message opens a numbered case and makes a row that is not on the list", async () => {
  assert.deepEqual(await post("contact", { ...letter, vid: VID }, PHONE), { status: 200, ok: true });
  const [c] = [...cases.values()].filter((m) => m.createdAt);
  assert.deepEqual([c.number, c.status, c.priority, c.category, c.accountAtOpen], [1, "new", "normal", "bug", false]);
  const g = people.get("grace@example.com");
  assert.deepEqual([g.status, g.source, g.name, g.nameBy, g.caseCount, g.token, g.topics, g.consentAt, g.country], ["none", "contact", "Grace", "form", 1, undefined, undefined, undefined, "IN"]);
  assert.deepEqual([[...g.visitors], about(VID).email], [[VID], "grace@example.com"]);
  assert.equal(sent.length, 1, "the owner is told, nobody is welcomed");
  assert.equal(sent[0].Content.Simple.Subject.Data, "Case #1: Something is broken");
  await post("contact", { ...letter, name: "Grace H." });
  assert.deepEqual([people.get("grace@example.com").caseCount, people.get("grace@example.com").name], [2, "Grace H."], "a later form may correct a form");
  assert.deepEqual([...cases.values()].filter((m) => m.createdAt).map((m) => m.number), [1, 2]);
});

test("a case from someone with an account is high; a stranger with their address changes nothing and learns nothing", async () => {
  const row = { email: "grace@example.com", status: "unsubscribed", accountId: "id-1", name: "Grace Hopper", nameBy: "app", country: "US", device: "computer", token: "t", createdAt: "2026-01-01" };
  people.set("grace@example.com", { ...row });
  const known = await post("contact", { ...letter, name: "Not Grace" }, PHONE);
  const { caseCount, lastCaseAt, updatedAt, source, ...rest } = people.get("grace@example.com");
  assert.deepEqual(rest, row, "name, status and place are as they were");
  const [c] = [...cases.values()].filter((m) => m.createdAt);
  assert.deepEqual([c.priority, c.accountAtOpen], ["high", true]);
  assert.deepEqual(known, await post("contact", { ...letter, email: "new@example.com" }, PHONE), "the same answer for an address we know and one we do not");
  for (const by of [{ name: "Typed", nameBy: "owner" }, { name: "Old name" }, { nameBy: "owner" }]) {
    people.set("grace@example.com", { email: "grace@example.com", status: "active", ...by });
    await post("contact", letter);
    assert.deepEqual([people.get("grace@example.com").name, people.get("grace@example.com").nameBy], [by.name, by.nameBy]);
  }
});

test("someone known but not on the list becomes a full list row by joining, once", async () => {
  await post("contact", letter);
  sent.length = 0;
  const before = { ...people.get("grace@example.com") };
  const [a, b] = await Promise.all([post("subscribe", { email: "grace@example.com" }), post("subscribe", { email: "grace@example.com" })]);
  assert.deepEqual([a.already, b.already].sort(), [false, true]);
  const g = people.get("grace@example.com");
  assert.equal(sent.length, 1, "one welcome email");
  assert.deepEqual([g.status, [...g.topics].sort(), [...g.segments], !!g.token, !!g.consentAt, !!g.welcomeSentAt], ["active", ["launch", "product", "tips"], ["waitlist"], true, true, true]);
  assert.deepEqual([g.createdAt, g.source, g.name, g.caseCount], [before.createdAt, "contact", "Grace", 1], "everything else is kept");
  assert.ok(sent[0].Content.Simple.Body.Html.Data.includes(g.token));
  assert.equal(people.get("#stats").signups, 1);
  // the box on the form does the same in one go
  await post("contact", { ...letter, email: "box@example.com", newsletter: true });
  assert.deepEqual([people.get("box@example.com").status, people.get("box@example.com").source], ["active", "contact"]);
});

test("`none` gets nowhere else: no note, no score, no preferences, no unsubscribe", async () => {
  await post("contact", letter);
  const email = "grace@example.com";
  assert.equal((await post("wall", { email, message: "Hello there" })).status, 422);
  assert.equal((await post("scores", { email, score: 10, wpm: 5 })).best, false);
  for (const route of ["preferences", "unsubscribe"]) for (const token of [undefined, "", "undefined", "x"]) assert.equal((await post(route, { email, token, topics: ["tips"] })).status, 400);
  people.get(email).token = "made-by-hand";
  assert.equal((await post("preferences", { email, token: "made-by-hand", topics: ["tips"] })).status, 400);
  assert.equal(people.get(email).status, "none");
});

test("a message is saved when the counter or the master table does not answer", async () => {
  const lines = await quiet(async () => { refuse = "flexmywork-newsletter"; assert.equal((await post("contact", letter)).status, 200); });
  assert.equal([...cases.values()].filter((m) => m.createdAt).length, 1);
  assert.ok(lines.length > 0 && lines.every((l) => !/@/.test(l)));
});

test("the public board leaves out the canvas, the priority and finished cards, and passes the rest on", async () => {
  const card = { id: "a", title: "A", note: "", state: "planned", status: "planned", tags: ["log"], due: "2027-02-01", cover: "https://flexmywork.com/media/a.png", details: "## More" };
  people.set("#content", { board: JSON.stringify({ roadmap: [{ ...card, x: 4, y: 9, priority: "high" }, { id: "b", title: "B", state: "building", status: "done" }], changelog: [{ id: "c", title: "C", date: "2026-12-26", points: [], fromCard: "b", x: 1, priority: "low" }] }) });
  const { board } = await get("board");
  assert.deepEqual(board, { roadmap: [card], changelog: [{ id: "c", title: "C", date: "2026-12-26", points: [], fromCard: "b" }] });
  assert.deepEqual(Object.keys((await get("votes")).votes), ["a"]);
});

test("the list of actions is fixed and fits the day", () => {
  assert.ok(ACTIONS.every((a) => /^[a-z][a-z_]{1,30}$/.test(a)) && new Set(ACTIONS).size === ACTIONS.length);
  assert.ok(OPEN_VALUES > 200, String(OPEN_VALUES));
});

test("a view counted before Allow begins the journey and is not counted twice", async () => {
  await post("signal", { events: [{ type: "view", page: "/roadmap" }] });
  await post("signal", { consent: true, vid: VID, visit: "visit-0009", first: true, events: [{ type: "view", page: "/roadmap", again: true, ago: 1.5 }, { type: "view", page: "/changelog", before: "/roadmap", ago: 0.4 }] });
  const n = counts();
  assert.deepEqual([n["view#/roadmap"], n["view#/changelog"], n["step#/roadmap>/changelog"]], [1, 1, 1]);
  assert.deepEqual(journey(VID).sort((a, b) => (a.sk < b.sk ? -1 : 1)).map((r) => r.page), ["/roadmap", "/changelog"], "in the order they happened, parts of a second apart");
});
