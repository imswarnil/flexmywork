import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ago, calls, CONTACT, GET, person, POST, put, quiet, reset } from "./fake.mjs";
import { near } from "../src/find.mjs";
import { ACTIONS_TESTED } from "./activity-routes.mjs";
beforeEach(async () => { reset(); await POST("answers", { answers: [] }); });   // any change makes the search read again
const find = (q) => POST("find", { q }), names = (d, kind) => d.results.filter((r) => !kind || r.kind === kind).map((r) => r.title);
test("one wrong letter: missing, extra, changed or swapped", () => {
  for (const [a, b] of [["roadmap", "roadmpa"], ["resume", "resme"], ["resume", "ressume"], ["resume", "resome"], ["same", "same"]]) assert.ok(near(a, b), a + b);
  for (const [a, b] of [["resume", "rsm"], ["cat", "dog"], ["roadmap", "raodmpa"]]) assert.ok(!near(a, b), a + b);
});
test("the best match comes first, a slip is forgiven, and every word must fit", async () => {
  person("maya@example.com", { name: "Maya Iyer", plan: "premium", country: "IN", tags: new Set(["beta"]) }); person("asha@example.com", { name: "Asha Maya", country: "US" }); person("ravi@example.com", { name: "Ravi", tags: new Set(["maya-friend"]) });
  let d = await find("maya"); assert.deepEqual(names(d, "user"), ["Maya Iyer", "Asha Maya", "Ravi"]); assert.equal(d.results[0].section, "users");
  assert.deepEqual(names(await find("mayya iyer"), "user"), ["Maya Iyer"]); assert.deepEqual(names(await find("maya zzz")), []);
  assert.deepEqual(names(await find("is:premium"), "user"), ["Maya Iyer"]); assert.deepEqual(names(await find("country:in maya")), ["Maya Iyer"]); assert.deepEqual(names(await find("tag:beta")), ["Maya Iyer"]);
  d = await find("is:odd maya"); assert.deepEqual([d.unknown, d.results.length > 0], [["is:odd"], true]); assert.deepEqual((await find("is:premium country:IN")).filters, [{ key: "is", value: "premium" }, { key: "country", value: "IN" }]);
  assert.equal((await find("m")).status, 400); assert.deepEqual(names(await find("constructor:x")), []);
});
test("cases by number, state and words, never by address", async () => {
  put(CONTACT, { id: "m1", number: 12, createdAt: ago(1), email: "cy@hidden.example", name: "Cy", status: "new", message: "Dark mode please" }); put(CONTACT, { id: "m2", number: 13, createdAt: ago(2), email: "di@hidden.example", name: "Di", status: "closed", message: "Thanks" });
  assert.deepEqual((await find("#12")).results.map((r) => r.id), ["m1"]); assert.deepEqual((await find("case:open")).results.map((r) => r.id), ["m1"]); assert.deepEqual((await find("case:closed")).results.map((r) => r.id), ["m2"]);
  const d = await find("hidden.example"); assert.equal(d.results.length, 0); assert.ok(!(await find("case:open")).text.includes("hidden"));
});
test("every kind is found, and help says where to go", async () => {
  await POST("content", { roadmap: [{ id: "zebra-card", title: "Zebra card" }], changelog: [{ id: "zebra-log", title: "Zebra log", date: "2026-12-01", points: [] }] });
  await POST("campaign", { subject: "Zebra news", heading: "x", body: "Words here", topic: "product" }); await POST("template-save", { name: "Zebra template", kind: "newsletter", subject: "x", body: "x" });
  await POST("journey-save", { name: "Zebra journey", trigger: { type: "joined" }, steps: [] }); await POST("lead", { name: "Zebra Lead" }); await POST("media-video", { url: "https://youtu.be/aqz-KE-bpKQ", title: "Zebra film" });
  put(CONTACT, { id: "m1", createdAt: ago(1), email: "a@example.com", name: "Zebra", status: "new", message: "x" }); person("z@example.com", { wall: "1", noteAt: ago(1), message: "Zebra note", name: "Zebra Person" });
  await POST("answers", { answers: [] }); const d = await find("zebra"), kinds = d.results.map((r) => r.kind);
  for (const k of ["user", "case", "newsletter", "template", "journey", "roadmap", "changelog", "lead", "media", "note"]) assert.ok(kinds.includes(k), k);
  assert.ok(d.results.every((r) => r.id && r.section && r.title)); assert.deepEqual((await find("in:lead zebra")).results.map((r) => r.kind), ["lead"]);
  assert.deepEqual((await find("aws bill")).results.filter((r) => r.kind === "help").map((r) => r.section), ["costs"]);
});
test("typing does not read the tables once per letter; a change makes it look again", async () => {
  person("maya@example.com", { name: "Maya" }); await find("ma"); const from = calls.length; await find("may"); await find("maya"); assert.equal(calls.length, from);
  await POST("lead", { name: "Maya Two" }); assert.ok(names(await find("maya")).includes("Maya Two"));
});

// ---- The activity log: one fixed line for each new change ----
test("each change that worked gets a line of fixed words, and none of what was typed", async () => {
  const { forget } = await import("../src/activity.mjs"); forget();
  person("maya@example.com", { name: "Maya" }); put(CONTACT, { id: "m1", number: 1, createdAt: ago(1), email: "maya@example.com", name: "Maya", status: "new", message: "Hi" });
  const seen = await ACTIONS_TESTED(POST), d = await GET("activity");
  for (const s of seen) assert.ok(d.items.some((i) => i.action === s), s);
  assert.ok(!/maya|@|Secretword/i.test(d.text)); assert.ok(d.items.every((i) => i.kind !== "site"));
  const before = d.items.length; for (const [r, b] of [["find", { q: "maya" }], ["person-read", { email: "maya@example.com" }], ["case-read", { id: "m1" }], ["journey-try", { id: "ready-first-tip" }], ["template-look", { id: "first-tip" }], ["site-rebuild", {}]]) await POST(r, b); assert.equal((await GET("activity")).items.length, before, "a look leaves no line");
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
