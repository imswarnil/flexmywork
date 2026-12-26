import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { account, ago, CONTACT, GET, hooks, LIST, list, mails, OWNER, person, POST, put, quiet, reset, SIGNALS, SUPPORT, tables } from "./fake.mjs";
beforeEach(() => { reset(); account(OWNER, { sub: "sub-owner", groups: ["owner"] }); });
const today = (n = 0) => ago(n).slice(0, 10), VID = "v".repeat(22);
const visit = (vid, at, o = {}) => put(SIGNALS, { pk: `V#${vid}`, sk: `${at}#ab12`, visit: "visit001", type: "view", page: "/", site: "web", secs: 10, ...o });

test("the list and the accounts come as one, joined by address", async () => {
  person("asha@example.com", { name: "Asha Rao", country: "IN", tags: new Set(["beta"]), accountAt: ago(9), lastSeenAt: ago(1), accountId: "sub-asha", opens: 4, wall: "1", note_owner: "Met at a talk" });
  account("asha@example.com", { created: new Date(ago(10)) });
  account("new@example.com", { status: "FORCE_CHANGE_PASSWORD" });
  person("cy@example.com", { status: "none", token: undefined, source: "contact" });
  put(CONTACT, { id: "m1", createdAt: ago(1), email: "cy@example.com", status: "new", message: "Hi" }); put(CONTACT, { id: "m2", createdAt: ago(3), email: "cy@example.com", status: "done", message: "Hi" });
  put(LIST, { email: "#stats", visits: 4 }); put(LIST, { email: "#post#x", status: "draft" });
  const d = await GET("people"), by = Object.fromEntries(d.people.map((p) => [p.email, p])), a = by["asha@example.com"];
  assert.equal(d.people.length, 4);
  assert.deepEqual([a.name, a.initials, a.status, a.account, a.accountId, a.stage, a.country, a.tags, a.note, a.ownerNote], ["Asha Rao", "AR", "active", "confirmed", "sub-asha", "active", "IN", ["beta"], true, true]);
  assert.deepEqual([by["new@example.com"].account, by["new@example.com"].stage, by["new@example.com"].status], ["invited", "invited", "none"]);
  assert.deepEqual([by["cy@example.com"].stage, by["cy@example.com"].cases, by["cy@example.com"].openCases], ["known", 2, 1]);
  assert.deepEqual([by[OWNER].you, by[OWNER].locked, by[OWNER].group, d.tags], [true, true, "owner", ["beta"]]);
  assert.ok(!/t-asha|note_owner|Met at|visitors|"raw"/.test(d.text), "no link secret, no private note, no visitor ids");
});
test("when the sign-in service does not answer the list still shows, and says so", async () => {
  person("asha@example.com"); hooks.accounts = () => { throw new Error("down"); };
  const d = await GET("people"); assert.deepEqual([d.status, d.accountsRead, d.people.length], [200, false, 1]);
});
test("numbers, breakdowns and suggestions, each with a filter that finds the same people", async () => {
  const days = (n) => new Set(Array.from({ length: n }, (_, i) => today(i * 2)));
  person("p1@example.com", { createdAt: ago(3), consentAt: ago(3), accountAt: ago(2), lastSeenAt: ago(0), seenDays: days(9), country: "IN", region: "Kerala", source: "google", plan: "free" });
  person("p2@example.com", { createdAt: ago(100), consentAt: ago(100), accountAt: ago(50), lastSeenAt: ago(20), seenDays: new Set([today(20)]), plan: "premium", country: "IN" });
  person("p3@example.com", { status: "unsubscribed", unsubscribedAt: ago(2), createdAt: ago(80), consentAt: ago(80) });
  for (const e of ["p1", "p2"]) account(`${e}@example.com`);
  account("never@example.com", { created: new Date(ago(5)) });
  put(CONTACT, { id: "m1", createdAt: ago(1), email: "p3@example.com", status: "new", message: "x" });
  const { people } = await GET("people"), d = await GET("people-stats?days=7"), { fits } = await import("../src/users.mjs");
  assert.deepEqual(d.widgets.map((w) => w.id), ["total", "list", "accounts", "active", "inactive", "never", "premium", "premiumIdle", "power", "new", "left"]);
  for (const x of [...d.widgets, ...d.suggestions]) assert.equal(people.filter((p) => fits(p, x.filter)).length, x.n, x.id);
  const n = Object.fromEntries(d.widgets.map((w) => [w.id, [w.n, w.change]]));
  assert.deepEqual([n.total[0], n.list, n.premiumIdle[0], n.power[0], n.left], [5, [2, 0], 1, 1, [1, 1]]);
  assert.equal(n.premium[1], null, "what cannot be known is not zero");
  assert.deepEqual(d.by.country.map((c) => [c.name, c.n]), [["Not known", 3], ["India", 2]]);
  assert.equal(d.by.region.find((r) => r.id === "Kerala").name, "Kerala, India");
  assert.deepEqual([d.perDay.length, d.perDay.at(-3).left, d.perDay.at(-4).joined], [7, 1, 1]);
  assert.deepEqual(d.suggestions.map((s) => s.id).sort(), ["never", "openCases", "power", "premiumIdle", "quiet"]);
  assert.ok(!d.text.includes("@"), "numbers only");
});
test("one person: everything we know in order, with visits, cases and journeys", async () => {
  person("asha@example.com", { name: "Asha", accountId: "sub-asha", accountAt: ago(9), lastSeenAt: ago(1), visitors: new Set([VID]), note_owner: "Kind", welcomeSentAt: ago(20), mails: [{ at: ago(4), subject: "Hello", kind: "one-to-one", text: "Short words" }], wall: "1", message: "A note", noteAt: ago(5), score: 12, scoreAt: ago(6) });
  account("asha@example.com");
  put(SIGNALS, { pk: `V#${VID}`, sk: "ABOUT", country: "IN", device: "phone", from: "google" }); visit(VID, ago(2)); visit(VID, ago(2, 5000), { page: "/blog", type: "action", name: "join" });
  put(CONTACT, { id: "m1", number: 7, createdAt: ago(3), email: "asha@example.com", status: "closed", closedAt: ago(2), message: "Help" });
  put(LIST, { email: "#journey#abcd1234", name: "Hello journey", steps: [], trigger: { type: "joined" }, conditions: { list: [] } }); put(LIST, { email: "#run#abcd1234#asha@example.com", state: "going", at: ago(8), dueAt: ago(-1), step: "s1" });
  put(SUPPORT, { pk: "USER#sub-asha", sk: "THREAD", inbox: "THREAD", email: "asha@example.com", status: "open", lastAt: ago(1), count: 2 });
  const d = await POST("person-read", { email: " Asha@Example.com " });
  assert.equal(d.status, 200, d.text);
  assert.deepEqual([d.person.note_owner, d.person.hasVisits, d.person.chat.status, d.person.note.message, d.person.score.score], ["Kind", true, "open", "A note", 12]);
  assert.deepEqual([d.visits.length, d.visits[0].steps.length, d.visits[0].country, d.visits[0].secs], [1, 2, "IN", 20]);
  assert.deepEqual([d.cases[0].ref, d.journeys[0].name, d.journeys[0].state], ["#7", "Hello journey", "going"]);
  const kinds = new Set(d.timeline.map((t) => t.kind));
  for (const k of ["joined", "account", "seen", "email", "case", "caseClosed", "note", "score", "journey", "visit"]) assert.ok(kinds.has(k), k);
  assert.deepEqual(d.timeline.map((t) => t.at), d.timeline.map((t) => t.at).sort().reverse());
  assert.ok(!d.text.includes("t-asha") && !d.text.includes(VID), "no link secret and no whole visitor id");
  account("only@example.com"); assert.equal((await POST("person-read", { email: "only@example.com" })).person.stage, "never");
  for (const email of ["nobody@example.com", "#stats", "", 4]) assert.equal((await POST("person-read", { email })).status, 400);
});
test("editing a person: only what is sent changes, and nobody is put on the list by us", async () => {
  person("asha@example.com", { name: "Asha", tags: new Set(["old"]) });
  const p = () => list("asha@example.com"), edit = (o, email = "asha@example.com") => POST("person", { email, ...o });
  assert.equal((await edit({ name: "  Asha   Rao ", plan: "premium", tags: ["old", "beta", "beta", ""], note_owner: "Likes tea" })).status, 200);
  assert.deepEqual([p().name, p().nameBy, p().plan, [...p().tags], p().note_owner, p().status, [...p().topics].length], ["Asha Rao", "owner", "premium", ["old", "beta"], "Likes tea", "active", 3]);
  assert.deepEqual(Object.keys(p().labelAt), ["beta"], "when a new tag was put on");
  await edit({ name: "", tags: [], note_owner: "" }); assert.deepEqual([p().name, p().nameBy, p().tags, p().note_owner], [undefined, undefined, undefined, undefined]);
  for (const o of [{ plan: "gold" }, { tags: "x" }]) assert.equal((await edit(o)).status, 400);
  assert.equal((await edit({ status: "unsubscribed" })).status, 200); assert.equal(p().status, "unsubscribed");
  person("cy@example.com", { status: "none", token: undefined });
  assert.equal((await edit({ status: "active" }, "cy@example.com")).status, 400); assert.equal(list("cy@example.com").status, "none");
  account("only@example.com"); assert.equal((await edit({ tags: ["vip"] }, "only@example.com")).status, 200);
  assert.deepEqual([list("only@example.com").status, [...list("only@example.com").tags], list("only@example.com").token], ["none", ["vip"], undefined]);
  assert.equal((await edit({ tags: ["vip"] }, "nobody@example.com")).status, 400); assert.equal(list("nobody@example.com"), undefined);
});
test("deleting a person takes their visits and journey runs, never yours or an owner's", async () => {
  person("asha@example.com", { visitors: new Set([VID]) }); person("asha2@example.com"); account("asha@example.com");
  for (let i = 0; i < 30; i++) visit(VID, ago(2, i * 1000));
  visit("w".repeat(22), ago(1));
  put(LIST, { email: "#run#j1#asha@example.com", state: "going" }); put(LIST, { email: "#run#j1#asha2@example.com", state: "going" });
  const d = await POST("person-remove", { email: "asha@example.com" });
  assert.deepEqual([d.status, d.visitsRemoved, d.accountStays], [200, 30, true]);
  assert.deepEqual([list("asha@example.com"), list("#run#j1#asha@example.com"), !!list("#run#j1#asha2@example.com"), tables[SIGNALS].size], [undefined, undefined, true, 1]);
  person(OWNER); person("boss@example.com"); account("boss@example.com", { groups: ["owner"] });
  for (const email of [OWNER, "boss@example.com"]) assert.equal((await POST("person-remove", { email })).status, 400);
  hooks.accounts = () => { throw new Error("down"); };
  assert.equal((await POST("person-remove", { email: "asha2@example.com" })).status, 500);
  assert.ok(list("asha2@example.com") && list(OWNER), "when we cannot check, nothing is deleted");
});
test("many at once: owners are skipped, visits go too, and a label remembers when", async () => {
  person(OWNER); person("a@example.com", { visitors: new Set([VID]) }); person("b@example.com"); visit(VID, ago(1));
  assert.equal((await POST("people-bulk", { action: "add-segment", segment: "contributor", emails: ["a@example.com", "b@example.com"] })).status, 200);
  assert.ok(list("a@example.com").labelAt.contributor && list("a@example.com").segments.has("contributor"));
  assert.equal((await POST("people-bulk", { action: "delete", emails: ["a@example.com", OWNER], confirm: "delete 1" })).status, 400);
  const d = await POST("people-bulk", { action: "delete", emails: ["a@example.com", OWNER], confirm: "delete 2" });
  assert.deepEqual([d.done, d.skipped, !!list(OWNER), list("a@example.com"), tables[SIGNALS].size], [1, 1, true, undefined, 0]);
});
test("a saved filter keeps the new parts and drops what is not a filter", async () => {
  const d = await POST("people-saved", { saved: [{ name: "Quiet premium", plan: "premium", stage: ["quiet", "away", "x"], country: "IN", tag: "beta", power: true, account: "any", junk: 1, region: "a@b.c" }, { name: "Old one", status: "none", stage: "left" }] }), one = d.saved[0];
  assert.deepEqual([one.plan, one.stage, one.country, one.tag, one.power, one.account, one.junk, one.region], ["premium", ["quiet", "away"], "IN", "beta", true, "any", undefined, undefined]);
  assert.deepEqual([d.saved[1].status, d.saved[1].stage], ["none", "left"]); assert.deepEqual((await GET("people")).saved, d.saved);
});
test("the first screen does not count someone who never joined as a person who left", async () => {
  person("a@example.com"); person("cy@example.com", { status: "none" });
  const o = await GET("overview"); assert.deepEqual([o.list.active, o.list.unsubscribed], [1, 0]);
});

// ---- One letter to one person ----
const letter = { email: "asha@example.com", subject: "Hi {first}", body: "Hello {name}, **welcome**." };
test("a letter goes to one person from our address, and their row remembers it", async () => {
  person("asha@example.com", { name: "Asha Rao" });
  const d = await POST("person-email", letter), m = mails[0], p = list("asha@example.com");
  assert.deepEqual([d.status, d.left, mails.length, m.to, m.subject, m.reply], [200, 49, 1, "asha@example.com", "Hi Asha", ["admin@flexmywork.com"]]);
  assert.match(m.from, /admin@flexmywork\.com/); assert.match(m.html, /Hello Asha Rao, <strong/); assert.match(m.headers[0].Value, /unsubscribe\?e=asha/);
  assert.deepEqual([p.mails[0].subject, p.mails[0].text, p.sentCount, p.lastEmail], ["Hi Asha", "Hello Asha Rao, **welcome**.", 1, "Hi Asha"]);
  await POST("person-email", { ...letter, body: "word ".repeat(300) }); assert.equal(list("asha@example.com").mails[1].text, undefined, "long words are not kept");
});
test("a name cannot become a link in the email", async () => {
  person("asha@example.com", { name: "[Win](https://bad.example) <b>x</b>" }); await POST("person-email", letter);
  assert.ok(!mails[0].html.includes('href="https://bad.example') && !mails[0].html.includes("<b>x</b>"));
});
test("who must not be written to is not", async () => {
  person("asha@example.com", { status: "unsubscribed" }); person("cy@example.com");
  assert.match((await POST("person-email-preview", letter)).warning, /unsubscribed/);
  assert.equal((await POST("person-email", letter)).status, 422);
  assert.equal((await POST("person-email", { ...letter, personal: true })).status, 200); assert.equal(mails.length, 1);
  put(LIST, { email: "#settings", emailsOff: true });
  assert.match((await POST("person-email", { ...letter, email: "cy@example.com" })).error, /stopped/);
  tables[LIST].delete("#settings");
  for (const o of [{ email: "nobody@example.com" }, { subject: "" }, { body: " " }, { template: "nope-nope" }]) assert.equal((await POST("person-email", { ...letter, email: "cy@example.com", ...o })).status, 400);
  assert.equal(mails.length, 1);
});
test("fifty a day at most, a test goes to you alone, and a person with only an account can be written to", async () => {
  person("asha@example.com");
  assert.equal((await POST("person-email", { ...letter, test: true })).status, 200);
  assert.deepEqual([mails[0].to, mails[0].subject, list("asha@example.com").mails], [OWNER, "[Test] Hi there", undefined]);
  account("only@example.com"); assert.equal((await POST("person-email", { ...letter, email: "only@example.com" })).left, 49);
  assert.deepEqual([list("only@example.com").status, list("only@example.com").mails.length, mails[1].headers.length], ["none", 1, 0]);
  put(LIST, { email: `#sent#${today()}`, n: 50 }); assert.equal((await POST("person-email", letter)).status, 422); assert.equal(mails.length, 2);
});
test("a letter from a template uses its words where mine are empty", async () => {
  person("asha@example.com", { name: "Asha" });
  assert.match((await POST("person-email-preview", { email: "asha@example.com", template: "short-note" })).warning, /name you sign with/);
  assert.equal((await POST("person-email", { email: "asha@example.com", template: "short-note" })).status, 422, "no letter goes out with a hole where your name should be"); assert.equal(mails.length, 0);
  assert.equal((await POST("owner", { name: " " })).status, 400);
  assert.deepEqual((await POST("owner", { name: 'Alex <Doe>"', line: "I make Flexmywork" })).owner, { name: "Alex Doe", line: "I make Flexmywork" });
  const p = await POST("person-email-preview", { email: "asha@example.com", template: "short-note" }); assert.deepEqual([p.status, p.subject, p.warning], [200, "A quick question", ""]);
  await POST("person-email", { email: "asha@example.com", template: "short-note", subject: "Mine" });
  assert.equal(mails[0].subject, "Mine"); assert.match(mails[0].text, /Hi Asha[^]*I am Alex, and[^]*Alex Doe\nI make Flexmywork/); assert.match(mails[0].from, /^"Alex Doe from Flexmywork" <admin@flexmywork\.com>$/);
  assert.ok(!/logo|<img/.test(mails[0].html), "a letter has no logo"); await POST("person-email", { ...letter, look: "designed" }); assert.match(mails[1].html, /logo\/mark/); assert.ok(!mails[1].from.includes("Alex")); assert.equal(list("asha@example.com").mails[0].template, "short-note");
});
test("the guestbook shows who wrote a note, and it can still be taken down by its name", async () => {
  person("asha@example.com", { name: "Asha", wall: "1", message: "Lovely", noteAt: ago(1) });
  const n = (await GET("wall")).notes[0]; assert.deepEqual([n.email, n.name, n.message], ["asha@example.com", "Asha", "Lovely"]);
  assert.equal((await POST("wall-remove", { id: n.id })).status, 200); assert.equal((await GET("wall")).notes.length, 0);
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
