// What is worth telling next about the projects: one thing for each, the gaps a reader would ask about first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { worthTelling } from "../src/data/project-overview.ts";

const p = (id, status, o = {}) => ({ id, name: id, status, results: [], outcome: "", problem: "It broke", tech: ["Go"], ...o });
test("a finished project without an outcome comes first, then one that went quiet, then what is missing", () => {
  const all = [p("skills", "shipped", { outcome: "Faster", tech: [] }), p("why", "shipped", { outcome: "Faster", problem: " " }), p("quiet", "building"), p("busy", "building"), p("bare", "building"), p("done", "shipped"), p("idea", "idea", { tech: [], problem: "" }), p("fine", "shipped", { results: [{}] })];
  const tell = worthTelling(all, new Map([["quiet", 40], ["busy", 2]]), 9);
  assert.deepEqual(tell.map((t) => t.id), ["outcome done", "quiet bare", "quiet quiet", "problem why", "skills skills"]);
  assert.deepEqual(tell.map((t) => t.part), ["outcome", undefined, undefined, "problem", "links"]);
  assert.match(tell[2].note, /40 days/); assert.match(tell[1].note, /No entry/);
  assert.equal(worthTelling(all, new Map(), 2).length, 2);
  assert.deepEqual(worthTelling([], new Map()), []);
});
