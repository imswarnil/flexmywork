import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { account, ago, GET, LIST, list, mails, person, POST, put, quiet, reset, tables } from "./fake.mjs";
beforeEach(reset);
const ravi = { name: "Ravi Menon", found: "a talk", link: "https://example.com/ravi", email: "Ravi@Example.com", why: "you write about work diaries" };
const add = async (o = {}) => { const d = await POST("lead", { ...ravi, ...o }); assert.equal(d.status, 200, d.text); return d.lead; };
test("a lead is kept, changed, and has a history", async () => {
  const l = await add(); assert.deepEqual([l.stage, l.email, l.history[0].what, l.isUser], ["found", "ravi@example.com", "Added", false]);
  const m = (await POST("lead", { id: l.id, stage: "replied", nextStep: "Call", nextAt: ago(1).slice(0, 10) })).lead; assert.deepEqual([m.name, m.why, m.due, m.history.at(-1).what], [ravi.name, ravi.why, true, "Moved to Replied"]);
  await POST("lead-note", { id: l.id, text: "Likes tea" }); const d = await GET("leads"); assert.deepEqual([d.leads[0].history.at(-1).text, d.todo[0].text, d.stages.find((s) => s.id === "replied").n], ["Likes tea", "Call: Ravi Menon", 1]); assert.ok(d.templates.some((t) => t.id === "first-hello"));
  assert.equal((await POST("lead-remove", { id: l.id })).status, 200); assert.equal((await GET("leads")).leads.length, 0);
  for (const b of [{ ...ravi, name: "" }, { ...ravi, link: "http://example.com" }, { ...ravi, link: "javascript:x" }, { ...ravi, email: "x" }, { ...ravi, stage: "constructor" }, { ...ravi, nextAt: "soon" }, { ...ravi, id: "deadbeef" }]) assert.equal((await POST("lead", b)).status, 400);
  for (const r of ["lead-note", "lead-remove", "lead-mark", "lead-draft"]) assert.equal((await POST(r, { id: "deadbeef", text: "x", how: "email" })).status, 400);
});
test("someone we know already is not added twice", async () => {
  person("ravi@example.com"); let d = await POST("lead", ravi); assert.deepEqual([d.status, d.duplicate], [422, { kind: "user", id: "ravi@example.com" }]);
  account("acc@example.com"); assert.equal((await POST("lead", { ...ravi, email: "acc@example.com" })).duplicate.kind, "user");
  const l = await add({ email: "" }); d = await POST("lead", { name: "Same page", link: "https://www.example.com/ravi/" }); assert.deepEqual(d.duplicate, { kind: "lead", id: l.id });
});
test("we give the words back and never send them", async () => {
  const l = await add(); assert.equal((await POST("lead-draft", { id: l.id })).status, 422, "your name first"); await POST("owner", { name: "Alex Doe" }); const d = await POST("lead-draft", { id: l.id }); assert.match(d.text, /I am Alex\.[^]*\n\nAlex Doe$/); assert.match(d.text, /^Hi Ravi,[\s\S]*a talk[\s\S]*you write about work diaries/); assert.match(d.mailto, /^mailto:ravi@example\.com\?subject=/); assert.ok(!d.text.includes("{"));
  const n = await add({ name: "No Mail", email: "", link: "https://example.com/other" }); assert.equal((await POST("lead-draft", { id: n.id, subject: "Hi", body: "To {first}" })).mailto, "");
  const m = await POST("lead-mark", { id: l.id, how: "linkedin" }); assert.deepEqual([m.lead.stage, m.lead.history.at(-1).what], ["contacted", "Wrote on LinkedIn"]); assert.equal((await POST("lead-mark", { id: l.id, how: "pigeon" })).status, 400);
  assert.equal(mails.length, 0, "not one email went out");
});
test("do not contact is for good, by address and by page, even after the lead is deleted", async () => {
  const l = await add(); assert.equal((await POST("lead", { id: l.id, stage: "dnc" })).status, 200);
  assert.equal((await POST("lead", { id: l.id, stage: "found" })).status, 422); for (const [r, b] of [["lead-draft", {}], ["lead-mark", { how: "email" }]]) assert.equal((await POST(r, { id: l.id, ...b })).status, 422);
  await POST("lead-remove", { id: l.id }); assert.ok(![...tables[LIST].values()].some((r) => JSON.stringify(r).includes("ravi")), "only a scramble stays");
  assert.equal((await POST("lead", { ...ravi, link: "" })).status, 422); assert.equal((await POST("lead", { ...ravi, email: "" })).status, 422);
  person("ravi@example.com"); const d = await POST("person-email", { email: "ravi@example.com", subject: "Hello", body: "Hello there", personal: true }); assert.deepEqual([d.status, mails.length], [422, 0]);
});
test("a journey does not reach them either: they leave the list", async () => {
  put(LIST, { email: "#lead#deadbeef", name: "Ravi", mail: "ravi@example.com", stage: "found", createdAt: ago(1), updatedAt: ago(1) }); person("ravi@example.com");
  assert.equal((await POST("lead", { id: "deadbeef", stage: "dnc" })).status, 200); assert.equal(list("ravi@example.com").status, "unsubscribed");
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
