// The project board from our side: nothing is on it without our yes, and a yes is to the card that was looked at.
import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { GET, LIST, POST, PROJECTS, account, get, hooks, list, person, put, quiet, reset, strangers, tables } from "./fake.mjs";
import { weekBefore, weekOf } from "../../app/src/boost-rules.mjs";

const ID = "0123456789abcdef", AT = "2026-12-27T10:00:00.000Z";
const CARD = { name: "Tidy Shelf", line: "Keeps a small library in order.", link: "https://tidyshelf.example.com/", icon: "book-open", tech: ["React"], handle: "" };
const waiting = (o = {}) => put(PROJECTS, { pk: "CHECK", sk: ID, id: ID, owner: "sub-maya", state: "waiting", next: CARD, sentAt: AT, ...o });
const check = () => get(PROJECTS, "CHECK", ID), live = () => get(PROJECTS, "LIVE", ID);
const decide = (act, o = {}) => POST("project-decide", { id: ID, sentAt: AT, do: act, reason: "Not a project.", ...o });
beforeEach(reset); after(quiet(assert));

test("only the owner's group sees or decides", async () => {
  waiting();
  for (const [why, t] of Object.entries(strangers())) for (const r of [await GET("projects", t), await POST("project-decide", { id: ID, sentAt: AT, do: "approve" }, t)]) assert.equal(r.code, 401, why);
  assert.equal(live(), undefined);
});

test("yes puts up exactly what was sent in, once, and a second yes changes nothing", async () => {
  waiting();
  assert.equal((await decide("approve")).done, "live");
  assert.deepEqual({ ...live(), liveAt: "" }, { pk: "LIVE", sk: ID, id: ID, owner: "sub-maya", ...CARD, liveAt: "" });
  assert.deepEqual([check().state, check().shown, check().next], ["live", true, undefined]);
  const since = live().liveAt;
  assert.equal((await decide("approve")).done, "live");
  assert.equal(live().liveAt, since);
});

test("a card that was changed after we looked is not approved", async () => {
  waiting();
  hooks.before = (name) => { if (name === "Update") { hooks.before = null; waiting({ sentAt: "2026-12-27T10:05:00.000Z", next: { ...CARD, link: "https://bad.example.com" } }); } };
  const r = await decide("approve");
  assert.equal(r.code, 422); assert.match(r.error, /changed or taken back/); assert.equal(live(), undefined);
  assert.equal((await decide("approve")).code, 422, "and not with the old time either");
});

test("taken back by its owner in the very moment we said yes: it does not stay up", async () => {
  waiting();
  hooks.before = (name) => { if (name === "Put") { hooks.before = null; tables[PROJECTS].delete(`CHECK|${ID}`); } };
  assert.equal((await decide("approve")).code, 422);
  assert.equal(live(), undefined);
});

test("no needs a reason, and leaves the card we approved before", async () => {
  waiting();
  assert.equal((await decide("refuse", { reason: " " })).code, 422);
  await decide("approve");
  Object.assign(check(), { state: "waiting", next: { ...CARD, name: "Worse" }, sentAt: "2026-12-28T10:00:00.000Z" });
  assert.equal((await decide("refuse", { sentAt: "2026-12-28T10:00:00.000Z" })).done, "refused");
  assert.deepEqual([live().name, check().shown, check().reason, check().next], ["Tidy Shelf", true, "Not a project.", undefined]);
  assert.equal((await decide("approve", { sentAt: "2026-12-28T10:00:00.000Z" })).code, 422, "what was refused is not approved later");
});

test("a change that is approved keeps its first day", async () => {
  waiting(); await decide("approve"); live().liveAt = check().liveAt = "2026-12-01T00:00:00.000Z";
  Object.assign(check(), { state: "waiting", next: { ...CARD, name: "Better" }, sentAt: "2026-12-28T10:00:00.000Z" });
  await decide("approve", { sentAt: "2026-12-28T10:00:00.000Z" });
  assert.deepEqual([live().name, live().liveAt], ["Better", "2026-12-01T00:00:00.000Z"]);
});

test("hidden comes down at once", async () => {
  waiting(); await decide("approve");
  assert.equal((await decide("hide")).done, "hidden");
  assert.deepEqual([live(), check().state, check().shown], [undefined, "hidden", false]);
});

test("the page: what waits, who made it, what was paid; and what we cannot use is refused", async () => {
  waiting(); person("maya@example.com", { name: "Maya" }); account("maya@example.com");
  put(PROJECTS, { pk: `WEEK#${weekOf()}`, sk: "b1", project: ID, cents: 2500, at: AT, env: "test_mode", rev: 1 });
  put(PROJECTS, { pk: `WEEK#${weekBefore(weekOf())}`, sk: "b2", project: ID, cents: 700, at: "2026-12-20T10:00:00.000Z", env: "test_mode", rev: 1 });
  const d = await GET("projects");
  assert.deepEqual([d.ready, d.projects[0].email, d.projects[0].cents, d.projects[0].place, d.boosts.length, d.boosts[0].test], [true, "maya@example.com", 2500, 1, 2, true]);
  assert.ok(!d.text.includes("sub-maya"));
  assert.equal((await GET("overview")).needs.projects, 1);
  for (const body of [{ id: "x" }, { id: ID, do: "sell" }, { id: ID, do: "constructor" }, {}]) assert.equal((await POST("project-decide", { sentAt: AT, ...body })).code, 400);
  await decide("approve");
  assert.ok([...tables[LIST].values()].some((r) => r.action === "Put a project on the board"));
  assert.ok(![...tables[LIST].values()].some((r) => r.email.startsWith("#act#") && JSON.stringify(r).includes("Tidy")));
  assert.equal(list("maya@example.com").name, "Maya");
});

test("before the table is there the page says so, and the rest of the console works", async () => {
  hooks.missing = [PROJECTS];
  assert.equal((await GET("projects")).ready, false);
  assert.equal((await GET("overview")).needs.projects, 0);
});
