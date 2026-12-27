// Projects put forward for the board: what may be on a card, who sees it when, who stands where, and what is counted.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADA, AWS_KEY, BOB, ada, bob, caller, fakeFiles, fakePublic, fakeTable, logged, rows, rowsOf } from "./fake.mjs";
import { jwks } from "./fake.mjs";
import { projects } from "./projects-table.mjs";
import { makeHandler } from "../src/handler.mjs";
import { forgetBoard } from "../src/projectboard.mjs";
import { BOOST, MARKS, centsOf, standing, weekBefore, weekEnds, weekOf } from "../src/boost-rules.mjs";
import { LIMITS } from "../src/limits.mjs";

process.env.SITECHAT_KEY ||= "a-key-for-tests";
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub, email) => fakeTable(sub, email), publicTable: fakePublic, signalsTable: fakePublic, filesFor: fakeFiles, mediaFor: () => null });
const call = caller(handler);
/** A stranger on the public page. */
const visit = async (method, route, body, { ip = "198.51.100.7", agent = "Mozilla/5.0 (Macintosh)" } = {}) => {
  const res = await handler({ requestContext: { http: { method } }, headers: { "x-fmw-ip": ip, "user-agent": agent }, rawPath: `/api/${route}`, body: body ? JSON.stringify(body) : undefined });
  return { status: res.statusCode, headers: res.headers, text: res.body, ...JSON.parse(res.body) };
};
const CARD = { name: "Tidy Shelf", line: "Keeps a small library in order.", link: "https://tidyshelf.example.com/", icon: "book-open", tech: ["React", "Postgres"] };
const project = async (name = "Tidy Shelf", t = ada, more = {}) => (await call("POST", "/api/project", { name, ...more }, t)).project.id;
const list = async (id, over = {}, t = ada) => call("POST", "/api/listing", { project: id, ...CARD, ...over }, t);
/** What the console does when we say yes, and what billing writes when a boost is paid. */
const approve = (id, at = new Date().toISOString()) => { const c = projects.get(`CHECK|${id}`); projects.set(`LIVE|${id}`, { pk: "LIVE", sk: id, id, owner: c.owner, ...c.next, liveAt: at }); Object.assign(c, { state: "live", shown: true }); delete c.next; forgetBoard(); };
const boost = (id, cents, { at = new Date().toISOString(), week = weekOf(), env = "live_mode", n = projects.size } = {}) => { projects.set(`WEEK#${week}|b${n}`, { pk: `WEEK#${week}`, sk: `b${n}`, project: id, cents, at, env, rev: 1 }); forgetBoard(); };
const counted = (id) => { const r = projects.get(`COUNT#${id}|${new Date().toISOString().slice(0, 10)}`) || {}; return [r.board || 0, r.app || 0, r.click || 0, r.maker || 0]; };
const board = async () => { forgetBoard(); return visit("GET", "public-projects"); };

beforeEach(() => { rows.clear(); projects.clear(); forgetBoard(); process.env.PROJECTS_KEY = "made-up-for-tests"; process.env.BILLING_ENVIRONMENT = "live_mode"; delete process.env.PROJECTS_SHOW_TEST; });

test("the numbers shown are the numbers enforced, and every picture has a drawing", () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../../../packages/shared/${f}`, import.meta.url), "utf8")), shown = read("boost.json");
  for (const c of ["usd", "inr"]) { assert.deepEqual([shown[c].min, shown[c].max], [BOOST[c].min, BOOST[c].max]); for (const s of shown[c].steps) assert.ok(centsOf(s, c.toUpperCase()) > 0); }
  assert.equal(shown.inrPerUsd, BOOST.inrPerUsd);
  assert.deepEqual(Object.keys(read("project-marks.json")).filter((k) => k !== "_about"), MARKS);
});

test("amounts: whole numbers between the smallest and the largest, rupees at the one rate", () => {
  assert.deepEqual([centsOf(2, "USD"), centsOf(500, "USD"), centsOf(99, "INR"), centsOf(45000, "INR")], [200, 50000, 110, 50000]);
  for (const [a, c] of [[1, "USD"], [501, "USD"], [2.5, "USD"], ["5", "USD"], [-5, "USD"], [NaN, "USD"], [Infinity, "USD"], [98, "INR"], [45001, "INR"], [5, "EUR"], [5, "usd"], [5, undefined]]) assert.equal(centsOf(a, c), 0, `${a} ${c}`);
});

test("the week is Monday to Sunday in UTC, over the end of a year too", () => {
  assert.equal(weekOf(Date.parse("2026-12-27T23:59:59.999Z")), "2026-12-21", "Sunday, the last moment");
  assert.equal(weekOf(Date.parse("2026-12-28T00:00:00.000Z")), "2026-12-28", "Monday, the first");
  assert.equal(weekOf(Date.parse("2027-01-01T12:00:00Z")), "2026-12-28");
  assert.equal(weekBefore("2027-01-04"), "2026-12-28");
  assert.equal(weekEnds("2026-12-28"), "2027-01-04T00:00:00.000Z");
});

test("standing: sums add up, the first to pay wins a tie, test money and money given back do not count", () => {
  const r = (project, cents, at, env = "live_mode") => ({ project, cents, at, env });
  assert.deepEqual(standing([r("a", 500, "2"), r("b", 300, "1"), r("b", 200, "3"), r("c", 9000, "1", "test_mode"), r("d", 0, "1")], "live_mode"), [{ project: "b", cents: 500, first: "1" }, { project: "a", cents: 500, first: "2" }]);
});

test("a card goes to us first: nothing is public before we say yes, and the maker's account never is", async () => {
  const id = await project(), sent = await list(id);
  assert.deepEqual([sent.status, sent.listing.state, sent.listing.shown], [200, "waiting", false]);
  assert.match(sent.listing.id, /^[0-9a-f]{16}$/);
  assert.equal((await board()).items.length, 0);
  approve(sent.listing.id);
  const b = await board();
  assert.deepEqual([b.items.length, b.items[0].name, b.items[0].cents, b.items[0].place], [1, "Tidy Shelf", 0, 0]);
  assert.match(b.headers["cache-control"], /public, max-age=60/);
  for (const secret of [ADA, id, "owner"]) assert.ok(!b.text.includes(secret), secret);
  const mine = (await call("GET", "/api/listings")).listings[0];
  assert.deepEqual([mine.state, mine.shown, mine.standing], ["live", true, { place: 0, cents: 0, of: 0, total: 1 }]);
});

test("a change waits while the card we approved stays up, and it keeps its address", async () => {
  const id = await project(), first = (await list(id)).listing.id;
  approve(first);
  const again = await list(id, { name: "Something else", link: "https://other.example.com" });
  assert.deepEqual([again.listing.id, again.listing.state, again.listing.shown], [first, "waiting", true]);
  assert.equal((await board()).items[0].name, "Tidy Shelf");
});

test("the link, the words and the picture are checked, and a secret is refused", async () => {
  const id = await project();
  for (const link of ["http://a.example.com", "javascript:alert(1)", "https://localhost/", "https://127.0.0.1/", "https://10.0.0.1", "https://[::1]/", "https://169.254.169.254/latest", "https://a.example.com:8443/", "https://me:pw@a.example.com/", "data:text/html,x", "//a.example.com", "https://intranet", "", undefined, `https://a.example.com/${"x".repeat(300)}`]) assert.equal((await list(id, { link })).status, 422, String(link).slice(0, 40));
  for (const over of [{ name: "" }, { name: "x".repeat(61) }, { line: "" }, { line: "x".repeat(141) }, { icon: "skull" }, { icon: "data:image/png;base64,AAAA" }, { icon: undefined }, { tech: ["a", "b", "c", "d", "e", "f"] }, { tech: "React" }, { line: `my key ${AWS_KEY}` }]) assert.equal((await list(id, over)).status, 422, JSON.stringify(over).slice(0, 50));
  assert.equal(projects.size, 0, "nothing was sent in");
  const clean = await list(id, { name: "Tidy\u202e Sh\u200belf\n", line: "<script>alert(1)</script>" });
  assert.deepEqual([clean.listing.name, clean.listing.line], ["Tidy Shelf", "<script>alert(1)</script>"], "words stay words: the pages set them as text");
});

test("only one's own project, never one of a confidential company, and it comes down when that changes", async () => {
  const id = await project();
  assert.equal((await list(id, {}, bob)).status, 400);
  assert.equal((await list("20990101T000000000Z-000000000000")).status, 400);
  const company = (await call("POST", "/api/company", { name: "Quiet Corp", confidential: true })).company.id, open = (await call("POST", "/api/company", { name: "Open Corp" })).company.id;
  assert.match((await list(await project("Inside", ada, { companyId: company }))).error, /confidential/);
  const theirs = await project("Outside", ada, { companyId: open }), card = (await list(theirs)).listing.id;
  approve(card);
  await call("POST", "/api/company", { id: open, confidential: true });
  assert.deepEqual([projects.has(`LIVE|${card}`), projects.has(`CHECK|${card}`), (await board()).items.length], [false, false, 0]);
  assert.equal((await call("GET", "/api/listings")).listings[0].state, "off");
});

test("taking it off works at once and only for its owner; a removed project takes its card and numbers along", async () => {
  const id = await project(), card = (await list(id)).listing.id;
  approve(card);
  assert.equal((await call("POST", "/api/listing-off", { project: id }, bob)).status, 400);
  await visit("POST", "public-project-seen", { what: "board", ids: [card] });
  assert.equal((await call("POST", "/api/listing-off", { project: id })).listing.state, "off");
  assert.equal((await board()).items.length, 0);
  assert.equal((await list(id)).listing.id, card, "listed again: the same address, so its numbers go on");
  approve(card);
  assert.equal((await call("POST", "/api/project-remove", { id })).status, 200);
  assert.deepEqual([...projects.keys()].filter((k) => k.includes(card)), []);
  assert.equal(rowsOf(ADA, "LISTING#").length, 0);
});

test("the maker's page is on the card only while it is published and theirs", async () => {
  const id = await project();
  assert.match((await list(id, { showPage: true })).error, /Publish your website first/);
  rows.set(`USER#${ADA}|SITE`, { pk: `USER#${ADA}`, sk: "SITE", published: true, handle: "ada-made-up" });
  rows.set("HANDLE#ada-made-up|SITE", { pk: "HANDLE#ada-made-up", sk: "SITE", sub: ADA, published: true, page: {} });
  approve((await list(id, { showPage: true })).listing.id);
  assert.equal((await board()).items[0].handle, "ada-made-up");
  rows.get("HANDLE#ada-made-up|SITE").sub = BOB;
  assert.equal((await board()).items[0].handle, "");
});

test("the board: money first, then the newest; last week's three stay as past winners; a new week starts at nothing", async () => {
  const cards = [];
  for (const [n, name] of ["One", "Two", "Three", "Four"].entries()) { const c = (await list(await project(name), { name })).listing.id; approve(c, `2026-12-0${n + 1}T00:00:00.000Z`); cards.push(c); }
  boost(cards[0], 500); boost(cards[1], 300); boost(cards[1], 300);
  const last = weekBefore(weekOf());
  boost(cards[3], 700, { week: last }); boost(cards[2], 900, { week: last }); boost("ffffffffffffffff", 9999, { week: last }); boost("ffffffffffffffff", 9999);
  const b = await board();
  assert.deepEqual(b.items.map((i) => [i.name, i.cents, i.place]), [["Two", 600, 1], ["One", 500, 2], ["Four", 0, 0], ["Three", 0, 0]]);
  assert.deepEqual(b.past.map((i) => [i.name, i.cents]), [["Three", 900], ["Four", 700]], "a project that is not on the board is not named");
  assert.deepEqual([b.week, b.rate], [weekOf(), 90]);
  const real = Date.now; Date.now = () => real() + 7 * 86400000;
  try { const next = await board(); assert.ok(next.items.every((i) => i.cents === 0)); assert.deepEqual(next.past.map((i) => i.name), ["Two", "One"]); } finally { Date.now = real; }
});

test("a payment made with a test card shows nowhere, unless a setting says so", async () => {
  const c = (await list(await project())).listing.id; approve(c); boost(c, 500, { env: "test_mode" });
  assert.equal((await board()).items[0].cents, 0);
  delete process.env.BILLING_ENVIRONMENT;
  assert.equal((await board()).items[0].cents, 0);
  process.env.PROJECTS_SHOW_TEST = "yes";
  assert.equal((await board()).items[0].cents, 500);
  process.env.BILLING_ENVIRONMENT = "live_mode";
  assert.equal((await board()).items[0].cents, 0, "never on the live board");
});

test("counting: once per visitor, card and day, only cards on the board, no robots, and an end to it", async () => {
  const c = (await list(await project())).listing.id; approve(c);
  const say = (what, o, ids = [c]) => visit("POST", "public-project-seen", { what, ids }, o);
  await say("board"); await say("board"); await say("board", {}, [c, c]);
  await say("board", { ip: "203.0.113.9" });
  await say("click"); await say("click"); await say("maker");
  await say("click", { agent: "Googlebot/2.1" });
  await say("board", {}, ["0123456789abcdef"]);
  assert.deepEqual(counted(c), [2, 0, 1, 1]);
  await Promise.all(Array.from({ length: 5 }, () => say("board", { ip: "192.0.2.50" })));
  assert.equal(counted(c)[0], 3, "five at once are one");
  await say("board", { ip: "2001:db8:1:2::1" }); await say("board", { ip: "2001:db8:1:2:ffff::9" });
  assert.equal(counted(c)[0], 4, "one home has a whole block of addresses");
  for (const bad of [{ what: "app", ids: [c] }, { what: "board", ids: [] }, { what: "board", ids: ["x"] }, { what: "board", ids: Array(51).fill(c) }, { what: "__proto__", ids: [c] }, {}]) assert.equal((await visit("POST", "public-project-seen", bad)).status, 400);
  for (const [k, r] of projects) if (/^(COUNT|MARK)#/.test(k)) { assert.ok(r.expiresAt > Date.now() / 1000, "deletes itself"); assert.ok(!JSON.stringify([k, r]).includes("198.51.100.7")); }
  const was = LIMITS.seenClicksPerDay; LIMITS.seenClicksPerDay = 1;
  try { const d = (await list(await project("Other"))).listing.id; approve(d); await say("click", { ip: "192.0.2.77" }); await say("click", { ip: "192.0.2.77" }, [d]); assert.equal(counted(d)[2], 0, "past the limit of a day nothing more counts"); } finally { LIMITS.seenClicksPerDay = was; }
  const s = await call("GET", "/api/listing-stats", null, ada, { project: rowsOf(ADA, "LISTING#").at(-1).project });
  assert.equal(s.status, 200);
});

test("promoted: the first, marked with what was paid or with nothing, the same for everyone, and a maker's own look is not counted", async () => {
  assert.equal((await call("GET", "/api/promoted")).item, null, "an empty board promotes nobody");
  const c = (await list(await project())).listing.id; approve(c); forgetBoard();
  assert.deepEqual([(await call("GET", "/api/promoted")).item.id, (await call("GET", "/api/promoted")).item.cents], [c, 0], "nobody boosted: the first all the same, and not as paid");
  boost(c, 200);
  const [mine, theirs] = [(await call("GET", "/api/promoted")).item, (await call("GET", "/api/promoted", null, bob)).item];
  assert.deepEqual([mine.mine, theirs.mine, theirs.cents], [true, false, 200]);
  assert.deepEqual({ ...mine, mine: 0 }, { ...theirs, mine: 0 });
  for (const t of [ada, bob, bob]) await call("POST", "/api/promoted-seen", { what: "app", ids: [c] }, t);
  await call("POST", "/api/promoted-seen", { what: "click", ids: [c] }, bob);
  await call("POST", "/api/promoted-seen", { what: "app", ids: ["0123456789abcdef"] }, bob);
  assert.deepEqual(counted(c), [0, 1, 1, 0]);
  const stats = await call("GET", "/api/listing-stats", null, ada, { project: rowsOf(ADA, "LISTING#")[0].project });
  assert.deepEqual(stats.total, { board: 0, app: 1, click: 1, maker: 0 });
  assert.equal((await call("GET", "/api/listing-stats", null, bob, { project: rowsOf(ADA, "LISTING#")[0].project })).status, 400);
});

test("limits: ten listings, twenty changes a day", async () => {
  const was = [LIMITS.listings, LIMITS.listingsPerDay]; [LIMITS.listings, LIMITS.listingsPerDay] = [1, 2];
  try {
    const id = await project();
    assert.equal((await list(id)).status, 200);
    assert.match((await list(await project("Another"))).error, /up to 1/);
    assert.equal((await list(id)).status, 200);
    assert.equal((await list(id)).status, 429);
  } finally { [LIMITS.listings, LIMITS.listingsPerDay] = was; }
});

test("without its key the board is off: empty, nothing to send in, nothing written", async () => {
  delete process.env.PROJECTS_KEY;
  const id = await project(), b = await board();
  assert.deepEqual([b.on, b.items], [false, []]);
  assert.match((await list(id)).error, /not open yet/);
  assert.equal((await call("GET", "/api/listings")).on, false);
  assert.equal((await call("GET", "/api/promoted")).item, null);
  assert.equal((await visit("POST", "public-project-seen", { what: "board", ids: ["0123456789abcdef"] })).status, 200);
  assert.equal(projects.size, 0);
  assert.equal((await call("POST", "/api/project-remove", { id })).status, 200);
});

test("the export holds the listings, removing the account takes them all, and the log says nothing", async () => {
  const lines = await logged(async () => {
    const c = (await list(await project())).listing.id, theirs = (await list(await project("Bob's", bob), {}, bob)).listing.id;
    approve(c); approve(theirs); boost(c, 500);
    await visit("POST", "public-project-seen", { what: "board", ids: [c, theirs] });
    const copy = await call("GET", "/api/export");
    assert.deepEqual([copy.listings.length, copy.listings[0].name, copy.listings[0].state], [1, "Tidy Shelf", "live"]);
    assert.equal((await call("POST", "/api/account-remove", { confirm: "delete my account" })).done, true);
    assert.deepEqual([...projects.keys()].filter((k) => k.includes(c)), []);
    assert.ok(projects.has(`LIVE|${theirs}`) && projects.has(`CHECK|${theirs}`));
  });
  assert.deepEqual(lines, []);
});
