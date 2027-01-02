import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { GET, POST, reset } from "./fake.mjs";
beforeEach(reset);
const add = async (o = {}) => { const d = await POST("issue", { title: "Smart completion", ...o }); assert.equal(d.status, 200, d.text); return d.issue; };
const column = async (by, v) => (await GET("planning")).issues.filter((i) => i[by] === v).map((i) => i.title);

test("a card is numbered, kept and changed, and what is left out stays", async () => {
  const a = await add({ type: "request", priority: "high", area: "log", details: "While I type", checks: [{ text: "Tab takes it", done: false }, { text: " " }] }), b = await add({ title: "Second" });
  assert.deepEqual([a.key, b.key, a.status, a.notes[0].what, a.checks.length], ["FMW-1", "FMW-2", "inbox", "Added", 1]);
  const c = (await POST("issue", { id: a.id, polish: true })).issue;
  assert.deepEqual([c.title, c.priority, c.details, c.polish, c.type], ["Smart completion", "high", "While I type", true, "request"]);
});
test("epics hold cards; one that is deleted lets them go", async () => {
  const epic = await add({ title: "Work log", type: "epic" }), one = await add({ epic: epic.id });
  assert.equal(one.epic, epic.id);
  assert.equal((await POST("issue", { title: "No such epic", epic: "99" })).status, 400);
  assert.equal((await POST("issue", { title: "In a card", epic: one.id })).status, 400, "only an epic can hold cards");
  assert.equal((await POST("issue", { id: epic.id, type: "task" })).status, 422, "an epic with cards stays an epic");
  assert.equal((await POST("issue", { title: "Epic in epic", type: "epic", epic: epic.id })).issue.epic, "");
  assert.equal((await POST("issue-remove", { id: epic.id })).loose, 1);
  assert.equal((await GET("planning")).issues.find((i) => i.id === one.id).epic, "");
});
test("cards move between columns and keep the order they were put in", async () => {
  const [a, b, c] = [await add({ title: "First" }), await add({ title: "Second" }), await add({ title: "Third" })];
  await POST("issue-move", { id: c.id, status: "inbox", before: a.id }); assert.deepEqual(await column("status", "inbox"), ["Third", "First", "Second"]);
  await POST("issue-move", { id: b.id, status: "inbox", before: a.id }); assert.deepEqual(await column("status", "inbox"), ["Third", "Second", "First"]);
  const done = (await POST("issue-move", { id: a.id, status: "done" })).issue; assert.ok(done.doneAt); assert.equal(done.notes.at(-1).what, "Moved to Done");
  assert.equal((await POST("issue-move", { id: a.id, status: "doing" })).issue.doneAt, null);
  await POST("issue-move", { id: a.id, priority: "urgent" }); assert.deepEqual(await column("priority", "urgent"), ["First"]); assert.deepEqual(await column("status", "doing"), ["First"], "a new priority does not change the column");
});
test("many lines become many cards, without their bullets", async () => {
  const epic = await add({ title: "Jobs", type: "epic" }), d = await POST("issues-add", { text: "- Job alerts\n\n2. Dream company\n• Road plan\nx", type: "request", epic: epic.id });
  assert.deepEqual(d.issues.map((i) => [i.title, i.type, i.epic]), [["Job alerts", "request", epic.id], ["Dream company", "request", epic.id], ["Road plan", "request", epic.id]]);
  assert.equal((await POST("issues-add", { text: " \n " })).status, 400);
  assert.equal((await POST("issues-add", { text: Array(51).fill("A line").join("\n") })).status, 422);
});
test("what does not fit is refused", async () => {
  const a = await add();
  for (const b of [{ title: "" }, { title: "ok then", type: "constructor" }, { title: "ok then", status: "toString" }, { title: "ok then", priority: "max" }, { title: "ok then", area: "moon" }, { title: "ok then", size: "xl" }, { id: "0", title: "ok then" }, { id: "77", title: "ok then" }]) assert.equal((await POST("issue", b)).status, 400, JSON.stringify(b));
  for (const b of [{ id: a.id, status: "nope" }, { id: a.id, priority: "nope" }, { id: a.id }, { id: "77", status: "done" }]) assert.equal((await POST("issue-move", b)).status, 400, JSON.stringify(b));
  assert.equal((await POST("issue-note", { id: a.id, text: " " })).status, 400);
  assert.equal((await POST("issue-note", { id: a.id, text: "Asked twice" })).issue.notes.at(-1).text, "Asked twice");
  assert.equal((await POST("issue-remove", { id: "77" })).status, 400);
});
