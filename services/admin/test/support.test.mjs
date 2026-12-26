// The support inbox, checked without AWS: the rows it reads and writes are the ones the app API agreed on
// (services/app/API-next.md, "Support table"). It reaches one table, and never the work log.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

const SUB = "a1b2c3d4-1111-2222-3333-444455556666", pk = "USER#" + SUB;
const rows = new Map(), calls = [];
const put = (r) => rows.set(r.pk + "|" + r.sk, r);
put({ pk, sk: "THREAD", inbox: "THREAD", email: "asha@example.com", status: "open", lastAt: "2026-12-25T09:00:00.000Z", lastFrom: "person", unreadForTeam: true, unreadForPerson: false, count: 1, createdAt: "2026-12-25T09:00:00.000Z" });
put({ pk, sk: "MSG#2026-12-25T09:00:00.000Z#aaaaaaaaaaaa", from: "person", text: "Two companies came out twice.", at: "2026-12-25T09:00:00.000Z" });
put({ pk: "USER#other-person-0001", sk: "THREAD", inbox: "THREAD", email: "ravi@example.com", status: "answered", lastAt: "2026-12-24T09:00:00.000Z", lastFrom: "team", unreadForTeam: false, unreadForPerson: true, count: 2, createdAt: "2026-12-24T08:00:00.000Z" });
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name, v = i.ExpressionAttributeValues || {};
  calls.push({ name, ...i });
  assert.equal(i.TableName, "flexmywork-support", "only the support table");
  if (name === "QueryCommand" && i.IndexName === "inbox") return { Items: [...rows.values()].filter((r) => r.inbox === "THREAD").sort((a, b) => (i.ScanIndexForward === false ? b : a).lastAt.localeCompare((i.ScanIndexForward === false ? a : b).lastAt)) };
  if (name === "QueryCommand") return { Items: [...rows.values()].filter((r) => r.pk === v[":p"] && r.sk.startsWith(v[":m"])).sort((a, b) => (i.ScanIndexForward === false ? b.sk.localeCompare(a.sk) : a.sk.localeCompare(b.sk))).slice(0, i.Limit) };
  if (name === "PutCommand") { put(i.Item); return {}; }
  if (name === "UpdateCommand") {
    const r = rows.get(i.Key.pk + "|" + i.Key.sk);
    if (!r) throw Object.assign(new Error("no"), { name: "ConditionalCheckFailedException" });
    const names = i.ExpressionAttributeNames || {}, [set, add] = i.UpdateExpression.replace(/^SET /, "").split(/ ADD /);
    for (const part of set.split(",")) { const [k, val] = part.split("=").map((x) => x.trim()); r[names[k] || k] = v[val]; }
    if (add) { const [k, val] = add.trim().split(/\s+/); r[names[k] || k] = (r[names[k] || k] || 0) + v[val]; }
    return { Attributes: r };
  }
  throw new Error("unexpected " + name);
});
const s = await import("../src/support.mjs");
const out = async (p) => { const r = await p; return { status: r.statusCode, ...JSON.parse(r.body) }; };
const thread = () => rows.get(pk + "|THREAD");

test("the inbox lists threads, newest first, and counts what waits for us", async () => {
  const d = await out(s.supportList());
  assert.deepEqual(d.threads.map((t) => [t.id, t.status, t.unread]), [[SUB, "open", true], ["other-person-0001", "answered", false]]);
  assert.equal(calls[0].IndexName, "inbox");
  assert.equal(d.threads[0].lastText, "Two companies came out twice.", "read from the newest message");
  assert.deepEqual([d.threads[0].name, d.threads[1].lastText], ["", ""]);
  const looks = calls.filter((c) => c.name === "QueryCommand" && !c.IndexName);
  assert.ok(looks.length === 2 && looks.every((c) => c.Limit === 1 && c.ScanIndexForward === false), "one message of each thread, no more");
  const named = await out(s.supportList(async (l) => { assert.deepEqual(l, ["asha@example.com", "ravi@example.com"]); return new Map([["asha@example.com", "Asha"]]); }));
  assert.deepEqual(named.threads.map((t) => t.name), ["Asha", ""]);
  assert.equal(await s.supportUnread().then((x) => x.unread ?? x), 1);
});

test("opening a thread shows its messages and marks it read for us", async () => {
  const d = await out(s.supportThread({ id: SUB }));
  assert.deepEqual(d.messages.map((m) => [m.from, m.text]), [["person", "Two companies came out twice."]]);
  assert.equal(thread().unreadForTeam, false);
  assert.equal(thread().unreadForPerson, false, "nothing else changes");
  for (const id of ["", "x", "USER#" + SUB, "../" + SUB, 7]) assert.equal((await out(s.supportThread({ id }))).status, 400, String(id));
  assert.equal((await out(s.supportThread({ id: "nobody-here-0000" }))).status, 400);
});

test("an answer is one message from the team, and the thread says so", async () => {
  assert.equal((await out(s.supportReply({ id: SUB, text: " " }))).status, 400);
  assert.equal((await out(s.supportReply({ id: "nobody-here-0000", text: "Hello there" }))).status, 400, "no thread, no message");
  assert.ok(![...rows.keys()].some((k) => k.startsWith("USER#nobody")), "and nothing is left behind");
  const d = await out(s.supportReply({ id: SUB, text: "Open Companies and choose Merge into." }));
  assert.equal(d.status, 200);
  const msg = [...rows.values()].find((r) => r.from === "team");
  assert.match(msg.sk, /^MSG#\d{4}-\d{2}-\d{2}T[\d:.]+Z#[a-f0-9]{12}$/);
  assert.deepEqual([msg.pk, msg.text, msg.at], [pk, "Open Companies and choose Merge into.", msg.sk.split("#")[1]]);
  const t = thread();
  assert.deepEqual([t.status, t.lastFrom, t.lastAt, t.lastTeamAt, t.unreadForPerson, t.unreadForTeam, t.count], ["answered", "team", msg.at, msg.at, true, false, 2]);
  assert.equal((await out(s.supportThread({ id: SUB }))).messages.length, 2);
  const from = calls.length, list = await out(s.supportList());
  assert.equal(list.threads[0].lastText, "Open Companies and choose Merge into.");
  assert.equal(calls.slice(from).filter((c) => c.ExpressionAttributeValues?.[":p"] === pk).length, 0, "our own answer left its words on the thread, so nothing is looked up");
  // the app writes a newer message and knows nothing of `lastText`: the old words must not stay
  thread().lastAt = "2099-01-01T00:00:00.000Z"; put({ pk, sk: "MSG#2099-01-01T00:00:00.000Z#bbbbbbbbbbbb", from: "person", text: "Thank " + "you ".repeat(60), at: thread().lastAt });
  const later = (await out(s.supportList())).threads[0].lastText;
  assert.ok(later.startsWith("Thank you") && later.length <= 120);
});

test("a thread can be closed", async () => {
  assert.equal((await out(s.supportClose({ id: SUB }))).status, 200);
  assert.equal(thread().status, "closed");
  assert.equal((await out(s.supportClose({ id: "nobody-here-0000" }))).status, 400);
});
