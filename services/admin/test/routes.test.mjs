import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { calls, GET, handler, list, mails, POST, quiet, reset, strangers, hooks } from "./fake.mjs";
beforeEach(reset);
const GETS = ["people", "people-stats", "cases", "answers", "signals", "signals-journeys", "signals-funnel", "templates", "components", "journeys", "content", "calendar", "leads", "planning", "media", "wall", "support", "usage", "messages", "overview", "newsletter"];
const POSTS = ["person", "person-read", "person-email", "person-email-preview", "person-remove", "people-bulk", "case-read", "case-reply", "case-preview", "case-close", "case-reopen", "case-set", "answers", "template-save", "template-copy", "template-archive", "template-remove", "template-look", "template-try", "component-save", "component-remove", "component-look",
  "journey-save", "journey-switch", "journey-copy", "journey-remove", "journey-try", "journey-runs", "content", "card", "card-remove", "card-done", "card-undo", "cards-place", "media-set", "media-video", "media-video-remove", "upload", "lead", "lead-draft", "lead-mark", "lead-note", "lead-remove", "find", "issue", "issues-add", "issue-move", "issue-note", "issue-remove"];

test("no route opens without an owner or admin token made for the console", async () => {
  for (const [why, t] of Object.entries(strangers())) {
    for (const r of GETS) assert.equal((await GET(r, t)).status, 401, `${r}: ${why}`);
    for (const r of POSTS) assert.equal((await POST(r, { id: "x" }, t)).status, 401, `${r}: ${why}`);
  }
  assert.equal(calls.length, 0, "and no table was touched");
});
test("every page opens on an empty table, and every change refuses an empty request plainly", async () => {
  for (const r of GETS) { const d = await GET(r); assert.equal(d.status, 200, `${r}: ${d.text}`); assert.equal(d.ok, true); }
  for (const r of POSTS) { const d = await POST(r); assert.ok([200, 400, 422].includes(d.status), `${r} gave ${d.status}`); if (d.status !== 200) assert.match(d.error, /^[A-Z].+\.$/, r); }
  assert.equal(mails.length, 0);
});
test("the app's work log table is never asked for", async () => {
  for (const r of GETS) await GET(r);
  assert.ok(calls.every((c) => c.TableName !== "flexmywork-app"));
});
test("a table that is not there yet is left out of the usage page", async () => {
  assert.deepEqual((await GET("usage")).tables.map((t) => t.name), ["flexmywork-newsletter", "flexmywork-contact", "flexmywork-support", "flexmywork-signals"]);
  hooks.missing = ["flexmywork-signals"];
  const d = await GET("usage"); hooks.missing = null;
  assert.deepEqual(d.tables.map((t) => t.name), ["flexmywork-newsletter", "flexmywork-contact", "flexmywork-support"]);
  assert.equal(d.functions.at(-1).name, "flexmywork-billing");
});
test("the timer is known by its exact shape, and never comes from the web", async () => {
  const shape = { source: "flexmywork.schedule", job: "journeys" };
  assert.deepEqual(await handler(shape), { ok: true });
  assert.ok(list("#journeys").lastAt);
  reset();
  for (const e of [{ ...shape, more: 1 }, { source: "flexmywork.schedule" }, { source: "aws.events", job: "journeys" }, { ...shape, requestContext: { http: { method: "POST" } } }, { ...shape, headers: {} }]) assert.equal((await handler(e)).statusCode, 401);
  assert.equal((await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/journeys", headers: {}, body: JSON.stringify(shape) })).statusCode, 401);
  assert.equal(list("#journeys"), undefined);
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
