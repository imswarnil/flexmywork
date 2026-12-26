import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ago, GET, hooks, LIST, list, POST, put, quiet, reset } from "./fake.mjs";
beforeEach(reset);
const card = (id, o = {}) => ({ id, title: `Card ${id}`, note: "A note", kind: "plan", state: "planned", release: "", ...o });
const site = () => JSON.parse(list("#content").board), seed = (...cards) => POST("content", { roadmap: cards, changelog: [] }), all = async () => (await GET("content")).board;
const day = (n) => ago(n).slice(0, 10);

test("a board saved long ago reads well, and one-card routes wait for a first save", async () => {
  assert.equal((await GET("content")).board, null); assert.equal((await POST("card", { title: "New thing" })).status, 422);
  put(LIST, { email: "#content", board: JSON.stringify({ roadmap: [card("old", { state: "later" })], changelog: [{ id: "v1", date: "2026-12-01", title: "First", points: ["It is live"] }] }), updatedAt: ago(1) });
  const b = await all(); assert.deepEqual([b.roadmap[0].status, b.roadmap[0].public, b.changelog[0].status], ["idea", true, "published"]);
  assert.equal((await POST("card", { id: "old", priority: "high" })).status, 200); assert.equal((await all()).roadmap[0].state, "later");
});
test("the site is given only what is public, and none of the private parts", async () => {
  const d = await seed(card("open", { priority: "high", x: 10, y: 20, details: "More", tags: ["app"], due: "2027-02-01" }), card("secret", { public: false }), card("ship", { status: "done" }));
  assert.equal(d.status, 200, d.text); assert.equal(d.board.roadmap.length, 3);
  assert.deepEqual(site().roadmap.map((c) => c.id), ["open"]); assert.ok(!["x", "y", "priority", "public"].some((k) => k in site().roadmap[0])); assert.equal(site().roadmap[0].details, "More");
  assert.deepEqual(site().changelog.map((e) => e.fromCard), ["ship"]); assert.ok(!list("#content").board.includes("secret"));
});
test("an older page that sends only the old fields does not wipe the new ones", async () => {
  await seed(card("a", { priority: "low", tags: ["x"], details: "Long words", x: 5, y: 6, status: "testing", state: "building", public: false }));
  await seed(card("a", { title: "Renamed", state: "building" })); const c = (await all()).roadmap[0];
  assert.deepEqual([c.title, c.priority, c.tags, c.details, c.x, c.status, c.public], ["Renamed", "low", ["x"], "Long words", 5, "testing", false]);
  await seed(card("a", { state: "planned" })); assert.equal((await all()).roadmap[0].status, "planned", "moving the column moves the status");
});
test("done makes one changelog entry, once, and undo takes it back", async () => {
  await seed(card("bug-1", { kind: "fix", details: "It **works** now", status: "building", state: "building" }));
  const d = await POST("card-done", { id: "bug-1" }); assert.deepEqual([d.made, d.entry.tags, d.entry.title, d.card.status], [true, ["fixed"], "Card bug-1", "done"]);
  assert.equal((await POST("card-done", { id: "bug-1" })).made, false); await POST("card", { id: "bug-1", status: "done" }); await POST("content", await all()); assert.equal(site().changelog.length, 1); assert.equal(site().roadmap.length, 0);
  const u = await POST("card-undo", { id: "bug-1" }); assert.deepEqual([u.entryIs, u.card.status, site().changelog.length, site().roadmap.length], ["removed", "building", 0, 1]);
  assert.equal((await POST("card-undo", { id: "bug-1" })).status, 400); assert.equal((await POST("card-done", { id: "nope" })).status, 400);
});
test("words you changed in the entry are kept when a card is taken back", async () => {
  await seed(card("a")); await POST("card-done", { id: "a" }); const b = await all(); b.changelog[0].title = "My own title"; await POST("content", b);
  const u = await POST("card-undo", { id: "a" }); assert.deepEqual([u.entryIs, u.board.changelog[0].title, u.board.changelog[0].status, site().changelog.length], ["draft", "My own title", "draft", 0]);
  const draft = await POST("card-done", { id: "a", draft: true }); assert.deepEqual([draft.made, draft.entry.status, site().changelog.length], [true, "draft", 0]);
});
test("one card: add, change, delete, place", async () => {
  await seed(card("a"));
  const d = await POST("card", { title: "Dark mode!", type: "improvement", cover: "https://flexmywork.com/media/a.png", video: "https://youtu.be/aqz-KE-bpKQ", start: "2027-01-01", priority: "high" }); assert.deepEqual([d.card.id, d.card.kind, d.card.video, d.card.start], ["dark-mode", "plan", "https://www.youtube.com/watch?v=aqz-KE-bpKQ", "2027-01-01"]);
  assert.equal((await POST("card", { title: "Dark mode" })).card.id, "dark-mode-2");
  const odd = (await POST("card", { id: "a", cover: "https://bad.example/x.png", video: "javascript:alert(1)", start: "soon", x: 1e9 })).card; assert.deepEqual([odd.cover, odd.video, odd.start, odd.x], [undefined, undefined, undefined, 20000]);
  assert.equal((await POST("cards-place", { places: [{ id: "a", x: 12.4, y: 9 }, { id: "nope", x: 1, y: 1 }] })).placed, 1); assert.equal((await all()).roadmap[0].x, 12);
  assert.equal((await POST("card-remove", { id: "a" })).board.roadmap.length, 2);
  for (const [r, b] of [["card", { title: "" }], ["card", { id: "nope", title: "x" }], ["card-remove", { id: "nope" }], ["cards-place", { places: [] }]]) assert.equal((await POST(r, b)).status, 400);
});
test("someone else's save in between is not undone", async () => {
  await seed(card("a")); hooks.before = () => { hooks.before = null; list("#content").updatedAt = "2099-01-01T00:00:00.000Z"; };
  assert.equal((await POST("card", { id: "a", title: "Mine" })).status, 422); assert.equal((await all()).roadmap[0].title, "Card a");
});
test("the calendar holds cards, entries, posts and newsletters", async () => {
  await seed(card("a", { start: day(3), due: day(1) })); await POST("content", { ...(await all()), changelog: [{ id: "v1", date: day(2), title: "First", points: [] }] });
  put(LIST, { email: "#campaign#c1", subject: "News", state: "sent", sentAt: ago(4) }); put(LIST, { email: "#campaign#c2", subject: "Not yet", state: "draft" });
  const d = await GET(`calendar?from=${day(5)}&to=${day(0)}`); assert.deepEqual(d.items.map((i) => i.kind), ["newsletter", "start", "changelog", "due"]);
  assert.equal((await GET("calendar?from=2027-01-01&to=2026-01-01")).status, 400); assert.equal((await GET("calendar")).status, 200);
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
