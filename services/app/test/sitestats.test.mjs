// What is counted on a published page: names from fixed lists and nothing about who came, with an end to how much one
// visitor can add. And the editor's draft: a public page stays as it is until it is published again.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { LIMITS } from "../src/limits.mjs";
import { forgetPages } from "../src/sitechat.mjs";
import { FROM, TOPICS, daysBefore, sourceOf, tidy, totals } from "../src/sitestats.mjs";
import { subjectOf } from "../src/siteask.mjs";
import { rows, sitechat, asked, fakeTable, fakePublic, jwks, ADA, bob, caller, logged } from "./fake.mjs";

process.env.SITECHAT_KEY = "a made-up key for the tests";
console.log = () => {};
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic });
const call = caller(handler);
let ip = "198.51.100.1", ua = "Mozilla/5.0 (Windows NT 10.0) Chrome/140";
const out = async (route, body) => {
  const res = await handler({ requestContext: { http: { method: "POST" } }, headers: { "x-fmw-ip": ip, "user-agent": ua }, rawPath: `/api/${route}`, body: JSON.stringify(body) });
  return { status: res.statusCode, text: res.body, ...JSON.parse(res.body) };
};
const seen = (more) => out("public-seen", { handle: "ada-l", ...more });
const stats = async (days = 30) => call("GET", "/api/site-stats", null, undefined, { days: String(days) });
const page = async () => (await call("GET", "/api/public", null, null, { handle: "ada-l" })).page;
const today = () => [...sitechat].find(([k]) => k.startsWith("DESK#") && k.includes("|DAY#"))?.[1];
let hub, vault;
beforeEach(() => { ip = `198.51.100.${Math.floor(Math.random() * 1e6)}`; forgetPages(); });

test("a page to count on", async () => {
  await call("POST", "/api/me", { name: "Ada Lovelace Example", headline: "Backend engineer", about: "I build things." });
  const secret = (await call("POST", "/api/company", { name: "Acme Freight", role: "Engineer", start: "2019-03", confidential: true })).company;
  hub = (await call("POST", "/api/project", { name: "Settlement job", about: "Nightly settlement.", tech: ["Go"] })).project;
  vault = (await call("POST", "/api/project", { name: "Vault Tracker", companyId: secret.id })).project;
  await call("POST", "/api/skill", { name: "Go" });
  await call("POST", "/api/site", { handle: "ada-l", sections: { cases: { show: true } }, chat: { ask: true, write: true } });
  await call("POST", "/api/site-publish", { published: true });
  assert.ok((await page()).projects.some((p) => p.slug === "settlement-job"));
  const res = await call("GET", "/api/public", null, null, { handle: "ada-l" });
  assert.ok(!res.text.includes(hub.id) && !("opens" in res), "which project an address is stays with us");
  assert.equal(today(), undefined, "reading the page counts nothing by itself: a robot reads too");
});

test("a visit and what was opened are counted as names, and nothing else is kept", async () => {
  asked.length = 0;
  assert.equal((await seen({ visit: true, from: "www.linkedin.com", did: ["saw:about"] })).text, '{"ok":true}');
  assert.ok(asked.every((a) => a.sub === null && /^(HANDLE|DESK|SEEN)#/.test(a.pk)), "nobody's rows are touched");
  await seen({ did: ["open:project", "project:settlement-job", "step:opened", "open:project", "project:vault-tracker", "open:password", "saw:<b>", "link:https://example.com/x", "__proto__:x", 7, null] });
  const row = today();
  assert.deepEqual(Object.keys(row).sort(), ["device#computer", "expiresAt", "from#linkedin", "marks", "open#project", "people", "pk", `project#${hub.id}`, "saw#about", "sk", "step#opened", "views"].sort());
  assert.equal(row["open#project"], 1, "a name is counted once in one call");
  assert.ok(!JSON.stringify([...sitechat.values()]).includes(ip) && !JSON.stringify([...sitechat.values()]).includes("Chrome"), "no address, no browser");
  assert.ok(row.expiresAt < Date.now() / 1000 + 397 * 86400);
  for (const [k, r] of sitechat) if (k.startsWith("SEEN#")) { assert.deepEqual(Object.keys(r).filter((x) => !["pk", "sk", "expiresAt"].includes(x)).filter((x) => !["visits", "did"].includes(x)), []); assert.ok(r.expiresAt < Date.now() / 1000 + 3 * 86400); }
});

test("the same visitor is one visitor, and can add only so much", async () => {
  const keep = { ...LIMITS };
  try {
    const was = (await stats()).now;
    await seen({ visit: true }); await seen({ visit: true });
    let now = (await stats()).now;
    assert.deepEqual([now.visits - was.visits, now.visitors - was.visitors], [2, 1]);
    LIMITS.visitsPerVisitor = 2;
    assert.equal((await seen({ visit: true })).text, '{"ok":true}', "the page is told nothing");
    assert.equal((await stats()).now.visits, now.visits);
    LIMITS.didPerVisitor = 1;
    await seen({ did: ["open:resume"] }); await seen({ did: ["open:resume"] });
    assert.equal((await stats()).now.open.resume, 1);
    ip = "198.51.100.250"; LIMITS.visitsPerPage = 0; LIMITS.marksPerPage = 0;
    await seen({ visit: true, did: ["open:link"] });
    now = (await stats()).now;
    assert.deepEqual([now.visits - was.visits, now.open.link], [2, undefined], "a page has an end to its day too");
  } finally { Object.assign(LIMITS, keep); }
});

test("robots, pages that are not there, and an odd body are not counted", async () => {
  const was = (await stats()).now.visits;
  const had = ua; ua = "Mozilla/5.0 (compatible; ExampleBot/1.0)";
  await seen({ visit: true }); ua = had;
  assert.equal((await out("public-seen", { handle: "nobody-here", visit: true })).status, 400);
  assert.equal((await out("public-seen", { handle: { a: 1 }, visit: true })).status, 200);
  assert.equal((await out("public-seen", { handle: "__proto__", visit: true })).status, 400);
  assert.equal((await seen({ visit: "yes", did: "open:link" })).status, 200);
  assert.equal((await stats()).now.visits, was);
});

test("where a visit came from is a name from a short list", () => {
  for (const [host, name] of [["www.linkedin.com", "linkedin"], ["lnkd.in", "linkedin"], ["mail.google.com", "email"], ["www.google.co.in", "google"], ["gemini.google.com", "assistant"], ["t.co", "x"], ["boards.greenhouse.io", "hiring"], ["intranet.example.com", "other"],
    ["", "direct"], ["flexmywork.com", "direct"], ["app.flexmywork.com", "direct"], ["notlinkedin.com", "other"], ["https://linkedin.com/in/x?token=1", "direct"], [{ a: 1 }, "direct"]]) assert.equal(sourceOf(host), name, String(host));
  assert.ok(FROM.length < 14);
  assert.deepEqual(tidy({ did: Array(100).fill("open:link").concat("open:resume") }), ["open#link"], "and a call has an end");
  assert.deepEqual(tidy({ did: ["project:a", "project:toString"] }, { a: "not an id" }), []);
});

test("questions are counted by what they are about, never kept as text when they were answered", async () => {
  await out("public-ask", { handle: "ada-l", q: "Tell me about the Settlement job", as: "recruiter" });
  await out("public-ask", { handle: "ada-l", q: "What has Ada built with Go, my secret plan marzipan?", as: "the king" });
  await out("public-ask", { handle: "ada-l", q: "What salary does she want?" });
  const now = (await stats()).now;
  assert.equal(now.askedProjects[hub.id] >= 1, true);
  assert.deepEqual([now.askedSkills, now.askers, now.topics.pay, now.unanswered >= 1], [{ Go: 1 }, { recruiter: 1 }, 1, true]);
  assert.ok(Object.keys(now.topics).every((t) => TOPICS.includes(t)));
  assert.ok(!JSON.stringify(today()).includes("marzipan"));
  assert.deepEqual(subjectOf({ skills: [{ name: "Go" }, { name: "React Native" }] }, {}, "Did you go there with react?").skills, []);
});

test("who wrote is said only if they want to, and shown to the person", async () => {
  const card = { handle: "ada-l", name: "Rae Recruiter", email: "rae@example.com", text: "A role for you." };
  assert.equal((await out("public-write", { ...card, as: "manager" })).status, 200);
  assert.equal((await out("public-write", { ...card, email: "b@example.com", as: "boss" })).status, 200);
  assert.deepEqual((await call("GET", "/api/talks")).talks.map((t) => t.as).sort(), ["", "manager"]);
  const now = (await stats()).now;
  assert.deepEqual([now.writers, now.talks], [{ manager: 1 }, 2]);
});

test("a period is set beside the one before it, and is only the person's own", async () => {
  const day = new Date().toISOString().slice(0, 10), pk = today().pk;
  const put = (n, more) => sitechat.set(`${pk}|DAY#${daysBefore(day, n)}`, { pk, sk: `DAY#${daysBefore(day, n)}`, expiresAt: Date.now() / 1000 + 9e6, ...more });
  put(3, { views: 5, people: 4 }); put(9, { views: 7, "from#google": 7 }); put(40, { views: 100 });
  const week = await stats(7), month = await stats(30), one = await stats(1);
  assert.deepEqual([week.span, week.before.visits, week.before.from, week.days.length], [7, 7, { google: 7 }, 2]);
  assert.equal(week.now.visits, one.now.visits + 5);
  assert.deepEqual([month.before.visits, (await stats("x")).span, month.since], [100, 30, daysBefore(day, 40)]);
  const his = await call("GET", "/api/site-stats", null, bob);
  assert.deepEqual([his.now.visits, his.days, his.since], [0, [], ""]);
  assert.equal((await call("GET", "/api/site-stats", null, null)).status, 401);
  assert.deepEqual(totals([{ views: 2, "step#opened": 9, "step#chatted": 5, "step#wrote": 7 }]).steps, { opened: 2, chatted: 2, wrote: 2 }, "a later step is never larger than the one before");
});

test("a draft waits: the public page changes when it is published, and only then", async () => {
  const before = await page();
  const saved = await call("POST", "/api/site", { theme: "ink", sections: { about: { show: false } }, chat: { ask: false }, draft: true });
  assert.deepEqual([saved.site.theme, saved.site.changed, saved.preview.about, saved.live.theme, saved.live.sections.about.show], ["ink", true, "", "paper", true]);
  assert.deepEqual([(await page()).theme, (await page()).about], [before.theme, before.about]);
  assert.equal((await out("public-ask", { handle: "ada-l", q: "Go" })).status, 200, "the chat too");
  assert.equal((await call("GET", "/api/site")).site.changed, true);
  // what is made private leaves the page at once, and the draft does not come with it
  await call("POST", "/api/company", { name: "Open Co", role: "Lead", start: "2022-01" });
  assert.deepEqual([(await page()).theme, (await page()).experience.length], ["paper", 2]);
  await call("POST", "/api/project", { id: hub.id, name: "Settlement engine" });
  assert.ok((await page()).projects.some((p) => p.name === "Settlement engine"));
  // a change made elsewhere (Projects, "on your page") goes out at once, by itself
  await call("POST", "/api/site", { sections: { projects: { show: true, items: [] } } });
  assert.deepEqual([(await page()).projects, (await page()).theme, (await call("GET", "/api/site")).site.theme], [[], "paper", "ink"]);
  // a new address takes the public page with it, as it is
  const moved = await call("POST", "/api/site", { handle: "ada-two", draft: true });
  assert.deepEqual([moved.site.handle, moved.site.changed], ["ada-two", true]);
  assert.equal((await call("GET", "/api/public", null, null, { handle: "ada-two" })).page.theme, "paper");
  await call("POST", "/api/site", { handle: "ada-l", draft: true });
  // put back by hand: nothing waits any more
  const back = await call("POST", "/api/site", { ...saved.live, sections: { ...saved.live.sections, projects: { show: true, items: [] } }, draft: true });
  assert.equal(back.site.changed, false);
  assert.ok(!("live" in rows.get(`USER#${ADA}|SITE`)));
  await call("POST", "/api/site", { theme: "ink", draft: true });
  const up = await call("POST", "/api/site-publish", { published: true });
  assert.deepEqual([up.site.changed, (await page()).theme], [false, "ink"]);
  await call("POST", "/api/site", { theme: "mono", draft: true });
  const down = await call("POST", "/api/site-publish", { published: false });
  assert.deepEqual([down.site.theme, down.site.changed, down.site.published], ["mono", false, false]);
  assert.equal((await call("POST", "/api/site", { theme: "serif", draft: true })).site.changed, false, "a page that is not up has no draft beside it");
});

test("a page's first copy shows what the preview showed", async () => {
  await call("POST", "/api/project", { name: "Bird feeder", about: "A camera." }, bob);
  const saved = await call("POST", "/api/site", { handle: "bob-b", draft: true }, bob);
  assert.ok(saved.preview.projects[0].slug);
  await call("POST", "/api/site-publish", { published: true }, bob);
  assert.ok((await call("GET", "/api/public", null, null, { handle: "bob-b" })).page.projects[0].slug);
});

test("an address can be looked up before it is taken, and only free or not is said", async () => {
  const look = (handle, who) => call("GET", "/api/site-handle", null, who, { handle });
  assert.equal((await look("ada-l")).free, true, "one's own");
  const his = await look("ada-l", bob);
  assert.deepEqual([his.free, his.handle, Object.keys(his).filter((k) => !["status", "text", "headers", "ok"].includes(k)).sort()], [false, "ada-l", ["free", "handle", "ideas"]]);
  assert.ok(!his.text.includes(ADA));
  for (const bad of ["admin", "a", "a--b", "../x"]) assert.equal((await look(bad)).free, false, bad);
  const ideas = (await look("")).ideas;
  assert.ok(ideas.length && ideas.length <= 3 && ideas[0] === "ada-example", String(ideas));
  const keep = LIMITS.handleChecks; LIMITS.handleChecks = 0;
  try { assert.equal((await look("x-y-z")).status, 429); } finally { LIMITS.handleChecks = keep; }
});

test("counting never logs who or what, and is off without the key", async () => {
  const lines = await logged(async () => { await seen({ visit: true, from: "www.linkedin.com" }); });
  assert.deepEqual(lines, []);
  const key = process.env.SITECHAT_KEY; delete process.env.SITECHAT_KEY;
  try { assert.equal((await seen({ visit: true })).status, 422); assert.equal((await stats()).on, false); } finally { process.env.SITECHAT_KEY = key; }
  void vault;
});
