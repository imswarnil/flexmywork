// Saved chats with the log: what a question means, what is kept, what each plan holds, and when a chat goes.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { LIMITS } from "../src/limits.mjs";
import { PLANS } from "../src/plan-limits.mjs";
import { forgetPlans } from "../src/plan-gate.mjs";
import { lead, timeOf, understand } from "../src/ask-words.mjs";
import { outbound, retrieve } from "../src/recall.mjs";
import { ADA, AWS_KEY, BOB, bob, caller, fakeFiles, fakePublic, fakeTable, jwks, logged, measured, plans, rows, rowsOf, sitechat, asked } from "./fake.mjs";

let broken = "", sent = [];
const tableFor = async (sub) => { const t = fakeTable(sub); return { send: async (cmd) => { if (broken && cmd.input.TableName === "flexmywork-billing") throw Object.assign(new Error("x"), { name: broken }); return t.send(cmd); } }; };
const call = caller(makeHandler({ jwks, embed: async (t) => { sent.push(t); return null; }, tableFor, publicTable: fakePublic, filesFor: fakeFiles }));
const DAY = 86400, now = () => Math.floor(Date.now() / 1000), iso = (days) => new Date(Date.now() + days * DAY * 1000).toISOString();
const give = (plan) => { plans.clear(); if (plan) plans.set(`USER#${ADA}|PLAN`, { pk: `USER#${ADA}`, sk: "PLAN", plan, by: "owner" }); forgetPlans(); };
const ask = async (q, more = {}, who) => { const r = await call("POST", "/api/chat-ask", { q, ...more }, who); await new Promise((ok) => setTimeout(ok, 2)); return r; };   // ids sort by the millisecond
const list = async (who) => call("GET", "/api/chats", null, who);
const row = (id) => rows.get(`USER#${ADA}|CHAT#${id}`), turns = (id) => rowsOf(ADA, `CHATMSG#${id}#`);
const entry = async (text, more = {}) => (await call("POST", "/api/entry", { text, ...more })).entry;
/** Makes a chat look last used `days` ago, as if nobody had come back since. */
const aged = (id, days) => { const c = row(id), by = days * DAY; Object.assign(c, { updatedAt: iso(-days), expiresAt: c.expiresAt - by, rowsUntil: c.rowsUntil - by }); for (const m of turns(id)) rows.get(`${m.pk}|${m.sk}`).expiresAt -= by; };
beforeEach(() => { rows.clear(); sitechat.clear(); give(); broken = ""; sent = []; process.env.PLAN_LIMITS = "on"; });

test("the time a question names", () => {
  const t = (q) => { const { from, to, rest } = timeOf(q, "2026-12-27"); return [from, to, rest]; };
  assert.deepEqual(t("What did I ship last month?"), ["2026-11-01", "2026-11-30", "What did I ship ?"]);
  assert.deepEqual(t("and last year?").slice(0, 2), ["2025-01-01", "2025-12-31"]);
  assert.deepEqual(t("this week").slice(0, 2), ["2026-12-21", "2026-12-27"], "a week starts on Monday");
  assert.deepEqual(t("last week").slice(0, 2), ["2026-12-14", "2026-12-20"]);
  assert.deepEqual(t("in the past 3 months").slice(0, 2), ["2026-09-27", "2026-12-27"]);
  assert.deepEqual(t("What did I learn in March 2025?").slice(0, 2), ["2025-03-01", "2025-03-31"]);
  assert.deepEqual(t("in February").slice(0, 2), ["2026-02-01", "2026-02-28"]);
  assert.deepEqual(timeOf("in November", "2026-02-10").from, "2025-11-01", "the last November there was");
  assert.deepEqual(t("since 2024").slice(0, 2), ["2024-01-01", undefined]);
  assert.deepEqual(t("before March 2024").slice(0, 2), [undefined, "2024-02-29"]);
  for (const q of ["What may I say about pay?", "the march of time", "port 8080", "yesterdays"]) assert.deepEqual(t(q), [undefined, undefined, q]);
});

test("a short question goes on from the one before; a whole new one does not", () => {
  const u = (q, ...before) => understand(q, before.map((x) => ({ q: x, at: "2026-12-27T10:00:00.000Z" })), "2026-12-27");
  assert.deepEqual(u("and last year?", "What did I ship for billing?"), { q: "ship billing", fresh: [], from: "2025-01-01", to: "2025-12-31" });
  assert.deepEqual(u("and 2023?", "What did I ship for billing?", "and last year?").q, "ship billing", "through a follow-up too");
  assert.deepEqual(u("and on Atlas?", "What did I ship last month?"), { q: "ship atlas", fresh: ["atlas"], from: "2026-11-01", to: "2026-11-30" });
  assert.equal(u("Kubernetes?", "What did I learn about Go?").q, "Kubernetes?");
  assert.deepEqual(u("What did I do last month?", "What did I learn about Go?"), { q: "", fresh: [], from: "2026-11-01", to: "2026-11-30" });
  assert.match(lead({ total: 0, shown: 0, privateLeftOut: 1, from: "2026-11-01", to: "2026-11-30" }), /^Nothing in your log from 1 November 2026 to 30 November 2026 matches that\. Entries you marked private were left out\.$/);
});

test("a chat is made by its first question, goes on, and keeps which entries it showed, never their text", async () => {
  const day = new Date().toISOString().slice(0, 10), year = +day.slice(0, 4);
  const one = await entry("Shipped the walnut importer."), old = await entry("Shipped the first walnut parser.", { date: `${year - 1}-05-04` });
  await entry("Learned about sourdough."); await entry("Shipped a private walnut thing.", { private: true });
  const a = await ask("What did I ship for walnut this year?");
  assert.equal(a.status, 200, a.error);
  assert.deepEqual([a.chat.title, a.chat.count, a.message.sources, a.entries.map((e) => e.text), a.gone], ["What did I ship for walnut this year?", 1, [one.id], ["Shipped the walnut importer."], []]);
  assert.match(a.message.text, /^One entry matches from 1 January .*private were left out\.$/);
  const b = await ask("and last year?", { id: a.chat.id });
  assert.deepEqual([b.chat.id, b.chat.count, b.message.sources], [a.chat.id, 2, [old.id]]);
  const c = await ask("What did I ship for walnut this year?", { id: a.chat.id, includePrivate: true });
  assert.equal(c.message.total, 2);
  assert.deepEqual(c.message.filter, { includePrivate: true });
  assert.ok(!JSON.stringify([row(a.chat.id), ...turns(a.chat.id)]).includes("importer"), "no entry's text is copied");

  await call("POST", "/api/entry", { id: one.id, text: "Shipped the walnut importer, twice as fast." });
  await call("POST", "/api/entry-remove", { id: old.id });
  const read = await call("GET", "/api/chat", null, undefined, { id: a.chat.id });
  assert.deepEqual([read.messages.map((m) => m.q), read.next], [["What did I ship for walnut this year?", "and last year?", "What did I ship for walnut this year?"], null]);
  assert.ok(read.entries.some((e) => e.text === "Shipped the walnut importer, twice as fast.") && !read.entries.some((e) => e.id === old.id), "as the log is now");
  assert.deepEqual((await list()).chats.map((x) => [x.id, x.count, x.over]), [[a.chat.id, 3, false]]);
});

test("a chat is its person's only; a wrong id, a key in a question and text that is too long are refused", async () => {
  await entry("Shipped the walnut importer.");
  const { chat } = await ask("walnut");
  assert.equal((await call("GET", "/api/chat", null, bob, { id: chat.id })).status, 400);
  assert.deepEqual([(await ask("walnut", { id: chat.id }, bob)).status, (await list(bob)).chats.length, rowsOf(BOB, "CHAT").length], [400, 0, 0]);
  await call("POST", "/api/chat-remove", { id: chat.id }, bob);
  await call("POST", "/api/chats-remove", { all: true }, bob);
  assert.equal((await list()).chats.length, 1);
  assert.ok(asked.filter((x) => x.sub === BOB && x.pk).every((x) => x.pk === `USER#${BOB}`));
  for (const bad of [{ q: "" }, { q: "x".repeat(LIMITS.chatQuestion + 1) }, { q: `is ${AWS_KEY} mine` }, { q: "a", kind: "won" }, { q: 7 }]) assert.equal((await call("POST", "/api/chat-ask", bad)).status, 422, JSON.stringify(bad).slice(0, 40));
  for (const id of ["x", 7, "CHAT#1", "20261225T101500123Z-1a2b3c4d5e6f"]) assert.equal((await ask("walnut", { id })).status, 400);
  assert.equal((await list()).chats.length, 1, "nothing was made by a refused one");
});

test("rename, remove, remove all, and a long chat a page at a time", async () => {
  give("premium");
  const { chat } = await ask("first");
  for (let i = 2; i <= LIMITS.chatPage + 5; i += 1) assert.equal((await ask(`question number ${i}`, { id: chat.id })).status, 200);
  const last = await call("GET", "/api/chat", null, undefined, { id: chat.id });
  assert.deepEqual([last.messages.length, last.messages.at(-1).q], [LIMITS.chatPage, `question number ${LIMITS.chatPage + 5}`]);
  const before = await call("GET", "/api/chat", null, undefined, { id: chat.id, before: last.next });
  assert.deepEqual([before.messages.map((m) => m.q), before.next], [["first", ...[2, 3, 4, 5].map((i) => `question number ${i}`)], null]);
  const was = row(chat.id).expiresAt;
  assert.equal((await call("POST", "/api/chat-rename", { id: chat.id, title: "  My   review " })).chat.title, "My review");
  assert.deepEqual([row(chat.id).expiresAt, (await call("POST", "/api/chat-rename", { id: chat.id, title: " " })).status], [was, 422]);
  assert.equal((await call("POST", "/api/chat-remove", { id: chat.id })).done, true);
  assert.equal(rowsOf(ADA, "CHAT").length, 0, "with its questions");
  assert.equal((await call("POST", "/api/chat-remove", { id: chat.id })).status, 200, "twice is fine");
  await ask("a"); await ask("b");
  assert.equal((await call("POST", "/api/chats-remove", {})).status, 400, "said plainly or not at all");
  assert.equal((await call("POST", "/api/chats-remove", { all: true })).done, true);
  assert.equal(rowsOf(ADA, "CHAT").length, 0);
});

test("a full chat: say so and point to a new one", async () => {
  const { chat } = await ask("first");
  row(chat.id).count = PLANS.free.chatMessages;
  const no = await ask("one more", { id: chat.id });
  assert.deepEqual([no.status, no.code, no.limit, no.more], [422, "plan", "chatMessages", { plus: PLANS.plus.chatMessages, pro: PLANS.pro.chatMessages }]);
  assert.match(no.error, /The free plan has 10 questions in one chat\..*Start a new chat to go on\./);
  assert.equal(turns(chat.id).length, 1);
  give("premium"); assert.equal((await ask("one more", { id: chat.id })).status, 200);
  row(chat.id).count = PLANS.pro.chatMessages;
  const top = await ask("one more", { id: chat.id });
  assert.match(top.error, /Start a new chat/); assert.ok(!/Remove something/.test(top.error));
  process.env.PLAN_LIMITS = "off"; row(chat.id).count = LIMITS.chatMessages;
  assert.match((await ask("one more", { id: chat.id })).error, /100 questions.*Start a new chat/);
});

test("at the plan's number a new chat lets the oldest go, and the list says which beforehand", async () => {
  const made = [];
  for (let i = 0; i < PLANS.free.chats; i += 1) { made.push((await ask(`chat ${i}`)).chat); aged(made[i].id, 10 - i); }
  const before = await list();
  assert.deepEqual([before.chats.length, before.next, before.limits], [3, { id: made[0].id, title: "chat 0" }, { chats: 3, messages: 10, days: 30 }]);
  const r = await ask("one more");
  assert.deepEqual(r.gone, [{ id: made[0].id, title: "chat 0" }]);
  assert.equal(rowsOf(ADA, `CHATMSG#${made[0].id}`).length, 0);
  assert.deepEqual((await list()).chats.map((c) => c.title), ["one more", "chat 2", "chat 1"]);
});

test("a smaller plan gives the oldest ones a date 30 days on, a larger one takes it off, and the log is untouched", async () => {
  give("premium");
  await entry("Shipped the walnut importer.");
  const made = [];
  for (let i = 0; i < 8; i += 1) { made.push((await ask(`chat ${i}`)).chat.id); aged(made[i], 100 - i); }
  give("free");
  const after = (await list()).chats, going = after.filter((c) => c.over), near = (at, days) => Math.abs(Date.parse(at) / 1000 - now() - days * DAY) < 60;
  assert.deepEqual([after.length, going.map((c) => c.title)], [8, ["chat 4", "chat 3", "chat 2", "chat 1", "chat 0"]]);
  assert.ok(after.every((c) => near(c.goesAt, 30)), "also those within the number get 30 days when the plan keeps an unused one for less time");
  for (const id of made) { const until = turns(id)[0].expiresAt; assert.ok(until >= row(id).expiresAt && until <= row(id).expiresAt + 7 * DAY, "the questions follow"); }
  const dates = made.map((id) => row(id).expiresAt);
  await list(); assert.deepEqual(made.map((id) => row(id).expiresAt), dates, "looking again does not move the date");

  const r = await ask("a new one");
  assert.deepEqual([r.gone.map((c) => c.title), (await list()).chats.length], [["chat 5"], 8], "the promised dates are kept: only the one pushed out goes");
  assert.equal((await ask("used again", { id: made[0] })).chat.over, false, "using one brings it back");
  assert.equal((await list()).chats.filter((c) => c.over).length, 5);

  give("premium");
  await call("GET", "/api/billing");   // opening Plan and billing is enough
  const back = (await list()).chats;
  assert.ok(back.every((c) => !c.over && Date.parse(c.goesAt) / 1000 > now() + 200 * DAY));
  for (const c of back) assert.ok(turns(c.id).every((m) => m.expiresAt >= row(c.id).expiresAt), "the chat never outlives its questions");
  assert.equal(rowsOf(ADA, "ENTRY#").length, 1);
});

test("a chat past its day is gone, though its row is still there; using one in time moves the day", async () => {
  const a = (await ask("first")).chat, b = (await ask("second")).chat;
  aged(a.id, 31); aged(b.id, 29);
  assert.deepEqual((await list()).chats.map((c) => c.id), [b.id]);
  for (const r of [await call("GET", "/api/chat", null, undefined, { id: a.id }), await ask("still here?", { id: a.id }), await call("POST", "/api/chat-rename", { id: a.id, title: "x" })]) assert.equal(r.status, 400);
  assert.deepEqual((await call("GET", "/api/export")).chats.map((c) => c.id), [b.id]);
  await ask("again", { id: b.id });
  assert.ok(row(b.id).expiresAt > now() + 29 * DAY && turns(b.id).every((m) => m.expiresAt >= row(b.id).expiresAt));
});

test("when the plan cannot be read nothing is given a date and nothing is let go", async () => {
  give("premium");
  for (let i = 0; i < 7; i += 1) await ask(`chat ${i}`);
  const dates = rowsOf(ADA, "CHAT#").map((c) => c.expiresAt).sort();
  await logged(async () => {
    for (const name of ["InternalServerError", "AccessDeniedException"]) {
      broken = name; forgetPlans();
      assert.deepEqual([(await list()).next, (await list()).chats.some((c) => c.over)], [null, false]);
      assert.deepEqual((await ask("one more")).gone, []);
    }
  });
  assert.deepEqual(rowsOf(ADA, "CHAT#").filter((c) => c.title.startsWith("chat ")).map((c) => c.expiresAt).sort(), dates);
});

test("two questions asked at once in one chat are both kept and both counted", async () => {
  const { chat } = await ask("first");
  await Promise.all([ask("two", { id: chat.id }), ask("three", { id: chat.id })]);
  assert.deepEqual([row(chat.id).count, turns(chat.id).length], [3, 3]);
});

test("the export has the chats, removing the account takes them, and nothing of a question is logged", async () => {
  await entry("Shipped the walnut importer.");
  const lines = [];
  lines.push(...await logged(async () => { lines.push(...(await measured(async () => { const { chat } = await ask("walnutsecret"); await ask("and last year?", { id: chat.id }); })).map((x) => JSON.stringify(x))); }));
  assert.ok(!/walnutsecret|and last year/.test(lines.join()));
  const out = await call("GET", "/api/export");
  assert.deepEqual(out.chats.map((c) => [c.title, c.messages.map((m) => m.q)]), [["walnutsecret", ["walnutsecret", "and last year?"]]]);
  assert.equal((await call("POST", "/api/account-remove", { confirm: "delete my account" })).done, true);
  assert.equal(rowsOf(ADA, "CHAT").length, 0);
});

test("what may leave us for a model: no private entry, nothing of a confidential company, and its name nowhere", async () => {
  const { company } = await call("POST", "/api/company", { name: "Northwind", confidential: true, alias: "a billing firm" });
  const { project } = await call("POST", "/api/project", { name: "Atlas", companyId: company.id });
  await entry("Shipped walnut for Northwind.", { projectId: project.id }); await entry("Shipped walnut at home."); await entry("Shipped a private walnut.", { private: true });
  const ctx = { db: fakeTable(ADA), sub: ADA, deps: { embed: async () => null } }, question = "walnut at Northwind?";
  const got = await retrieve({ question: "walnut", filter: { includePrivate: true } }, ctx);
  assert.equal(got.passages.length, 3);
  const out = await outbound({ question, history: [{ q: "What is Atlas?", text: "Northwind" }], passages: got.passages }, ctx);
  assert.deepEqual(out.passages.map((p) => p.text), ["Shipped walnut at home."]);
  assert.ok(!/Northwind|Atlas|private/.test(JSON.stringify(out)));
  // the embedding of a question is the one thing that leaves us today
  rowsOf(ADA, "ENTRY#").forEach((r) => { rows.get(`${r.pk}|${r.sk}`).vec = "x"; });
  await ask(question);
  assert.ok(sent.length && !sent.at(-1).includes("Northwind"));
});
