// Notifications and the support chat. The chat is in its own table, shared with the admin API: the rows
// written here are checked against the shapes in API.md, and the team's side is played by writing rows the
// way the admin API is told to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { rows, support, asked, fakeTable, jwks, token, ADA, BOB, bob, AWS_KEY, rowsOf, caller, logged } from "./fake.mjs";
import { MAYA } from "./samples.mjs";

console.log = () => {};
let down = false;   // the support table is not there
const tableFor = async (sub) => {
  const db = fakeTable(sub);
  return { send: (cmd) => { if (down && cmd.input.TableName === "flexmywork-support") throw Object.assign(new Error("x"), { name: "ResourceNotFoundException" }); return db.send(cmd); } };
};
const call = caller(makeHandler({ jwks, embed: async () => null, tableFor }));
const ada = token({ email: "ada@example.com" });
const threadOf = (sub) => support.get(`USER#${sub}|THREAD`);
const messagesOf = (sub) => [...support.values()].filter((r) => r.pk === `USER#${sub}` && r.sk.startsWith("MSG#"));
/** The team answers, exactly as API.md tells the admin API to. */
function teamAnswers(sub, text, at) {
  const id = "0123456789ab";
  support.set(`USER#${sub}|MSG#${at}#${id}`, { pk: `USER#${sub}`, sk: `MSG#${at}#${id}`, id, at, from: "team", text });
  const t = threadOf(sub);
  support.set(`USER#${sub}|THREAD`, { ...t, status: "answered", lastAt: at, lastFrom: "team", lastTeamAt: at, unreadForPerson: true, unreadForTeam: false, updatedAt: at, count: t.count + 1 });
}

test("a person who never wrote has no thread", async () => {
  const got = await call("GET", "/api/support", null, ada);
  assert.deepEqual([got.status, got.thread, got.messages], [200, { status: "none", unread: false, lastAt: "" }, []]);
  assert.deepEqual((await call("POST", "/api/support-read", {}, ada)).thread.status, "none");
  assert.equal(support.size, 0, "reading makes no row");
});

test("a message is saved in the person's own space of the support table, in the shape the admin API reads", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-20T10:00:00.000Z") });
  const sent = await call("POST", "/api/support", { text: "  The resume import\r\n\r\n\r\n\r\nmissed my last job.  ", from: "team", email: "someone@else.example", sub: BOB }, ada);
  assert.equal(sent.status, 200);
  assert.deepEqual([sent.message.from, sent.message.text, sent.message.at, /^[0-9a-f]{12}$/.test(sent.message.id)], ["person", "The resume import\n\nmissed my last job.", "2026-12-20T10:00:00.000Z", true]);
  assert.deepEqual(sent.thread, { status: "open", unread: false, lastAt: "2026-12-20T10:00:00.000Z" });
  const [row] = messagesOf(ADA);
  assert.deepEqual(row, { pk: `USER#${ADA}`, sk: `MSG#2026-12-20T10:00:00.000Z#${sent.message.id}`, id: sent.message.id, at: "2026-12-20T10:00:00.000Z", from: "person", text: "The resume import\n\nmissed my last job." });
  assert.deepEqual(threadOf(ADA), { pk: `USER#${ADA}`, sk: "THREAD", inbox: "THREAD", email: "ada@example.com", status: "open", lastAt: "2026-12-20T10:00:00.000Z", lastFrom: "person", unreadForTeam: true,
    count: 1, createdAt: "2026-12-20T10:00:00.000Z", updatedAt: "2026-12-20T10:00:00.000Z" }, "the address is the token's, never the request's");
  assert.equal(rowsOf(ADA, "MSG#").length + rowsOf(ADA, "THREAD").length, 0, "nothing of the chat is in the app table");
  t.mock.timers.tick(60000);
  await call("POST", "/api/support", { text: "Second line." }, ada);
  assert.deepEqual([threadOf(ADA).count, threadOf(ADA).createdAt, threadOf(ADA).lastAt], [2, "2026-12-20T10:00:00.000Z", "2026-12-20T10:01:00.000Z"]);
  await call("POST", "/api/support", { text: "No address in my token." });   // the plain test token has no email
  assert.equal(threadOf(ADA).email, "ada@example.com", "a token without an address leaves the one that is there");
  for (const bad of [{}, { text: "   " }, { text: 5 }, { text: "x".repeat(LIMITS.supportText + 1) }, { text: `my key is ${AWS_KEY}` }]) assert.equal((await call("POST", "/api/support", bad, ada)).status, 422, JSON.stringify(bad).slice(0, 30));
  assert.equal(messagesOf(ADA).length, 3);
});

test("one person can never read or write another's thread", async () => {
  await call("POST", "/api/support", { text: "Bob's own question." }, bob);
  const got = await call("GET", "/api/support", null, bob);
  assert.deepEqual(got.messages.map((m) => m.text), ["Bob's own question."]);
  assert.equal(threadOf(BOB).email, undefined);
  assert.ok(!got.text.includes("resume import") && !got.text.includes("ada@example.com"));
  assert.ok(asked.filter((a) => a.table === "flexmywork-support").every((a) => a.pk === `USER#${a.sub}`), "every call named the caller's own partition");
  await assert.rejects(fakeTable(BOB).send({ constructor: { name: "GetCommand" }, input: { TableName: "flexmywork-support", Key: { pk: `USER#${ADA}`, sk: "THREAD" } } }), { name: "AccessDeniedException" });
  const mine = await call("GET", "/api/support", null, ada);
  assert.ok(!mine.text.includes("ada@example.com") && !mine.text.includes("USER#") && !mine.text.includes("unreadForTeam"), "the thread as the app gets it holds no address and no keys");
});

test("the team's answer is read, makes one notification, and reading clears the flag", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-21T09:00:00.000Z") });
  teamAnswers(ADA, "Thanks. We fixed the date reader.", "2026-12-21T08:30:00.000Z");
  const got = await call("GET", "/api/support", null, ada);
  assert.deepEqual([got.thread, got.messages.map((m) => m.from), got.messages.at(-1).text], [{ status: "answered", unread: true, lastAt: "2026-12-21T08:30:00.000Z" }, ["person", "person", "person", "team"], "Thanks. We fixed the date reader."]);
  assert.equal(threadOf(ADA).unreadForPerson, true, "reading the thread does not clear the flag by itself");
  const notes = await call("GET", "/api/notifications", null, ada);
  assert.deepEqual(notes.notifications.map((n) => [n.kind, n.title, n.body, n.screen, n.read]), [["support", "The team answered your message", "", "support", false]]);
  assert.equal((await call("GET", "/api/notifications", null, ada)).notifications.length, 1, "told once per answer, however often it is asked");
  assert.equal((await call("GET", "/api/notifications", null, bob)).notifications.length, 0);
  const read = await call("POST", "/api/support-read", {}, ada);
  assert.deepEqual([read.thread.unread, threadOf(ADA).unreadForPerson, threadOf(ADA).status, threadOf(ADA).unreadForTeam], [false, false, "answered", false]);
  const again = await call("POST", "/api/support", { text: "It works now." }, ada);
  assert.deepEqual([again.thread.status, threadOf(ADA).unreadForTeam, threadOf(ADA).lastTeamAt], ["open", true, "2026-12-21T08:30:00.000Z"], "writing opens the thread again");
  teamAnswers(ADA, "Glad to hear it.", "2026-12-21T09:30:00.000Z");
  assert.equal((await call("GET", "/api/notifications", null, ada)).notifications.length, 2, "a second answer is a second notification");
});

test("messages are capped per day and the newest are given back", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-22T09:00:00.000Z") });   // a day of its own, and a second between messages so their order is certain
  const used = rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`)?.support || 0;
  for (let n = used; n < LIMITS.supportPerDay; n++) assert.equal(t.mock.timers.tick(1000) || (await call("POST", "/api/support", { text: `More ${n}` }, ada)).status, 200);
  const over = await call("POST", "/api/support", { text: "One too many" }, ada);
  assert.deepEqual([over.status, over.error], [429, "That is 20 messages today, which is the limit. Write again tomorrow."]);
  const page = LIMITS.supportPage; LIMITS.supportPage = 5;
  try {
    const got = await call("GET", "/api/support", null, ada);
    assert.deepEqual([got.messages.length, got.messages.at(-1).text, got.messages.every((m, i, all) => !i || all[i - 1].at <= m.at)], [5, `More ${LIMITS.supportPerDay - 1}`, true]);
  } finally { LIMITS.supportPage = page; }
});

test("notifications are the person's own, can be marked read, and old ones go", async () => {
  await call("POST", "/api/resume", { name: "maya.pdf", text: MAYA }, ada);
  const got = await call("GET", "/api/notifications", null, ada);
  assert.deepEqual([got.unread, got.notifications[0].kind, got.notifications[0].title, got.notifications[0].body, got.notifications[0].screen],
    [3, "resume", "Your resume was read", "We found 2 roles, 1 school, 0 projects and 7 skills. Tick what to add to your profile.", "resume"]);
  assert.deepEqual(Object.keys(got.notifications[0]).sort(), ["body", "createdAt", "id", "kind", "read", "ref", "screen", "title"]);
  const row = rows.get(`USER#${ADA}|NOTE#${got.notifications[0].id}`);
  assert.ok(row.expiresAt > Date.now() / 1000 + (LIMITS.noteDays - 1) * 86400, "it deletes itself");
  assert.equal((await call("POST", "/api/notifications-read", { ids: [got.notifications[0].id, "20200101T000000000Z-000000000000"] }, ada)).unread, 2);
  assert.equal(rowsOf(ADA, "NOTE#").length, 3, "an id that is not there makes no row");
  assert.equal((await call("POST", "/api/notifications-read", { ids: [got.notifications[1].id] }, bob)).unread, 0);
  assert.equal(rows.get(`USER#${ADA}|NOTE#${got.notifications[1].id}`).read, false, "Bob cannot mark Ada's");
  for (const bad of [{}, { ids: [] }, { ids: "all" }, { ids: ["PROFILE"] }, { all: "yes" }, { ids: Array.from({ length: LIMITS.notesPage + 1 }, () => got.notifications[0].id) }]) assert.equal((await call("POST", "/api/notifications-read", bad, ada)).status, 400, JSON.stringify(bad).slice(0, 30));
  assert.equal((await call("POST", "/api/notifications-read", { all: true }, ada)).unread, 0);
  assert.ok((await call("GET", "/api/notifications", null, ada)).notifications.every((n) => n.read));

  await call("POST", "/api/support-read", {}, ada);   // else the unread answer would be told again once its notification is dropped below
  const keep = LIMITS.notes; LIMITS.notes = 4;
  try {
    for (let n = 0; n < 4; n++) await call("POST", "/api/resume", { name: `r${n}.pdf`, text: MAYA }, ada);
    assert.equal(rowsOf(ADA, "NOTE#").length, 4, "only the newest are kept");
  } finally { LIMITS.notes = keep; }
  const old = rowsOf(ADA, "NOTE#")[0];
  rows.set(`${old.pk}|${old.sk}`, { ...old, expiresAt: Math.floor(Date.now() / 1000) - 10 });
  assert.equal((await call("GET", "/api/notifications", null, ada)).notifications.length, 3, "one past its time is not shown, even before the table deletes it");
});

test("when the support table is not there, the rest still works", async () => {
  down = true;
  try {
    const lines = await logged(async () => {
      assert.equal((await call("GET", "/api/notifications", null, ada)).status, 200, "notifications are still read");
      assert.deepEqual((await call("GET", "/api/export", null, ada)).support, []);
      assert.equal((await call("GET", "/api/support", null, ada)).status, 500);
    });
    assert.deepEqual(lines, ["note error ResourceNotFoundException", "export error ResourceNotFoundException", "app error support ResourceNotFoundException"]);
  } finally { down = false; }
});

test("the export holds the chat, and removing the account removes it from both tables", async () => {
  const out = await call("GET", "/api/export", null, ada);
  assert.deepEqual([out.support.length, out.support[0].text, out.support.some((m) => m.from === "team")], [messagesOf(ADA).length, "The resume import\n\nmissed my last job.", true]);
  assert.ok(!out.text.includes("ada@example.com") && !out.text.includes("USER#"));
  const bobs = JSON.stringify([...support.values()].filter((r) => r.pk === `USER#${BOB}`));
  const gone = await call("POST", "/api/account-remove", { confirm: "delete my account" }, ada);
  assert.deepEqual([gone.done, [...support.values()].filter((r) => r.pk === `USER#${ADA}`).length, rowsOf(ADA, "").length], [true, 0, 0]);
  assert.equal(JSON.stringify([...support.values()].filter((r) => r.pk === `USER#${BOB}`)), bobs, "Bob's thread is exactly as it was");
  down = true;
  try { assert.equal((await call("POST", "/api/account-remove", { confirm: "delete my account" }, bob)).done, true, "no support table: there is nothing there to remove"); } finally { down = false; }
});
