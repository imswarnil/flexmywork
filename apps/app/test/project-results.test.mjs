// The figures of a project, where the app hands them on: the public page's model and the stories told in Prepare.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

import { storiesOf, whole } from "../src/data/prepare-next.ts";

const box = { window: {}, self: {} };
box.globalThis = box;
vm.createContext(box);
for (const f of ["design.js", "model.js"]) vm.runInContext(readFileSync(new URL(`../public/p/${f}`, import.meta.url), "utf8"), box);

test("a story carries its figures, and a figure counts as what came of it", () => {
  const [s] = storiesOf([{ id: "p1", name: "A", problem: "Slow", highlights: ["Did it"], outcome: "", results: [{ label: "Page load", value: "", before: "4 s", after: "1 s", how: "", entryId: "" }] }], [], []);
  assert.deepEqual(s.results, ["Page load: 4 s to 1 s"]);
  assert.equal(whole(s), true);
});

test("the public page keeps only figures that say what and how much, and only our own pictures", () => {
  const holder = Object.values(box).concat(Object.values(box.window), Object.values(box.self)).find((x) => x && typeof x.toModel === "function");
  const m = JSON.parse(JSON.stringify(holder.toModel({ projects: [{ name: "A", slug: "a", summary: "x", features: ["One", "Two"], featureShots: ["https://example.com/x.png", ""], results: [{ label: "Load", before: "4 s", after: "1 s" }, { label: "No figure" }, { value: "7" }, null] }] })));
  const p = JSON.stringify(m);
  assert.ok(p.includes('"results":[{"label":"Load","value":"1 s","before":"4 s","how":""}]'), p.slice(0, 600));
  assert.ok(p.includes('"featureShots":["",""]'));
});
