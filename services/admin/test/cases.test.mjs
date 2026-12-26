import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { account, ago, CONTACT, GET, get, hooks, list, mails, person, POST, put, quiet, reset } from "./fake.mjs";
beforeEach(reset);
const msg = (id, o = {}) => put(CONTACT, { id, createdAt: ago(1), status: "new", name: "Cy Ray", email: "cy@example.com", topic: "question", message: "When does it open?", source: "contact", ...o });

test("cases list: old and new rows read the same, counted, the important ones first", async () => {
  msg("m1", { number: 11, priority: "normal", category: "question", createdAt: ago(0, -1000) }); msg("m2", { number: 12, priority: "high", category: "bug", createdAt: ago(2) });
  msg("2026-12-01T00:00:00.000Z#ab12cd34", { createdAt: ago(20), status: "answered", replies: [{ at: ago(19), subject: "Re", text: "Soon" }] }); msg("msg-old4", { createdAt: ago(10), status: "done", updatedAt: ago(9) });
  put(CONTACT, { id: "#counter", n: 12 }); put(CONTACT, { id: "#day#2026-12-24", n: 1 });
  const d = await GET("cases");
  assert.deepEqual(d.cases.map((c) => [c.ref, c.status]), [["#12", "new"], ["#11", "new"], ["#old4", "closed"], ["#cd34", "closed"]]);
  assert.deepEqual([d.counts.status, d.counts.priority, d.counts.age, d.counts.category], [{ new: 2, closed: 2 }, { low: 0, normal: 1, high: 1 }, { today: 1, week: 1, older: 0 }, { question: 1, bug: 1 }]);
  const old = d.cases[3]; assert.deepEqual([old.number, old.answers, old.closedBy, old.priority], [null, 1, "reply", "normal"]); assert.ok(old.closedAt);
  assert.deepEqual([d.cases[2].closedBy, d.avgHours], ["owner", 24]);
  for (const [q, n] of [["status=new", 2], ["category=bug", 1], ["priority=high", 1], ["age=today", 1], ["age=older", 2], ["q=%2312", 1], ["q=ray", 4], ["q=cy@example", 0], ["status=new&category=question", 1]]) assert.equal((await GET(`cases?${q}`)).total, n, q);
});
test("a case opens with the person beside it", async () => {
  msg("m1", { number: 1 }); msg("m2", { number: 2 }); person("cy@example.com", { name: "Cy", accountId: "sub-cy" }); account("cy@example.com");
  await POST("answers", { answers: [{ title: "Soon", text: "On 1 January." }] });
  const d = await POST("case-read", { id: "m1" });
  assert.deepEqual([d.case.ref, d.case.hasAccount, d.case.replies, d.person.email, d.others.map((c) => c.ref), d.answers.length], ["#1", true, [], "cy@example.com", ["#2"], 1]);
  assert.ok(!d.text.includes("t-cy"));
  for (const id of ["nope", "#counter", "", 5]) assert.equal((await POST("case-read", { id })).status, 400);
  msg("m3", { email: "stranger@example.com" }); assert.equal((await POST("case-read", { id: "m3" })).person, null);
});
test("an answer goes out once with the number and their words, and closes the case", async () => {
  msg("m1", { number: 42, message: "When?\n# Not a heading\n[x](https://bad.example/x)" }); person("cy@example.com", { status: "none" });
  const text = "Hi {first}, case {number}: **on 1 January**.";
  assert.match((await POST("case-preview", { id: "m1", text })).html, /on 1 January/); assert.equal(mails.length, 0);
  const d = await POST("case-reply", { id: "m1", text });
  assert.equal(d.status, 200, d.text); assert.deepEqual([d.case.status, d.case.closedBy, d.reply.text], ["closed", "reply", "Hi Cy, case #42: **on 1 January**."]);
  assert.equal(mails.length, 1); assert.match(mails[0].subject, /#42/); assert.match(mails[0].text, /When\?/); assert.ok(!mails[0].html.includes('href="https://bad.example'), "their words are quoted as plain ones");
  assert.deepEqual([get(CONTACT, "m1").replies.length, list("cy@example.com").mails[0].kind], [1, "case"]);
  assert.equal((await POST("case-reply", { id: "m1", text })).status, 422, "not twice"); assert.equal(mails.length, 1);
  for (const o of [{ text: "" }, { id: "nope" }, { text: "Other words", template: "nope-nope" }]) assert.equal((await POST("case-reply", { id: "m1", text, ...o })).status, 400);
});
test("an email that did not go leaves the case open", async () => {
  msg("m1"); hooks.mail = () => { throw new Error("refused"); };
  assert.equal((await POST("case-reply", { id: "m1", text: "Hello there" })).status, 500); assert.deepEqual([get(CONTACT, "m1").status, get(CONTACT, "m1").replies], ["new", undefined]);
});
test("a case template with {answer} wraps the answer in its own words", async () => {
  msg("m1", { number: 3 });
  const t = (await POST("template-save", { name: "Warm", kind: "case", subject: "About {number}", body: "Dear {name},\n\n{answer}\n\nWith thanks", theme: { accent: "#0f8b8d" } })).template;
  await POST("case-reply", { id: "m1", text: "It opens soon.", template: t.id });
  assert.equal(mails[0].subject, "About #3"); assert.match(mails[0].text, /Dear Cy Ray,[\s\S]*It opens soon\.[\s\S]*With thanks/);
});
test("close, open again, sort, and a private note", async () => {
  msg("m1");
  assert.deepEqual([(await POST("case-close", { id: "m1" })).case.closedBy, get(CONTACT, "m1").status], ["owner", "closed"]);
  const r = await POST("case-reopen", { id: "m1" }); assert.deepEqual([r.case.status, r.case.closedAt, get(CONTACT, "m1").closedAt], ["new", null, undefined]);
  const s = await POST("case-set", { id: "m1", priority: "low", category: "press", caseNote: "Ask Ravi" }); assert.deepEqual([s.case.priority, s.case.category, s.case.caseNote, s.case.topic], ["low", "press", "Ask Ravi", "question"]);
  assert.equal((await POST("case-set", { id: "m1", caseNote: "" })).case.caseNote, "");
  for (const b of [{}, { priority: "urgent" }, { category: "toString" }]) assert.equal((await POST("case-set", { id: "m1", ...b })).status, 400);
  for (const x of ["case-close", "case-reopen"]) assert.equal((await POST(x, { id: "nope" })).status, 400);
});
test("the older message pages still read and change the same rows", async () => {
  msg("m1", { status: "closed" }); assert.equal((await GET("messages")).messages[0].status, "done");
  await POST("message", { id: "m1", status: "new" }); assert.equal((await GET("cases")).cases[0].status, "new");
  await POST("message", { id: "m1", status: "done" }); const c = (await GET("cases")).cases[0]; assert.equal(c.status, "closed"); assert.ok(c.closedAt);
  assert.equal((await POST("message-reply", { id: "m1", text: "Hello", done: true })).status, 200); assert.equal(mails.length, 1);
});
test("saved answers are kept as one list", async () => {
  const d = await POST("answers", { answers: [{ title: "Hours", text: "Hi {first}" }, { title: "Price", text: "Free" }] }); assert.equal(d.answers.length, 2);
  assert.deepEqual((await POST("answers", { answers: [d.answers[1]] })).answers, [d.answers[1]]); assert.deepEqual((await GET("answers")).answers, [d.answers[1]]);
  for (const answers of [null, [{ title: "", text: "x" }], Array(51).fill({ title: "a", text: "b" })]) assert.equal((await POST("answers", { answers })).status, 400);
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
