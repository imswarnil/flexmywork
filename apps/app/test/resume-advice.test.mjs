// The writing advice, the strength of a resume and the match with a job, by plain rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { adviseLine, adviseAll, strength, matchJob, termsOf, speaksOf, docText } from "../src/data/resume-advice.ts";

const ids = (t, a) => adviseLine(t, a).map((x) => x.id);
const line = (id, text, from) => ({ id, text, ...(from && { from }) });
const job = (id, org, bullets, more = {}) => ({ id, title: "Engineer", org, place: "", start: "2020", end: "2022", bullets, ...more });
const doc = (sections, header = {}) => ({ header: { name: "Asha Rao", title: "Engineer", contact: [line("c", "asha@example.com")], ...header }, sections });
const sec = (id, kind, more) => ({ id, kind, title: kind, text: "", items: [], bullets: [], column: "main", ...more });

test("a line: weak openings, tense, length, result, and only needless words are ever taken out", () => {
  assert.deepEqual(ids("Cut the nightly report from four hours to 20 minutes"), []);
  assert.deepEqual(ids("Responsible for the billing system"), ["weak", "result"]);
  assert.deepEqual(ids("Building the tracker used by 40 depots"), ["ing"]);
  assert.deepEqual(ids("Maintain the stock app used by nine kitchens", { ended: true }), ["tense"]);
  assert.deepEqual(ids("Maintain the stock app used by nine kitchens"), []);
  assert.deepEqual(ids("Fixed bugs"), ["short"]);
  assert.ok(ids(`Built ${"one more thing and ".repeat(9)} 3 others`).includes("long"));
  assert.equal(adviseLine("I built the tracker for 40 depots")[0].fix, "Built the tracker for 40 depots");
  assert.equal(adviseLine("Successfully launched the shop in 3 countries").find((a) => a.id === "vague").fix, "Launched the shop in 3 countries");
  assert.deepEqual(adviseLine(""), []);
});

test("the same opening word on three lines is said on each of them", () => {
  const d = doc([sec("s", "experience", { items: [job("i", "Northwind", [line("a", "Built 3 apps"), line("b", "Built 4 tools"), line("d", "Built 5 sites"), line("e", "Sold 6 of them")])] })]);
  const all = adviseAll(d);
  assert.ok(all.get("a").some((x) => x.id === "repeat") && !all.get("e").some((x) => x.id === "repeat"));
});

test("strength: an empty resume is a start, a good one is strong, and each point says where", () => {
  const bad = strength({ header: { name: "", title: "", contact: [] }, sections: [] });
  assert.ok(bad.score < 45 && bad.label === "A start", String(bad.score));
  const good = doc([
    sec("a", "summary", { text: "Backend engineer who likes slow queries and clear handovers, eight years in logistics and health, now looking for a platform team." }),
    sec("b", "experience", { items: [job("i", "Northwind", [line("1", "Cut the report from four hours to 20 minutes"), line("2", "Built signed webhooks used by 40 customers"), line("3", "Moved 80 services with no downtime")])] }),
    sec("c", "skills", { bullets: ["Go", "SQL", "React", "AWS", "Docker"].map((t, n) => line(`k${n}`, t)) }),
  ]);
  const s = strength(good);
  assert.deepEqual([s.score, s.label, s.checks.filter((c) => !c.ok)], [100, "Strong", []]);
  good.sections[1].items[0].bullets.push(line("4", "Responsible for the rota"));
  const less = strength(good, 3), verbs = less.checks.find((c) => c.id === "verbs");
  assert.deepEqual([verbs.ok, verbs.at], [false, [{ sec: "b", item: "i", line: "4" }]]);
  assert.equal(less.checks.find((c) => c.id === "pages").ok, false);
});

test("a job: what is covered, what the log could support, what is missing", () => {
  const d = doc([sec("b", "experience", { items: [job("i", "Northwind", [line("1", "Moved the PostgreSQL database with no downtime", { id: "used", date: "" })])] })]);
  const entries = [{ id: "e1", text: "Set up Kafka for the order events", tags: [], skills: [], kind: "shipped", date: "" }, { id: "used", text: "Kafka and Postgres", tags: [], skills: [], kind: "shipped", date: "" }];
  const m = matchJob({ text: "We use PostgreSQL, Kafka and Terraform. You will run migrations. Docker is a plus.", asks: ["Code review"] }, d, entries, ["Docker"]);
  assert.deepEqual(m.covered.map((t) => t.term), ["PostgreSQL"]);
  assert.deepEqual(m.support.map((t) => [t.term, t.entries.map((e) => e.id), t.known]), [["Kafka", ["e1"], false], ["Docker", [], true]]);
  assert.deepEqual(m.missing.map((t) => t.term), ["Code review", "Terraform"]);
  assert.equal(m.percent, 20);
  const tagged = matchJob({ text: "You will look after webhooks and on-call." }, d, [{ id: "e2", text: "Signed webhooks for the tracking API", tags: ["webhooks"], skills: [], kind: "shipped", date: "" }], ["On-call and incidents"]);
  assert.deepEqual(tagged.support.map((t) => [t.term, t.entries.length, t.known]), [["On-call", 0, true], ["webhooks", 1, false]]);
  assert.ok(speaksOf("Reviewed code every day", "Code reviews") && !speaksOf("Django", "Go") && speaksOf("Go, SQL", "Go"));
  assert.ok(termsOf("Payments payments payments and ledgers", []).some((t) => t.term === "payments" && !t.asked));
  assert.ok(!docText({ ...d, sections: d.sections.map((s) => ({ ...s, hidden: true })) }).includes("PostgreSQL"), "what is hidden does not count");
});
