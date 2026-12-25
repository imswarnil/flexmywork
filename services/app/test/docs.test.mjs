// Folders and documents: names, notes and links, each person's own. And the icon map the app shares.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { SKILL_ICONS, PROPER, iconFor } from "../src/icons.mjs";
import { rows, fakeTable, jwks, ADA, BOB, bob, AWS_KEY, rowsOf, caller } from "./fake.mjs";

console.log = () => {};
const call = caller(makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub) }));
const NONE = "20200101T000000000Z-000000000000";

let top, inner, offer;
test("folders sit at the top or one level deep, and are only the person's own", async () => {
  top = (await call("POST", "/api/folder", { name: "  Northwind   Labs ", owner: BOB })).folder;
  assert.deepEqual([top.name, top.parentId], ["Northwind Labs", undefined]);
  assert.deepEqual(Object.keys(rows.get(`USER#${ADA}|FOLDER#${top.id}`)).sort(), ["createdAt", "id", "name", "pk", "sk", "updatedAt"]);
  inner = (await call("POST", "/api/folder", { name: "Payslips", parentId: top.id })).folder;
  assert.equal(inner.parentId, top.id);
  assert.equal((await call("POST", "/api/folder", { name: "Deeper", parentId: inner.id })).status, 422, "two levels at most");
  assert.equal((await call("POST", "/api/folder", { id: top.id, parentId: inner.id })).status, 422, "a folder with folders inside stays at the top");
  assert.equal((await call("POST", "/api/folder", { id: inner.id, parentId: inner.id })).status, 422, "not inside itself");
  assert.equal((await call("POST", "/api/folder", { name: "X", parentId: NONE })).status, 422);
  assert.equal((await call("POST", "/api/folder", { name: "X", parentId: top.id }, bob)).status, 422, "Bob cannot put a folder in Ada's");
  for (const bad of [{}, { name: " " }, { name: "x".repeat(LIMITS.folderName + 1) }, { name: `k ${AWS_KEY}` }]) assert.equal((await call("POST", "/api/folder", bad)).status, 422);
  assert.equal((await call("POST", "/api/folder", { id: NONE, name: "Ghost" })).status, 400);
  assert.equal((await call("POST", "/api/folder", { id: inner.id, name: "Pay slips" })).folder.name, "Pay slips");
});

test("a document is a name, a note and a link: no file", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });   // a second between the two documents, so "newest first" is certain
  const company = (await call("POST", "/api/company", { name: "Northwind Labs" })).company;
  const made = await call("POST", "/api/doc", { name: "Offer letter", folderId: top.id, kind: "offer", note: "Signed copy.\n\n\n\nKeep.", link: "https://example.com/files/offer.pdf", tags: ["#Offer", "2022"],
    companyId: company.id, date: "2022-01-03", fileKey: "users/x", file: "AAAA" });
  assert.equal(made.status, 200);
  offer = made.doc;
  assert.deepEqual([offer.name, offer.folderId, offer.kind, offer.note, offer.link, offer.tags, offer.companyId, offer.date], ["Offer letter", top.id, "offer", "Signed copy.\n\nKeep.", "https://example.com/files/offer.pdf", ["offer", "2022"], company.id, "2022-01-03"]);
  assert.ok(!("fileKey" in rows.get(`USER#${ADA}|DOC#${offer.id}`)) && !("file" in rows.get(`USER#${ADA}|DOC#${offer.id}`)), "nothing we do not name is kept");
  t.mock.timers.tick(1000);
  const plain = (await call("POST", "/api/doc", { name: "Passport scan" })).doc;
  assert.deepEqual([plain.kind, plain.note, plain.link, plain.tags, plain.date, plain.folderId], ["other", "", "", [], "", undefined]);
  for (const bad of [{}, { name: "A", kind: "secret" }, { name: "A", link: "ftp://example.com/x" }, { name: "A", link: "not a link" }, { name: "A", date: "2022-13-01" }, { name: "A", folderId: NONE }, { name: "A", companyId: NONE },
    { name: "A", folderId: "PROFILE" }, { name: "A", note: `pw ${AWS_KEY}` }, { name: "A", tags: "x" }, { name: "x".repeat(LIMITS.docName + 1) }]) {
    assert.equal((await call("POST", "/api/doc", bad)).status, 422, JSON.stringify(bad).slice(0, 40));
  }
  assert.equal((await call("POST", "/api/doc", { name: "Mine", folderId: top.id }, bob)).status, 422, "Bob cannot file into Ada's folder");
  const edited = (await call("POST", "/api/doc", { id: offer.id, folderId: inner.id, date: "", note: "" })).doc;
  assert.deepEqual([edited.folderId, edited.date, edited.note, edited.name], [inner.id, "", "", "Offer letter"]);
  assert.equal((await call("POST", "/api/doc", { id: offer.id, name: "Stolen" }, bob)).status, 400, "Bob cannot edit it");
  assert.equal((await call("POST", "/api/doc", { id: NONE, name: "Ghost" })).status, 400);
  const list = await call("GET", "/api/docs");
  assert.deepEqual([list.folders.map((f) => f.name), list.docs.map((d) => d.name)], [["Northwind Labs", "Pay slips"], ["Passport scan", "Offer letter"]]);
  assert.deepEqual([(await call("GET", "/api/docs", null, bob)).docs, (await call("GET", "/api/docs", null, bob)).folders], [[], []]);
});

test("removing a folder deletes no document, and there are caps", async () => {
  await call("POST", "/api/doc", { id: offer.id, folderId: top.id });
  const out = await call("POST", "/api/folder-remove", { id: top.id });
  assert.deepEqual([out.status, out.docs, out.folders], [200, 1, 1]);
  const list = await call("GET", "/api/docs");
  assert.deepEqual([list.docs.length, list.docs.every((d) => d.folderId === undefined), list.folders.map((f) => [f.name, f.parentId])], [2, true, [["Pay slips", undefined]]]);
  assert.equal((await call("POST", "/api/doc-remove", { id: offer.id }, bob)).status, 200, "removing what is not yours removes nothing");
  assert.equal(rowsOf(ADA, "DOC#").length, 2);
  assert.equal((await call("POST", "/api/doc-remove", { id: offer.id })).status, 200);
  assert.equal(rowsOf(ADA, "DOC#").length, 1);
  assert.equal((await call("POST", "/api/doc-remove", { id: "PROFILE" })).status, 400);
  for (let n = rowsOf(ADA, "FOLDER#").length; n < LIMITS.folders; n++) rows.set(`USER#${ADA}|FOLDER#x${n}`, { pk: `USER#${ADA}`, sk: `FOLDER#x${n}`, id: `x${n}`, name: `f${n}` });
  assert.equal((await call("POST", "/api/folder", { name: "One more" })).status, 422, "the cap");
  assert.equal(rowsOf(BOB, "DOC#").length + rowsOf(BOB, "FOLDER#").length, 0);
});

test("the icon map the app imports is the one the API uses", () => {
  const ts = readFileSync(new URL("../../../packages/shared/src/model.ts", import.meta.url), "utf8");
  const body = ts.match(/export const SKILL_ICONS: Record<string, string> = (\{[\s\S]*?\n\});/)[1];
  assert.deepEqual(JSON.parse(body.replace(/,\s*\}$/, "}")), SKILL_ICONS);
  for (const [name, slug] of Object.entries(SKILL_ICONS)) assert.ok(name === name.toLowerCase() && /^[a-z0-9-]{1,32}$/.test(slug), name);
  for (const name of Object.keys(PROPER)) assert.ok(Object.hasOwn(SKILL_ICONS, name) && PROPER[name].toLowerCase() === name, name);
  assert.deepEqual([iconFor("Postgres"), iconFor(" PostgreSQL "), iconFor("Basket weaving"), iconFor(5), iconFor("constructor")], ["postgres", "postgres", undefined, undefined, undefined]);
});

test("a skill carries an icon: the person's choice, else the built-in one, else none", async () => {
  assert.equal((await call("POST", "/api/skill", { name: "Postgres" })).skill.icon, "postgres");
  assert.equal((await call("POST", "/api/skill", { name: "Basket weaving" })).skill.icon, undefined);
  assert.equal((await call("POST", "/api/skill", { name: "Basket weaving", icon: "basket" })).skill.icon, "basket");
  assert.equal((await call("POST", "/api/skill", { name: "Postgres", icon: "elephant" })).skill.icon, "elephant");
  assert.equal((await call("POST", "/api/skill", { name: "Postgres", icon: "" })).skill.icon, "postgres", "the choice taken off: the built-in one again");
  for (const icon of ["Has Caps", "a/b", "x".repeat(33), 5, "<svg>"]) assert.equal((await call("POST", "/api/skill", { name: "Go", icon })).status, 422, String(icon));
  assert.deepEqual((await call("GET", "/api/skills")).skills.map((s) => [s.name, s.icon]), [["Basket weaving", "basket"], ["Postgres", "postgres"]]);
});

test("skills named on an entry join the skills list, under the name the list already has", async () => {
  const made = await call("POST", "/api/entry", { text: "Tuned the slow report query.", skills: ["postgres", "SQL", "sql"], private: true });
  assert.deepEqual([made.status, made.entry.skills, made.entry.private], [200, ["Postgres", "SQL"], true]);
  assert.deepEqual((await call("GET", "/api/skills")).skills.map((s) => s.name), ["Basket weaving", "Postgres", "SQL"]);
  const edited = await call("POST", "/api/entry", { id: made.entry.id, skills: ["Kafka", "POSTGRES"] });
  assert.deepEqual([edited.entry.skills, edited.entry.private], [["Kafka", "Postgres"], true]);
  const max = LIMITS.skills; LIMITS.skills = 4;
  try {
    const full = await call("POST", "/api/entry", { text: "Tried a new queue.", skills: ["RabbitMQ"] });
    assert.deepEqual([full.status, full.entry.skills, rowsOf(ADA, "SKILL#").length], [200, ["RabbitMQ"], 4], "a full list: the name stays on the entry only");
  } finally { LIMITS.skills = max; }
  assert.equal(rowsOf(BOB, "SKILL#").length, 0);
});
