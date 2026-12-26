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
  assert.deepEqual(site().changelog, [], "a finished card waits until there is a release for it"); assert.ok(!list("#content").board.includes("secret"));
});
test("an older page that sends only the old fields does not wipe the new ones", async () => {
  await seed(card("a", { priority: "low", tags: ["x"], details: "Long words", x: 5, y: 6, status: "testing", state: "building", public: false }));
  await seed(card("a", { title: "Renamed", state: "building" })); const c = (await all()).roadmap[0];
  assert.deepEqual([c.title, c.priority, c.tags, c.details, c.x, c.status, c.public], ["Renamed", "low", ["x"], "Long words", 5, "testing", false]);
  await seed(card("a", { state: "planned" })); assert.equal((await all()).roadmap[0].status, "planned", "moving the column moves the status");
});
const rel = (id, o = {}) => ({ id, title: `Release ${id}`, date: "2027-02-01", status: "draft", ...o });
const release = async (...changelog) => POST("content", { ...(await all()), changelog });
test("a release is made first, cards go in it, and the site gets it once it is published, with what is done", async () => {
  await seed(card("a", { kind: "fix", video: "https://youtu.be/aqz-KE-bpKQ" }), card("b"), card("c", { release: "Some day" }));
  await release(rel("feb", { title: "February", version: "1.1", video: "https://youtu.be/aqz-KE-bpKQ", items: [{ title: "A small fix", note: "By hand", tag: "fixed" }] }), rel("mar", { date: "2027-03-01" }));
  assert.equal((await POST("card", { id: "a", releaseId: "feb" })).status, 200); await POST("card", { id: "b", releaseId: "feb" });
  let b = await all(), feb = b.changelog.find((e) => e.id === "feb");
  assert.deepEqual(feb.items.map((i) => [i.card, i.title, i.tag]), [[undefined, "A small fix", "fixed"], ["a", "Card a", "fixed"], ["b", "Card b", "new"]]);
  assert.deepEqual(b.roadmap.map((c) => [c.logId, c.release]), [["feb", "February"], ["feb", "February"], [undefined, "Some day"]], "the roadmap says which release a card is in");
  assert.equal(feb.video, undefined, "a release has no video of its own"); assert.match(feb.items[1].video, /youtube/); assert.deepEqual(site().changelog, []);
  await POST("card-done", { id: "a" }); b = await all(); await release(...b.changelog.map((e) => (e.id === "feb" ? { ...e, status: "published" } : e)));
  const out = site().changelog[0]; assert.deepEqual([site().changelog.length, out.items.map((i) => i.title), out.tags, out.version], [1, ["A small fix", "Card a"], ["fixed"], "1.1"]);
  assert.ok(!list("#content").board.includes("Card b\",\"note\":\"A note\",\"tag") && !("card" in out.items[1]), "what is not done is not said");
  await POST("card-done", { id: "b" }); assert.deepEqual(site().changelog[0].items.map((i) => i.title), ["A small fix", "Card a", "Card b"], "done later: it joins by itself");
});
test("a finished card joins the next planned release by itself, and can be moved or taken out", async () => {
  await seed(card("a"), card("b")); await release(rel("late", { date: "2027-05-01" }), rel("soon"));
  const d = await POST("card-done", { id: "a" }); assert.deepEqual([d.made, d.entry.id, d.card.status], [true, "soon", "done"]); assert.equal((await POST("card-done", { id: "a" })).made, false);
  await POST("card", { id: "a", releaseId: "late" }); assert.deepEqual((await all()).changelog.map((e) => [e.id, e.items.length]), [["late", 1], ["soon", 0]], "in one release at most");
  const u = await POST("card-undo", { id: "a" }); assert.deepEqual([u.card.status, u.entry.id], ["planned", "late"]);
  await POST("card", { id: "a", releaseId: "" }); const c = (await all()).roadmap[0]; assert.deepEqual([c.logId, c.release], [undefined, ""]);
  assert.equal((await POST("card", { id: "a", releaseId: "nope" })).status, 400); assert.equal((await POST("card-undo", { id: "a" })).status, 400); assert.equal((await POST("card-done", { id: "nope" })).status, 400);
});
test("a finished card you take out of a release stays out, and keeps your words for when", async () => {
  await seed(card("a")); await release(rel("r")); await POST("card-done", { id: "a" }); assert.equal((await all()).changelog[0].items.length, 1);
  await release({ ...(await all()).changelog[0], items: [] }); assert.equal((await all()).changelog[0].items.length, 0, "the next save does not put it back");
  await POST("card", { id: "a", releaseId: "r" }); await POST("card", { id: "a", releaseId: "", release: "Some day" }); const b = await all();
  assert.deepEqual([b.changelog[0].items.length, b.roadmap[0].release, b.roadmap[0].logId, b.roadmap[0].status], [0, "Some day", undefined, "done"]);
});
test("an entry from before there were releases becomes a release with its card in it", async () => {
  await seed(card("a", { status: "done" })); const r = list("#content"), b = JSON.parse(r.board); delete r.releases; delete r.drafts;
  r.board = JSON.stringify({ ...b, changelog: [{ id: "a", date: "2026-12-26", title: "Card a", points: ["A note"], tags: ["new"], body: "A note", fromCard: "a" }, { id: "old", date: "2026-12-25", title: "Old", points: ["Kept"] }] });
  const log = (await all()).changelog; assert.deepEqual(log.map((e) => [e.id, e.points, e.items.map((i) => [i.card, i.title, i.note])]), [["a", [], [["a", "Card a", "A note"]]], ["old", ["Kept"], []]]);
  await POST("card", { id: "a", note: "New words" }); assert.equal(site().changelog[0].items[0].note, "New words");
});
test("an item follows its card until you write over it, and what is out stays when a card is deleted", async () => {
  await seed(card("a"), card("b")); await release(rel("r", { items: [{ id: "a", card: "a" , title: "x" }, { id: "b", card: "b", title: "My words", own: true }] }));
  await POST("card", { id: "a", title: "New name" }); await POST("card", { id: "b", title: "Other name" });
  assert.deepEqual((await all()).changelog[0].items.map((i) => i.title), ["New name", "My words"]);
  await POST("card-remove", { id: "a" }); assert.deepEqual((await all()).changelog[0].items.map((i) => i.id), ["b"], "from a planned release it goes");
  await POST("card-done", { id: "b" }); await release({ ...(await all()).changelog[0], status: "published" }); await POST("card-remove", { id: "b" });
  assert.deepEqual(site().changelog[0].items.map((i) => i.title), ["My words"]); assert.equal((await all()).changelog[0].items[0].card, undefined);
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
