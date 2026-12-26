import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { account, ago, calls, GET, person, put, quiet, reset, SIGNALS } from "./fake.mjs";
import { ACTION_NAMES, forgetDays } from "../src/signals.mjs";
import { ACTION_LABELS } from "../../api/src/signals.mjs";
beforeEach(() => { reset(); forgetDays(); });
const n = (days, sk, x) => put(SIGNALS, { pk: `DAY#${ago(days).slice(0, 10)}`, sk, n: x });

test("the names of actions are the ones the public side counts", () => assert.deepEqual(ACTION_NAMES, ACTION_LABELS));
test("visits as numbers, beside the days before, without one scan", async () => {
  assert.equal((await GET("signals?days=7")).ready, false); forgetDays();
  for (const [d, sk, x] of [[0, "visit#all", 5], [1, "visit#all", 3], [8, "visit#all", 4], [0, "view#/", 9], [0, "view#/blog", 2], [8, "view#/", 1], [0, "from#google", 4], [0, "country#IN", 6], [0, "country#ZZ", 1], [0, "region#IN/Kerala", 2], [0, "device#phone", 3], [0, "action#join_open", 2], [0, "enter#/", 5], [0, "exit#/blog", 1], [0, "hour#07", 5], [0, "step#/>/blog", 2]]) n(d, sk, x);
  const from = calls.length, d = await GET("signals?days=7");
  assert.deepEqual([d.ready, d.totals, d.before], [true, { visits: 8, views: 11, actions: 2 }, { visits: 4, views: 1, actions: 0 }]);
  assert.deepEqual(d.pages[0], { id: "/", name: "/", n: 9, before: 1 });
  assert.deepEqual([d.countries.map((c) => c.name), d.regions[0].name, d.devices[0].name, d.actions[0].name, d.hours[7], d.steps], [["India", "Not known"], "Kerala, India", "Phone", "Pressed Join", 5, [{ from: "/", to: "/blog", n: 2 }]]);
  assert.deepEqual([d.perDay.length, d.perDay.at(-1).visits, d.perDay.at(-2).before], [7, 5, 4]);
  const mine = calls.slice(from).filter((c) => c.TableName === SIGNALS), then = calls.length; assert.ok(mine.length === 14 && mine.every((c) => c.name === "Query"));
  await GET("signals?days=7"); assert.ok(calls.slice(then).filter((c) => c.TableName === SIGNALS).length <= 2, "days that are over are not read again");
});
test("recent visits are only of people we could link, who allowed it", async () => {
  const v = "a".repeat(22), step = (vid, days, visit) => put(SIGNALS, { pk: `V#${vid}`, sk: `${ago(days)}#aa11`, visit, type: "view", page: "/", secs: 5 });
  person("asha@example.com", { name: "Asha", visitors: new Set([v]) }); person("no@example.com");
  put(SIGNALS, { pk: `V#${v}`, sk: "ABOUT", country: "IN", device: "phone", from: "google" }); step(v, 1, "visit001"); step(v, 20, "visit000"); step("b".repeat(22), 1, "visit009");
  const d = await GET("signals-journeys?days=7");
  assert.deepEqual([d.linkedOnly, d.visits.length, d.visits[0].person, d.visits[0].from], [true, 1, { email: "asha@example.com", name: "Asha" }, "google"]);
  assert.ok(!d.text.includes(v)); assert.ok(calls.filter((c) => c.TableName === SIGNALS).every((c) => c.name === "Query"));
});
test("from a visit to an open app", async () => {
  n(0, "visit#all", 100); person("a@example.com", { createdAt: ago(2), consentAt: ago(2), accountAt: ago(1), accountId: "sub-a" }); person("b@example.com", { createdAt: ago(1), consentAt: ago(1) }); account("a@example.com", { created: new Date(ago(2)) });
  let d = await GET("signals-funnel?days=7"); assert.deepEqual(d.steps.map((s) => [s.id, s.n, s.share]), [["visit", 100, null], ["joined", 2, 0.02], ["account", 1, 0.5], ["opened", 1, 1]]);
  forgetDays(); n(0, "action#join_open", 10); d = await GET("signals-funnel?days=7"); assert.deepEqual(d.steps.map((s) => [s.id, s.n]).slice(0, 3), [["visit", 100], ["form", 10], ["joined", 2]]);
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
