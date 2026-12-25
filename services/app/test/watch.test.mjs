// Dream roles: the openings read from a careers page, how they are scored, and what a check remembers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { Refused } from "../src/check.mjs";
import { makeHandler } from "../src/handler.mjs";
import { openings, fit } from "../src/careers.mjs";
import { rows, fakeTable, jwks, ADA, BOB, bob, AWS_KEY, rowsOf, caller, logged } from "./fake.mjs";

console.log = () => {};
const PAGE = `<!doctype html><html><head><title>Careers at Northwind</title>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"JobPosting","title":"Data Engineer","url":"https://northwind.example.com/jobs/77"},
 {"@type":"ItemList","itemListElement":[{"@type":"ListItem","item":{"@type":"JobPosting","title":"Office Manager","url":"http://169.254.169.254/latest"}}]}]}</script>
<script>var jobs = [{title: "Hidden Script Engineer"}]; document.write('<a href="/jobs/1">Script Engineer</a>');</script></head><body>
<nav><a href="/careers">Careers</a><a href="/jobs/engineering">Engineering Manager jobs</a></nav>
<main><h1>Open roles</h1>
<ul>
 <li><a href="/jobs/101?utm=x#apply"><h3>Senior Backend Engineer</h3><span>Pune</span><span>Full-time</span></a></li>
 <li><a href="https://boards.greenhouse.io/northwind/jobs/555"><div class="t">Staff Engineer, Payments</div><div class="l">Remote</div></a></li>
 <li><a href="/jobs/103">Product <b>Designer</b></a></li>
 <li><a href="https://evil.example.org/jobs/9">Security Engineer</a></li>
 <li><a href="http://northwind.example.com/jobs/104">QA Analyst</a></li>
 <li><a href="https://northwind.example.com:8443/jobs/105">Support Specialist</a></li>
 <li><a href="/jobs/106">Senior Backend Engineer</a></li>
 <li><a href="/about">About us</a></li>
 <li><a href="/blog/how-we-work">How we work at Northwind every day of the week</a></li>
 <li><a href="/jobs/all">View all jobs</a></li>
 <li><a href="/openings/ops-7">Operations, Night Shift</a></li>
 <li><a href="javascript:alert(1)">Growth Marketer</a></li>
</ul></main>
<footer><a href="/jobs/200">Footer Engineer</a></footer></body></html>`;

test("openings are read from links and JSON-LD, and a link is only ever one we would show", () => {
  const found = openings(PAGE, "https://northwind.example.com/careers");
  assert.deepEqual(found, [
    { title: "Data Engineer", url: "https://northwind.example.com/jobs/77" },
    { title: "Office Manager", url: "" },                                                   // a private address is never kept
    { title: "Senior Backend Engineer", url: "https://northwind.example.com/jobs/101?utm=x" },   // the heading inside the link is the title; once
    { title: "Staff Engineer, Payments", url: "https://boards.greenhouse.io/northwind/jobs/555" },   // a known applicant system
    { title: "Product Designer", url: "https://northwind.example.com/jobs/103" },
    { title: "Security Engineer", url: "" },                                                // another site: the title, no link
    { title: "QA Analyst", url: "" },                                                       // not https
    { title: "Support Specialist", url: "" },                                               // a port
    { title: "Operations, Night Shift", url: "https://northwind.example.com/openings/ops-7" },   // a role by where its link goes
  ]);
  for (const html of ["", "<p>No jobs", "<a>", "<a href=''>Engineer", "<script type='application/ld+json'>{not json</script>", "<a href='/x'>" + "Engineer ".repeat(5000) + "</a>", "<div id='app'></div><script src='/app.js'></script>"]) {
    assert.ok(openings(html, "https://example.com/careers").length <= 1, html.slice(0, 30));
  }
  assert.deepEqual(openings("<div id='root'></div><script src='/bundle.js'></script>", "https://example.com/careers"), [], "a page drawn by scripts is empty");
  assert.deepEqual(openings('<a href="/jobs/1">Engineer</a>', "https://jobs.example.co.in/x").map((o) => o.url), ["https://jobs.example.co.in/jobs/1"]);
  assert.deepEqual(openings('<a href="https://www.example.co.in/jobs/1">Engineer</a><a href="https://other.co.in/jobs/2">Designer</a>', "https://jobs.example.co.in/x").map((o) => o.url), ["https://www.example.co.in/jobs/1", ""]);
});

test("the score is the share of a wanted title found, plus a little for each keyword", () => {
  assert.deepEqual(fit("Senior Backend Engineer", ["Backend Engineer"], []), { score: 100, match: true, matched: ["backend", "engineer"] });
  assert.deepEqual(fit("Senior Frontend Engineer", ["Backend Engineer", "Staff Engineer"], ["remote"]), { score: 50, match: true, matched: ["engineer"] });
  assert.deepEqual(fit("Product Designer", ["Backend Engineer"], ["payments"]), { score: 0, match: false, matched: [] });
  assert.deepEqual(fit("Staff Engineer, Payments", ["Engineering Manager"], ["payments", "Remote"]), { score: 10, match: false, matched: ["payments"] });
  assert.deepEqual(fit("Head of Design", ["Head of Design"], []).score, 100, "small words are not counted");
  assert.deepEqual(fit("Anything At All", [], []), { score: 0, match: true, matched: [] }, "nothing wanted: every opening fits");
  assert.equal(fit("Engineer", ["Engineer"], ["a", "b", "c", "engineer"].map(String)).score, 100, "never above 100");
});

let fetched = [], next = PAGE;
const fetchPage = async (url) => { fetched.push(url); if (next instanceof Error) throw next; return { url, html: next }; };
const call = caller(makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), fetchPage }));
const NONE = "20200101T000000000Z-000000000000";
let watch;

test("a watch is a company, wanted titles, and a public https careers page", async () => {
  const made = await call("POST", "/api/watch", { company: " Northwind  Labs ", url: "https://northwind.example.com/careers#open", titles: ["Backend Engineer", "backend engineer", "Staff Engineer"], keywords: ["payments"], findings: [{ title: "Injected" }], owner: BOB });
  assert.equal(made.status, 200);
  watch = made.watch;
  assert.deepEqual([watch.company, watch.url, watch.titles, watch.keywords, watch.findings, watch.lastChecked, watch.lastResult], ["Northwind Labs", "https://northwind.example.com/careers", ["Backend Engineer", "Staff Engineer"], ["payments"], [], "", ""]);
  const dream = (await call("POST", "/api/watch", { company: "Harbor Health", titles: ["Design Lead"] })).watch;
  assert.equal(dream.url, "", "a dream role needs no link");
  for (const bad of [{}, { company: " " }, { company: "A", url: "http://example.com/careers" }, { company: "A", url: "https://127.0.0.1/careers" }, { company: "A", url: "https://localhost/careers" }, { company: "A", url: "https://example.com:8443/c" },
    { company: "A", url: "https://user:pw@example.com/c" }, { company: "A", url: "careers" }, { company: "A", titles: "Engineer" }, { company: "A", titles: Array.from({ length: LIMITS.watchTitles + 1 }, (_, n) => `t${n}`) },
    { company: "A", keywords: ["x".repeat(LIMITS.watchKeyword + 1)] }, { company: `A ${AWS_KEY}` }, { company: "A", keywords: [AWS_KEY] }]) {
    assert.equal((await call("POST", "/api/watch", bad)).status, 422, JSON.stringify(bad).slice(0, 50));
  }
  assert.equal((await call("POST", "/api/watch", { id: NONE, company: "Ghost" })).status, 400);
  assert.equal((await call("POST", "/api/watch", { id: watch.id, company: "Stolen" }, bob)).status, 400);
  const list = await call("GET", "/api/watches");
  assert.deepEqual([list.watches.map((w) => w.company), list.checksLeft], [["Harbor Health", "Northwind Labs"], LIMITS.watchChecksPerDay]);
  assert.deepEqual((await call("GET", "/api/watches", null, bob)).watches, []);
  assert.deepEqual([(await call("POST", "/api/watch-check", { id: dream.id })).error, fetched.length], ["Add the careers page link first.", 0]);
  assert.equal((await call("POST", "/api/watch-check", { id: watch.id }, bob)).status, 400, "Bob cannot check Ada's watch");
  assert.equal((await call("POST", "/api/watch-check", { id: "PROFILE" })).status, 400);
});

test("a check reads the one page, scores what it lists, and says what is new", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-20T10:00:00Z") });
  const out = await call("POST", "/api/watch-check", { id: watch.id });
  assert.equal(out.status, 200);
  assert.deepEqual(fetched, ["https://northwind.example.com/careers"], "one page, and no link on it is followed");
  assert.deepEqual([out.result, out.found, out.matches, out.message], ["ok", 9, 4, "9 openings listed, 4 match what you want, 4 of them new."]);
  assert.deepEqual(out.fresh.map((f) => [f.title, f.score, f.matched, f.firstSeen]), [["Senior Backend Engineer", 100, ["backend", "engineer"], "2026-12-20"], ["Staff Engineer, Payments", 100, ["staff", "engineer", "payments"], "2026-12-20"],
    ["Data Engineer", 50, ["engineer"], "2026-12-20"], ["Security Engineer", 50, ["engineer"], "2026-12-20"]]);
  assert.deepEqual([out.watch.findings.length, out.watch.findings[0].title, out.watch.findings.at(-1).match, out.watch.lastResult, out.watch.lastChecked], [9, "Senior Backend Engineer", false, "ok", "2026-12-20T10:00:00.000Z"]);
  const notes = await call("GET", "/api/notifications");
  assert.deepEqual(notes.notifications.map((n) => [n.kind, n.title, n.body, n.screen, n.ref, n.read]), [["match", "4 new openings at Northwind Labs", "Senior Backend Engineer, Staff Engineer, Payments, Data Engineer", "jobs", watch.id, false]]);

  t.mock.timers.tick(3 * 86400000);
  next = PAGE.replace("Product <b>Designer</b>", "Backend Engineer II").replace('<li><a href="https://evil.example.org/jobs/9">Security Engineer</a></li>', "");
  const again = await call("POST", "/api/watch-check", { id: watch.id });
  assert.deepEqual([again.found, again.matches, again.fresh.map((f) => [f.title, f.firstSeen]), again.message], [8, 4, [["Backend Engineer II", "2026-12-23"]], "8 openings listed, 4 match what you want, 1 of them new."]);
  const kept = again.watch.findings.find((f) => f.title === "Senior Backend Engineer");
  assert.deepEqual([kept.firstSeen, kept.lastSeen, again.watch.findings.some((f) => f.title === "Security Engineer")], ["2026-12-20", "2026-12-23", false], "the first day is kept; one no longer listed is dropped");
  assert.equal((await call("GET", "/api/notifications")).unread, 2);

  const same = await call("POST", "/api/watch-check", { id: watch.id });
  assert.deepEqual([same.fresh, (await call("GET", "/api/notifications")).unread], [[], 2], "nothing new: no notification");

  const edited = (await call("POST", "/api/watch", { id: watch.id, titles: ["Product Designer"], keywords: [] })).watch;
  assert.deepEqual([edited.findings.filter((f) => f.match).length, edited.findings.length], [0, 8], "what is wanted changed: the kept findings are scored again");
  assert.deepEqual((await call("POST", "/api/watch", { id: watch.id, url: "https://northwind.example.com/jobs" })).watch.findings, [], "another page: the findings start over");
});

test("a page with no openings is said plainly and changes nothing kept; failures and the daily cap", async () => {
  await call("POST", "/api/watch", { id: watch.id, titles: ["Engineer"] });
  next = PAGE;
  await call("POST", "/api/watch-check", { id: watch.id });
  next = "<html><body><div id='root'></div><script src='/app.js'></script></body></html>";
  const empty = await call("POST", "/api/watch-check", { id: watch.id });
  assert.deepEqual([empty.status, empty.result, empty.found, empty.fresh, /draw their list with scripts/.test(empty.message), empty.watch.findings.length, empty.watch.lastResult], [200, "empty", 0, [], true, 9, "empty"]);
  next = new Refused("That page did not answer. Paste the job text instead.");
  const down = await call("POST", "/api/watch-check", { id: watch.id });
  assert.deepEqual([down.status, down.error], [422, "That page did not answer."]);
  next = Object.assign(new Error("secret page text"), { name: "Boom" });
  const lines = await logged(async () => { assert.equal((await call("POST", "/api/watch-check", { id: watch.id })).status, 500); });
  assert.deepEqual(lines, ["app error watch-check Boom"], "the log holds the route and the error's name only");
  next = PAGE;
  const used = rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`).checks;
  for (let n = used; n < LIMITS.watchChecksPerDay; n++) assert.equal((await call("POST", "/api/watch-check", { id: watch.id })).status, 200);
  const over = await call("POST", "/api/watch-check", { id: watch.id });
  assert.deepEqual([over.status, /10 checks today/.test(over.error), (await call("GET", "/api/watches")).checksLeft], [429, true, 0]);
  assert.equal((await call("POST", "/api/watch-remove", { id: watch.id })).status, 200);
  assert.equal(rowsOf(ADA, "WATCH#").length, 1);
  assert.equal(rowsOf(BOB, "WATCH#").length + rowsOf(BOB, "NOTE#").length, 0);
});
