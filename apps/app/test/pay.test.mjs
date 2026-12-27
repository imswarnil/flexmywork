// Pay: sums by the year, what a source counts, where a number falls, and no figure where none was published.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { yearly, readAmount, familyFor, figuresFor, mineFor, spotOf, saySpot, levelOf, meets, stepsOf, percent, money } from "../src/data/pay-math.ts";

const data = JSON.parse(readFileSync(new URL("../../../packages/shared/pay-data.json", import.meta.url), "utf8"));
const pack = (o) => ({ currency: "USD", per: "year", fixed: 120000, bonus: 10000, stock: 20000, other: null, ...o });

test("a year is counted by what the source counts, and only the fixed pay is by the month", () => {
  assert.deepEqual(["fixed", "cash", "total"].map((c) => yearly(pack(), c)), [120000, 130000, 150000]);
  assert.equal(yearly(pack({ fixed: 10000, per: "month" })), 150000);
});
test("amounts as people type them", () => {
  assert.deepEqual(["12,00,000", "19.5 lakh", "19.5 LPA", "₹12L", "120k", "1.2 crore", "$95,500", ""].map(readAmount), [1200000, 1950000, 1950000, 1200000, 120000, 12000000, 95500, null]);
  for (const bad of ["about 12", "12-15", "-5", "ten"]) assert.ok(Number.isNaN(readAmount(bad)), bad);
});
test("the nearest role, by whole words, or none", () => {
  const f = (t) => familyFor(t, data.families);
  assert.deepEqual([f("Senior Software Engineer"), f("Android Developer"), f("Registered Nurse"), f("Chief Happiness Officer")], ["software", "mobile", "nurse", ""]);
  assert.notEqual(f("Audiosmith"), "mobile");
});
test("figures: the closest first, a wide group is said to be wide, and none where nothing was published", () => {
  const us = figuresFor(data, { family: "software", country: "US" });
  assert.deepEqual([us[0].mid, us[0].source.covers, us[0].currency], [135980, "fixed", "USD"]);
  const uk = figuresFor(data, { family: "software", country: "GB", region: "London" });
  assert.match(uk[0].place, /London/); assert.equal(uk[0].q1, undefined);
  const india = figuresFor(data, { family: "nurse", country: "IN" });
  assert.ok(india.length === 1 && india[0].wide && india[0].unit === "month" && india[0].avg);
  assert.deepEqual([figuresFor(data, { family: "nurse", country: "PT" }), figuresFor(data, { family: "software", country: "KE" }), figuresFor(data, { family: "", country: "US" })], [[], [], []]);
  assert.equal(figuresFor(data, { family: "software", country: "CA" }).find((x) => x.hourly).mid, 104000);
});
test("where a number falls, with nothing converted", () => {
  const [us] = figuresFor(data, { family: "software", country: "US" });
  assert.equal(mineFor(us, pack({ currency: "INR" })), null);
  assert.deepEqual([100000, 120000, 135980, 150000, 200000].map((n) => spotOf(us, n)), ["below", "lower", "at-mid", "upper", "above"]);
  assert.deepEqual([100000, 120000, 200000].map((n) => levelOf(us, n)), ["Below", "Around", "Above"]);
  assert.match(saySpot(us, 100000), /^Your fixed pay is below the lower quarter mark/);
});
test("a posting meets the target only in the same currency", () => {
  const s = (o) => ({ currency: "EUR", per: "year", low: 60000, high: 75000, quote: "", ...o });
  assert.deepEqual([meets(s(), 60000, "EUR"), meets(s(), 70000, "EUR"), meets(s(), 80000, "EUR"), meets(s({ currency: "$" }), 1, "USD"), meets(s({ per: "month", low: 6000, high: 7000 }), 70000, "EUR")], ["all", "part", "none", "unsure", "all"]);
});
test("history: a rise only between two in the same currency", () => {
  const p = (id, since, o) => ({ id, since, role: "", company: "", ...pack({ bonus: null, stock: null, ...o }) });
  const steps = stepsOf([p("c", "2026-01-01", { fixed: 150000 }), p("a", "2020-01-01", { fixed: 500000, currency: "INR" }), p("b", "2024-01-01", {})], "USD");
  assert.deepEqual(steps.map((s) => [s.id, s.raise]), [["b", null], ["c", 25]]);
  assert.equal(percent(0, 10), null);
  assert.match(money(1912345, "INR"), /19,12,345/);
});
test("every row names a known source, country and role, and its marks go up", () => {
  for (const r of data.rows) {
    assert.ok(data.sources[r.s]?.url && data.countries[r.c] && (r.d || data.families.some((f) => f.id === r.f)));
    const m = [r.p10, r.q1, r.mid, r.q3, r.p90].filter((x) => x !== undefined);
    assert.ok((m.length || r.avg) && m.every((x, i) => !i || x >= m[i - 1]), JSON.stringify(r));
  }
});
