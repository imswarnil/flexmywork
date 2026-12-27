// One project on or off the website, with a draft waiting: nothing else ticked in the draft may go public with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { fakeTable, fakePublic, jwks, caller } from "./fake.mjs";

const call = caller(makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic }));
const post = (path, body) => call("POST", `/api/${path}`, body);
const shown = async () => (await call("GET", "/api/public", null, null, { handle: "ada-p" })).page.projects.map((p) => p.name).sort();

test("one project goes on the page alone, and the draft keeps the rest", async () => {
  await post("me", { name: "Ada L." });
  const [one, two, three] = [(await post("project", { name: "One" })).project, (await post("project", { name: "Two" })).project, (await post("project", { name: "Three" })).project];
  await post("site", { handle: "ada-p", sections: { projects: { show: true, items: [one.id] } } });
  await post("site-publish", { published: true });
  assert.deepEqual(await shown(), ["One"]);
  await post("site", { draft: true, sections: { projects: { show: true, items: [one.id, two.id] }, about: { show: false } } });

  const on = await post("site", { project: { id: three.id, on: true } });
  assert.equal(on.status, 200);
  assert.deepEqual(await shown(), ["One", "Three"], "Two waits in the draft");
  assert.deepEqual([on.site.changed, on.site.sections.projects.items, on.live.sections.projects.items, on.site.sections.about.show, on.live.sections.about.show], [true, [one.id, two.id, three.id], [one.id, three.id], false, true]);

  const off = await post("site", { project: { id: one.id, on: false } });
  assert.deepEqual(await shown(), ["Three"]);
  assert.deepEqual(off.site.sections.projects.items, [two.id, three.id]);
  await post("site-publish", { published: true });
  assert.deepEqual(await shown(), ["Three", "Two"]);
});

test("only a project of their own, said plainly", async () => {
  for (const project of [{ id: "20200101T000000000Z-000000000000", on: true }, { id: "x", on: true }, { id: "20200101T000000000Z-000000000000" }, null, "x"]) assert.equal((await post("site", { project })).status, 400);
});
