// The website: a handle given once, a page that holds only what was chosen, and a public read that can
// reach nothing but that page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { LIMITS } from "../src/limits.mjs";
import { RESERVED } from "../src/check.mjs";
import { handleKey } from "../src/scope.mjs";
import { rows, asked, fakeTable, fakePublic, jwks, ADA, BOB, bob, rowsOf, caller, logged, measured } from "./fake.mjs";

console.log = () => {};
let broken = false;   // makes the handle row unwritable, to see what happens to a page that cannot be made again
const tableFor = async (sub) => {
  const db = fakeTable(sub);
  return { send: (cmd) => { if (broken && cmd.constructor.name === "PutCommand" && String(cmd.input.Item?.pk).startsWith("HANDLE#") && cmd.input.Item.published) throw Object.assign(new Error("x"), { name: "Throttled" }); return db.send(cmd); } };
};
const call = caller(makeHandler({ jwks, embed: async () => null, tableFor, publicTable: fakePublic }));
const page = async (handle) => call("GET", "/api/public", null, null, { handle });
const NONE = "20200101T000000000Z-000000000000";

let open, secret, hub, vault, side, shipped, hidden, quiet;
test("a person who never saved a site has sensible choices and a preview", async () => {
  await call("POST", "/api/me", { name: "Ada L.", headline: "Engineer at Acme Freight", place: "Pune", about: "I build things.\nWrite to ada@example.com or ada.l+work@mail.example.org.", links: ["https://example.com/ada", "mailto:ada@example.com", "ada@example.com", "tel:+15550100", "javascript:alert(1)", "data:text/html,<script>x</script>", "github.com/ada-example", "https://x.example/\"onmouseover=\"x"] });
  open = (await call("POST", "/api/company", { name: "Northwind Labs", role: "Senior Engineer", start: "2022-01", place: "Pune", industry: "Payments" })).company;
  secret = (await call("POST", "/api/company", { name: "Acme Freight", role: "Engineer", start: "2019-03", end: "2021-12", confidential: true, alias: "a global freight firm" })).company;
  hub = (await call("POST", "/api/project", { name: "Settlement job", companyId: open.id, about: "Nightly settlement.", tech: ["Go"], links: ["https://example.com/hub"] })).project;
  vault = (await call("POST", "/api/project", { name: "Vault Tracker", companyId: secret.id, about: "Tracking for Acme Freight carriers.", links: ["https://acme.example.com/vault"] })).project;
  side = (await call("POST", "/api/project", { name: "Bird feeder cam", about: "Counts birds." })).project;
  await call("POST", "/api/skill", { name: "Go", level: "advanced" });
  shipped = (await call("POST", "/api/entry", { text: "Rebuilt the settlement job. Ask me at ada@example.com.", projectId: hub.id, tags: ["speed"], skills: ["Go"], links: ["https://example.com/pr/1"] })).entry;
  hidden = (await call("POST", "/api/entry", { text: "Salary talk with my manager.", private: true })).entry;
  quiet = (await call("POST", "/api/entry", { text: "Shipped Vault Tracker v2 for Acme Freight.", projectId: vault.id })).entry;
  const got = await call("GET", "/api/site");
  assert.equal(got.status, 200);
  assert.deepEqual([got.site.handle, got.site.published, got.site.theme, got.site.sections.experience, got.site.sections.log], ["", false, "paper", { show: true, items: "all" }, { show: false, items: [] }]);
  assert.deepEqual(got.themes, ["paper", "ink", "mono", "serif", "bold", "grid", "side", "poster"]);
  assert.deepEqual([got.preview.name, got.preview.experience.length, got.preview.entries], ["Ada L.", 2, []]);
  assert.equal((await call("POST", "/api/site-publish", { published: true })).status, 422, "no handle yet");
});

test("a handle is 3 to 30 plain characters, not a reserved word, and is given once", async () => {
  for (const bad of ["ab", "a".repeat(31), "-ada", "ada-", "a--da", "ada lovelace", "ada_l", "ädä", "ada.l", 5, null]) assert.equal((await call("POST", "/api/site", { handle: bad })).status, 422, String(bad));
  for (const word of ["admin", "API", "support", "flexmywork", "www", "login"]) assert.match((await call("POST", "/api/site", { handle: word })).error, /not available/);
  assert.ok(RESERVED.size > 60);
  const mine = await call("POST", "/api/site", { handle: "  Ada-L ", theme: "ink" });
  assert.deepEqual([mine.status, mine.site.handle, mine.site.theme, mine.site.published], [200, "ada-l", "ink", false]);
  assert.deepEqual(rows.get("HANDLE#ada-l|SITE"), { pk: "HANDLE#ada-l", sk: "SITE", sub: ADA, published: false }, "held, with no page in it");
  const theirs = await call("POST", "/api/site", { handle: "ada-l" }, bob);
  assert.deepEqual([theirs.status, theirs.error], [422, "That handle is not available."]);
  assert.equal(rows.get("HANDLE#ada-l|SITE").sub, ADA);
  assert.equal(rowsOf(BOB, "SITE").length, 0, "nothing was saved for Bob");
  assert.equal((await call("POST", "/api/site", { handle: "ada-l" })).status, 200, "the holder may send it again");
  assert.equal((await call("POST", "/api/site", { theme: "neon" })).status, 422);
  assert.equal((await call("POST", "/api/site", {})).status, 400);
  assert.throws(() => handleKey("USER#x"));
  assert.throws(() => handleKey("../admin"));
});

test("nothing is public until it is published", async () => {
  for (const handle of ["ada-l", "nobody-here", "admin", "", "USER#x", "a".repeat(40), undefined]) {
    const out = await page(handle);
    assert.deepEqual([out.status, out.error], [400, "There is no page here."], String(handle));
  }
});

test("the published page holds only what was chosen, and never what is private or confidential", async () => {
  const saved = await call("POST", "/api/site", { sections: { log: { show: true, items: [shipped.id, hidden.id, quiet.id, NONE] }, skills: { show: true, items: ["0000000000000000"] } } });
  assert.deepEqual(saved.site.sections.log.items, [shipped.id, hidden.id, quiet.id], "an id that is not theirs is dropped");
  assert.deepEqual(saved.site.sections.skills.items, []);
  await call("POST", "/api/site", { sections: { skills: { show: true, items: "all" } } });
  const out = await call("POST", "/api/site-publish", { published: true });
  assert.deepEqual([out.status, out.site.published, out.site.publishedAt.length], [200, true, 24]);
  const got = await page("ADA-L");
  assert.equal(got.status, 200);
  const p = got.page;
  assert.deepEqual(Object.keys(p).sort(), ["about", "accent", "certificates", "contact", "education", "entries", "experience", "find", "font", "handle", "headline", "links", "name", "order", "place", "projects", "publishedAt", "skills", "theme"]);
  assert.deepEqual([p.handle, p.theme, p.name, p.place], ["ada-l", "ink", "Ada L.", "Pune"]);
  assert.equal(p.headline, "Engineer at a global freight firm", "a confidential name is replaced inside text too");
  assert.deepEqual(p.links, ["https://example.com/ada", "github.com/ada-example"], "web addresses only: no mailto, no email address, no phone, no script, nothing with a quote in it");
  assert.equal(p.about, "I build things.\nWrite to or .");
  assert.deepEqual(p.experience.map((c) => [c.company, c.role, c.start, c.projects.map((x) => x.name)]), [["Northwind Labs", "Senior Engineer", "2022-01", ["Settlement job"]], ["a global freight firm", "Engineer", "2019-03", ["a project at a global freight firm"]]]);
  assert.deepEqual(p.experience[1].projects[0], { name: "a project at a global freight firm", about: "Tracking for a global freight firm carriers.", tech: [], links: [] });
  assert.deepEqual(p.projects, [{ name: "Bird feeder cam", about: "Counts birds.", tech: [], links: [], slug: "bird-feeder-cam" }]);
  assert.deepEqual(p.skills, [{ name: "Go", level: "advanced", icon: "go" }]);
  assert.deepEqual(p.entries, [{ date: shipped.date, text: "Rebuilt the settlement job. Ask me at .", kind: "shipped", tags: ["speed"], skills: ["Go"], project: "Settlement job" }], "the private one and the confidential one are not there");
  for (const leak of ["Acme", "Vault", "Salary", "@", ADA, "USER#", shipped.id, open.id, "example.com/pr", '"sub"', "mailto", "5550100", "javascript", "onmouseover", "data:"]) assert.ok(!got.text.includes(leak), leak);
  assert.deepEqual(out.preview, p, "the preview is the page");
  const res = await makeHandler({ jwks, tableFor, publicTable: fakePublic })({ requestContext: { http: { method: "GET" } }, headers: {}, rawPath: "/api/public", queryStringParameters: { handle: "ada-l" } });
  assert.equal(res.headers["cache-control"], `public, max-age=${LIMITS.publicCacheSeconds}`);
});

test("the public read uses no person's sign-in and can reach nothing but a handle's row", async () => {
  asked.length = 0;
  const lines = await measured(async () => { await page("ada-l"); await page("nobody-here"); });
  assert.deepEqual(asked, [{ sub: null, name: "GetCommand", pk: "HANDLE#ada-l", table: "flexmywork-app" }, { sub: null, name: "GetCommand", pk: "HANDLE#nobody-here", table: "flexmywork-app" }]);
  assert.deepEqual(lines.map((l) => l.Route), ["GET public"], "counted as a route, and no person is counted");
  await assert.rejects(fakePublic().send({ constructor: { name: "GetCommand" }, input: { TableName: "flexmywork-app", Key: { pk: `USER#${ADA}`, sk: "PROFILE" } } }), { name: "AccessDeniedException" });
  // and a person's sign-in cannot read a handle's row, only put and delete it
  await assert.rejects(fakeTable(BOB).send({ constructor: { name: "GetCommand" }, input: { TableName: "flexmywork-app", Key: { pk: "HANDLE#ada-l", sk: "SITE" } } }), { name: "AccessDeniedException" });
  assert.equal((await call("POST", "/api/public", { handle: "ada-l" }, null)).status, 401, "only GET is public");
});

test("the page follows what it was made from: private and confidential take effect at once", async () => {
  await call("POST", "/api/entry", { id: shipped.id, private: true });
  assert.deepEqual((await page("ada-l")).page.entries, [], "made private: gone from the page in the same call");
  await call("POST", "/api/entry", { id: shipped.id, private: false, text: "Rebuilt the settlement job at Northwind Labs." });
  assert.equal((await page("ada-l")).page.entries[0].text, "Rebuilt the settlement job at Northwind Labs.");
  await call("POST", "/api/company", { id: open.id, confidential: true });
  const p = (await page("ada-l")).page;
  assert.deepEqual([p.experience[0].company, p.entries, p.experience[0].projects[0].name], ["a confidential company", [], "a project at a confidential company"]);
  assert.ok(!JSON.stringify(p).includes("Northwind"));
  await call("POST", "/api/company", { id: open.id, confidential: false });
  await call("POST", "/api/me", { name: "Ada Lovelace" });
  assert.equal((await page("ada-l")).page.name, "Ada Lovelace");
  await call("POST", "/api/entry-remove", { id: shipped.id });
  assert.deepEqual((await page("ada-l")).page.entries, []);
  const before = rows.get("HANDLE#ada-l|SITE").publishedAt;
  await call("POST", "/api/entry", { text: "A new entry that is not on the page." });
  assert.equal(rows.get("HANDLE#ada-l|SITE").publishedAt, before, "an entry that is not on the page changes nothing");
});

test("a page that cannot be made again is taken down, not left as it was", async () => {
  broken = true;
  let lines;
  try { lines = await logged(async () => { assert.equal((await call("POST", "/api/me", { headline: "Engineer" })).status, 200, "the save itself still works"); }); } finally { broken = false; }
  assert.deepEqual(lines, ["site refresh error Throttled"]);
  assert.equal((await page("ada-l")).status, 400);
  assert.equal((await call("GET", "/api/site")).site.published, false);
  assert.equal((await call("POST", "/api/site-publish", { published: true })).status, 200);
  assert.equal((await page("ada-l")).page.headline, "Engineer");
});

test("sections can be hidden, and unpublishing takes the page down but keeps the handle", async () => {
  await call("POST", "/api/site", { sections: { about: { show: false }, links: { show: false }, experience: { show: true, items: [secret.id] }, projects: { show: true, items: [side.id, hub.id] }, skills: { show: false } } });
  const p = (await page("ada-l")).page;
  assert.deepEqual([p.about, p.links, p.skills, p.experience.map((c) => c.company), p.projects.map((x) => x.name)], ["", [], [], ["a global freight firm"], ["Bird feeder cam", "Settlement job"]]);
  for (const bad of [{ sections: { log: { show: true, items: "all" } } }, { sections: { log: { show: true, items: Array.from({ length: LIMITS.siteEntries + 1 }, (_, n) => `20200101T0000000${String(n).padStart(2, "0")}Z-000000000000`) } } },
    { sections: { experience: { show: "yes" } } }, { sections: { projects: { items: ["PROFILE"] } } }, { sections: "all" }, { sections: { about: 1 } }]) {
    assert.equal((await call("POST", "/api/site", bad)).status, 422, JSON.stringify(bad).slice(0, 50));
  }
  const down = await call("POST", "/api/site-publish", { published: false });
  assert.deepEqual([down.site.published, down.site.handle, down.site.publishedAt], [false, "ada-l", ""]);
  assert.equal((await page("ada-l")).status, 400);
  assert.deepEqual(rows.get("HANDLE#ada-l|SITE"), { pk: "HANDLE#ada-l", sk: "SITE", sub: ADA, published: false }, "the page itself is gone from the row");
  assert.equal((await call("POST", "/api/site", { handle: "ada-l" }, bob)).status, 422, "still held");
  assert.equal((await call("POST", "/api/site-publish", { published: "yes" })).status, 422);
});

test("changing the handle frees the old one; removing the account frees it and takes the page down", async () => {
  await call("POST", "/api/site-publish", { published: true });
  const moved = await call("POST", "/api/site", { handle: "ada-lovelace" });
  assert.deepEqual([moved.site.handle, moved.site.published], ["ada-lovelace", true]);
  assert.equal(rows.has("HANDLE#ada-l|SITE"), false);
  assert.deepEqual([(await page("ada-l")).status, (await page("ada-lovelace")).page.handle], [400, "ada-lovelace"]);
  assert.equal((await call("POST", "/api/site", { handle: "ada-l" }, bob)).site.handle, "ada-l", "Bob may take the one Ada gave up");
  assert.equal((await call("POST", "/api/site", { handle: "ada-lovelace" }, bob)).status, 422);
  assert.equal((await call("GET", "/api/site", null, bob)).site.handle, "ada-l", "a refused change changes nothing");
  const gone = await call("POST", "/api/site", { handle: "" }, bob);
  assert.deepEqual([gone.site.handle, gone.site.published, rows.has("HANDLE#ada-l|SITE")], ["", false, false]);
  assert.equal((await call("GET", "/api/export")).site.handle, "ada-lovelace");
  const out = await call("POST", "/api/account-remove", { confirm: "delete my account" });
  assert.equal(out.done, true);
  assert.equal([...rows.keys()].filter((k) => k.startsWith("HANDLE#")).length, 0);
  assert.equal((await page("ada-lovelace")).status, 400);
});

test("too many public reads in a minute are turned away", async () => {
  const max = LIMITS.publicPerMinute; LIMITS.publicPerMinute = 0;
  try { assert.equal((await page("someone")).status, 429); } finally { LIMITS.publicPerMinute = max; }
});
