// A project's story outside the app: a picture as its icon, and what of the story a public page may hold.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { rows, fakeTable, fakePublic, fakeFiles, upload, jwks, caller } from "./fake.mjs";

console.log = () => {};
const call = caller(makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic, filesFor: async (sub) => fakeFiles(sub) }));
async function picture() {
  const s = await call("POST", "/api/file-start", { kind: "project-image", name: "a.png", type: "image/png", size: 10 });
  upload(s.upload.url, 10);
  return (await call("POST", "/api/file-done", { id: s.file.id })).file.id;
}

test("one of the project's own pictures can be its icon, and goes when the picture goes", async () => {
  const a = await picture(), b = await picture(), p = (await call("POST", "/api/project", { name: "Cam", images: [{ fileId: a }] })).project;
  assert.equal((await call("POST", "/api/project", { id: p.id, iconImage: b })).status, 422, "not one of its pictures");
  assert.equal((await call("POST", "/api/project", { id: p.id, iconImage: a })).project.iconImage, a);
  assert.ok((await call("GET", "/api/projects")).projects[0].iconUrl.includes(a), "with an address in the list, cover or not");
  assert.ok((await call("GET", "/api/project", null, undefined, { id: p.id })).project.iconUrl.includes(a));
  assert.equal((await call("POST", "/api/project", { id: p.id, images: [{ fileId: b }] })).project.iconImage, "");
  assert.equal((await call("POST", "/api/project", { name: "New", images: [{ fileId: a }], iconImage: a })).project.iconImage, a, "all at once");
});

test("the story is on a public page only when its person switches it on, cleaned like the rest, and never for a confidential company", async () => {
  for (const k of [...rows.keys()]) if (/PROJECT#/.test(k)) rows.delete(k);
  const hush = (await call("POST", "/api/company", { name: "Acme Freight", confidential: true, alias: "a freight firm" })).company;
  const story = { problem: "Acme Freight had no alerts. Ask ada@example.com.", features: ["Checks for Acme Freight"], learned: "Start small.", kind: "side", highlights: ["Built it"] };
  await call("POST", "/api/project", { name: "Pagewatch", ...story });
  await call("POST", "/api/project", { name: "Vault", companyId: hush.id, ...story });
  await call("POST", "/api/site", { handle: "ada-story", sections: { cases: { show: true } } });
  await call("POST", "/api/site-publish", { published: true });
  const read = async () => { const out = await call("GET", "/api/public", null, null, { handle: "ada-story" }); return { out, p: out.page.projects.find((x) => x.name === "Pagewatch") }; };
  const before = await read();
  assert.deepEqual([before.p.problem, before.p.features, before.p.learned, before.p.kind, before.p.highlights], [undefined, undefined, undefined, undefined, ["Built it"]]);
  assert.equal((await call("POST", "/api/site", { sections: { cases: { show: true, story: "yes" } } })).status, 422);
  assert.equal((await call("POST", "/api/site", { sections: { cases: { show: true, story: true } } })).site.sections.cases.story, true);
  const after = await read();
  assert.deepEqual([after.p.features, after.p.learned, after.p.kind], [["Checks for a freight firm"], "Start small.", "side"]);
  assert.equal(after.p.problem, "a freight firm had no alerts. Ask .");
  assert.equal(after.out.text.match(/Start small/g).length, 1, "the project of the confidential company says nothing");
  assert.ok(!/Acme|Vault|@/.test(after.out.text));
});
