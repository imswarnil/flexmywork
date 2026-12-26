import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { GET, list, mails, OWNER, POST, quiet, reset } from "./fake.mjs";
beforeEach(reset);
const mine = { name: "Monthly", kind: "newsletter", subject: "Hello {first}", preheader: "Short", heading: "News", body: "Words, **bold**.\n\n:::button accent left\n[Go](https://flexmywork.com)\n:::", theme: { accent: "#0f8b8d", width: 600, font: "system", footer: false } };

test("the page has the built-in emails as before, and the new parts", async () => {
  const d = await GET("templates");
  for (const id of ["welcome", "update", "reply"]) assert.ok(d.templates.some((t) => t.id === id), id);
  assert.ok(d.custom.length >= 5 && d.custom.every((t) => t.ready && !t.changed));
  assert.deepEqual([d.components, d.kinds.map((k) => k.id)], [[], ["newsletter", "case", "journey", "one-to-one", "outreach"]]);
  assert.ok(d.fonts.length && d.colours.every((c) => /^#[0-9a-f]{6}$/i.test(c.hex)) && d.themeDefault.accent && d.fields.length);
});
test("make, change, copy, archive, delete", async () => {
  const t = (await POST("template-save", mine)).template;
  assert.deepEqual([t.name, t.ready, t.theme.accent, t.theme.width, t.theme.footer, t.theme.background], ["Monthly", false, "#0f8b8d", 600, false, "#f6f4ee"]);
  assert.equal((await POST("template-save", { ...t, name: "Weekly" })).template.name, "Weekly");
  assert.equal((await GET("templates")).custom.filter((x) => !x.ready).length, 1);
  const c = (await POST("template-copy", { id: t.id })).template; assert.notEqual(c.id, t.id); assert.deepEqual([c.name, c.body], ["Weekly copy", mine.body]);
  const w = (await POST("template-copy", { id: "welcome", name: "My welcome" })).template; assert.equal(w.name, "My welcome"); assert.ok(w.body && w.subject);
  assert.equal((await POST("template-archive", { id: t.id, on: true })).template.archived, true); assert.equal((await POST("template-archive", { id: t.id, on: false })).template.archived, false);
  assert.equal((await POST("template-remove", { id: t.id })).status, 200); assert.equal(list(`#template#${t.id}`), undefined);
  for (const [r, b] of [["template-save", { ...mine, name: "" }], ["template-save", { ...mine, kind: "constructor" }], ["template-save", { ...mine, id: "nope-nope" }], ["template-copy", { id: "nope-nope" }], ["template-archive", { id: "../x" }], ["template-remove", { id: t.id }]]) assert.equal((await POST(r, b)).status, 400, r);
});
test("one that comes with the console can be changed, and deleting it puts it back", async () => {
  const was = (await GET("templates")).custom.find((t) => t.id === "first-tip");
  await POST("template-save", { ...was, subject: "Mine now" });
  let now = (await GET("templates")).custom.filter((t) => t.id === "first-tip"); assert.deepEqual([now.length, now[0].subject, now[0].changed, now[0].ready], [1, "Mine now", true, true]);
  await POST("template-remove", { id: "first-tip" }); now = (await GET("templates")).custom.find((t) => t.id === "first-tip"); assert.deepEqual(now, was);
});
test("one that a journey sends cannot be deleted", async () => {
  const t = (await POST("template-save", { ...mine, kind: "journey" })).template;
  await POST("journey-save", { name: "Uses it", trigger: { type: "joined" }, steps: [{ type: "send", template: t.id }] });
  const d = await POST("template-remove", { id: t.id }); assert.deepEqual([d.status, d.usedIn], [422, ["Uses it"]]); assert.ok(list(`#template#${t.id}`));
});
test("a look sends nothing; a test goes to you alone; the theme shows; a way to leave stays", async () => {
  const d = await POST("template-look", { template: mine }); assert.equal(d.subject, "Hello Sam"); assert.ok(d.html.includes("#0f8b8d") && d.html.includes("/unsubscribe")); assert.equal(mails.length, 0);
  await POST("template-try", { id: "first-tip" }); assert.deepEqual([mails.length, mails[0].to], [1, OWNER]); assert.match(mails[0].subject, /^\[Test\]/);
  const bad = await POST("template-look", { template: { ...mine, theme: { accent: "red;} body{display:none", width: 9999, font: "x\"y", background: "url(x)" } } }); assert.ok(!/display:none\}|url\(x\)|x"y/.test(bad.html.replace(/display:none;/g, "")));
  assert.equal((await POST("template-look", { id: "nope-nope" })).status, 400);
});
test("saved pieces", async () => {
  const c = (await POST("component-save", { name: "Join button", kind: "button", body: ":::button accent left\n[Join](https://flexmywork.com)\n:::" })).component;
  assert.deepEqual((await GET("components")).components, [c]); assert.equal((await POST("component-save", { ...c, name: "Renamed", kind: "odd" })).component.kind, "mix");
  assert.match((await POST("component-look", { body: c.body })).html, /href="https:\/\/flexmywork\.com"/);
  for (const b of [{ name: "", body: "x" }, { name: "Ok name", body: "" }, { id: "deadbeef", name: "Ok name", body: "x" }]) assert.equal((await POST("component-save", b)).status, 400);
  assert.equal((await POST("component-remove", { id: c.id })).status, 200); assert.equal((await POST("component-remove", { id: c.id })).status, 400);
});
test("a newsletter may carry a theme, and one without it looks as before", async () => {
  const c = { subject: "News", heading: "News", body: "Words", topic: "product", segments: [] };
  const plain = await POST("campaign-preview", c), themed = await POST("campaign-preview", { ...c, theme: { accent: "#0f8b8d" }, body: ":::button accent\n[Go](https://flexmywork.com)\n:::" });
  assert.equal(plain.status, 200, plain.text); assert.ok(!plain.html.includes("#0f8b8d") && themed.html.includes("#0f8b8d"));
  const saved = await POST("campaign", { ...c, theme: { accent: "#0f8b8d" } }); assert.equal(saved.status, 200, saved.text);
  assert.equal((await GET("campaigns")).campaigns[0].theme.accent, "#0f8b8d");
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
