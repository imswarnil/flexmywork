// Feature usage: one metric line per successful call, one count per person per day, and nothing personal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { rows, fakeTable, jwks, ADA, BOB, bob, caller, measured } from "./fake.mjs";

const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub) });
const call = caller(handler);

test("a successful call writes one line CloudWatch can read, with the route and nothing else", async () => {
  const lines = await measured(async () => {
    assert.equal((await call("POST", "/api/entry", { text: "Private words about Acme", tags: ["secret-tag"] })).status, 200);
    assert.equal((await call("GET", "/api/me")).status, 200);
  });
  assert.equal(lines.length, 4);
  const [activeLine, first, entry, me] = lines;
  assert.deepEqual([first.Step, first.FirstStep, Object.keys(first).sort()], ["entry", 1, ["FirstStep", "Step", "_aws"]]);
  assert.deepEqual(activeLine._aws.CloudWatchMetrics, [{ Namespace: "Flexmywork/App", Dimensions: [[]], Metrics: [{ Name: "ActivePeople", Unit: "Count" }] }]);
  assert.deepEqual(Object.keys(activeLine).sort(), ["ActivePeople", "_aws"]);
  assert.deepEqual(entry._aws.CloudWatchMetrics, [{ Namespace: "Flexmywork/App", Dimensions: [["Route"]], Metrics: [{ Name: "Calls", Unit: "Count" }] }]);
  assert.deepEqual([entry.Route, entry.Calls, me.Route, me.Calls, Object.keys(entry).sort()], ["POST entry", 1, "GET me", 1, ["Calls", "Route", "_aws"]]);
  assert.ok(Math.abs(entry._aws.Timestamp - Date.now()) < 5000);
  const all = JSON.stringify(lines);
  for (const leak of [ADA, "Private", "Acme", "secret-tag", "USER#"]) assert.ok(!all.includes(leak), leak);
});

test("a first step is counted once in a person's life, and coming back on another day is the next one", async () => {
  const steps = async (run) => (await measured(run)).filter((l) => l.Step).map((l) => l.Step), write = () => call("POST", "/api/entry", { text: "One more line" });
  assert.deepEqual(await steps(write), [], "the first was counted above");
  const { firstStep } = await import(`../src/usage.mjs?again=${Date.now()}`);   // its memory is empty, the rows are not
  assert.deepEqual(await steps(() => firstStep(fakeTable(ADA), ADA, "entry")), [], "the same day");
  rows.get(`USER#${ADA}|FIRST#entry`).day = "2026-01-01";
  const later = await import(`../src/usage.mjs?later=${Date.now()}`);
  assert.deepEqual(await steps(async () => { for (let i = 0; i < 3; i++) await later.firstStep(fakeTable(ADA), ADA, "entry"); }), ["again"]);
  assert.deepEqual(await steps(async () => { for (const r of ["job", "job", "profile", "constructor"]) await later.firstStep(fakeTable(ADA), ADA, r); }), ["job"]);
});

test("a person is counted once a day, and a call that fails is not counted at all", async () => {
  const lines = await measured(async () => {
    await call("GET", "/api/me");
    await call("GET", "/api/entries");
    assert.equal((await call("POST", "/api/entry", { text: "" })).status, 422);
    assert.equal((await call("GET", "/api/nothing")).status, 400);
    assert.equal((await call("GET", "/api/me", null, null)).status, 401);
    await call("GET", "/api/me", null, bob);
  });
  assert.deepEqual(lines.map((l) => l.Route || "ActivePeople"), ["GET me", "GET entries", "ActivePeople", "GET me"], "Ada was already counted today; Bob is new");
  const day = new Date().toISOString().slice(0, 10);
  for (const sub of [ADA, BOB]) {
    const row = rows.get(`USER#${sub}|COUNT#${day}`);
    assert.ok(row.seen === 1 && row.expiresAt > Date.now() / 1000, "known by a row of their own that deletes itself");
  }
});

test("a function that has just started does not count the same person twice", async () => {
  const { active } = await import(`../src/usage.mjs?fresh=${Date.now()}`);   // a second copy: its memory is empty, the row is not
  const lines = await measured(() => active(fakeTable(ADA), ADA));
  assert.deepEqual(lines, []);
});

test("the newer routes are counted the same way, by route and nothing else", async () => {
  const lines = await measured(async () => {
    assert.equal((await call("POST", "/api/folder", { name: "Private folder name" })).status, 200);
    assert.equal((await call("GET", "/api/plan")).status, 200);
    assert.equal((await call("GET", "/api/notifications")).status, 200);
    assert.equal((await call("POST", "/api/watch", { company: "Secret Dream Co", titles: ["Staff Engineer"] })).status, 200);
    assert.equal((await call("POST", "/api/watch-check", { id: "nope" })).status, 400);
  });
  assert.deepEqual(lines.map((l) => l.Route), ["POST folder", "GET plan", "GET notifications", "POST watch"], "a call that fails is not counted");
  assert.ok(!JSON.stringify(lines).includes("Private") && !JSON.stringify(lines).includes("Secret") && !JSON.stringify(lines).includes(ADA));
});
