// Upskill: the next step, days to an exam, why something is suggested, and a pasted guide as a checklist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { daysTo, inDays, nextOf, progressOf, practised, linesOf, whyOf, datesOf, entryFor, PREPARE } from "../src/data/upskill-plan.ts";

const line = (text, done = false) => ({ id: text, text, done, doneAt: "" });
const item = (o) => ({ id: "a", kind: "skill", name: "Go", reasons: [], status: "doing", target: "", steps: [], topics: [], links: [], provider: "", examDate: "", result: "", hours: null, practice: [], notes: "", startedAt: "", doneAt: "", ...o });

test("days are counted between dates, not hours", () => {
  assert.equal(daysTo("2027-01-05", "2026-12-27"), 9);
  assert.equal(daysTo("2026-12-27", "2026-12-27"), 0);
  assert.equal(daysTo("2027-01", "2026-12-27"), null);
  assert.deepEqual([0, 1, 9, -1, -4].map(inDays), ["today", "tomorrow", "in 9 days", "yesterday", "4 days ago"]);
});
test("a pasted guide becomes its own lines, without bullets, numbers or repeats", () => {
  assert.deepEqual(linesOf("1. Networks\n  • Storage\n2.1 Access and roles\n- networks\n\n(3) Costs\n5G basics\n", ["storage"]), ["Networks", "Access and roles", "Costs", "5G basics"]);
  assert.equal(linesOf(Array.from({ length: 100 }, (_, i) => `Topic ${i}`).join("\n"), ["one"]).length, 79);
});
test("the next step, how far, and the practice hours", () => {
  const i = item({ steps: [line("a", true), line("b")], topics: [line("c")], practice: [{ date: "2026-12-01", text: "x", hours: 1.5 }, { date: "2026-12-02", text: "y" }] });
  assert.equal(nextOf(i).text, "b"); assert.deepEqual(progressOf(i), { done: 1, all: 3, share: 1 / 3 }); assert.equal(practised(i), 1.5);
  assert.equal(progressOf(item({})).share, 0);
});
test("the reason names counts from their own rows and nothing else", () => {
  const job = { kind: "job", label: "x" };
  assert.equal(whyOf({ learning: false, reasons: [job, job, job] }), "Asked for in 3 of your saved jobs, and not in your log yet.");
  assert.equal(whyOf({ learning: true, reasons: [job, { kind: "watch", label: "y" }, { kind: "goal", label: "z" }, { kind: "self", label: "s" }] }), "Asked for in 1 of your saved jobs, 1 of your followed companies and 1 of your goals, and not in your log yet. You marked it as learning.");
  assert.equal(whyOf({ learning: true, reasons: [{ kind: "self", label: "s" }] }), "You marked it as learning, and it is not in your log yet.");
});
test("dates coming, and the line offered for the log", () => {
  const done = item({ id: "d", status: "done", target: "2027-01-01" }), exam = item({ id: "e", kind: "certificate", name: "Exam one", provider: "Maker", examDate: "2027-02-01", target: "2027-01" });
  assert.deepEqual(datesOf([exam, done, item({ target: "2027-01-10" })], "2026-12-27").map((d) => [d.item.id, d.what]), [["a", "Target"], ["e", "Exam"]]);
  assert.equal(entryFor(exam), "Passed the exam for Exam one (Maker).");
  assert.equal(entryFor(item({ steps: [line("Built a small server.", true), line("not done")] })), "Finished learning Go. Built a small server.");
  assert.ok(PREPARE.every((s) => !/\d/.test(s)), "no made-up numbers in the general steps");
});
