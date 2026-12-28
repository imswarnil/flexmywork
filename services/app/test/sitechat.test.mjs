// The chat on a published page: what a stranger can learn (only what is published), write (only to the
// door), and what the person sees and does with it.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { makeHandler } from "../src/handler.mjs";
import { LIMITS } from "../src/limits.mjs";
import { letter } from "../src/siteletter.mjs";
import { rows, sitechat, support, asked, fakeTable, fakePublic, jwks, ADA, BOB, ada, bob, rowsOf, caller, logged } from "./fake.mjs";

process.env.SITECHAT_KEY = "a made-up key for the tests";
const lines = [];
console.log = (...a) => lines.push(a.join(" "));
const letters = [];
let person = true;   // what the captcha says
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic, letter: async (l) => { letters.push(l); }, captcha: async (t) => person && t === "ok" });
const call = caller(handler);
let ip = "192.0.2.1";
/** A stranger's call: no token, the address CloudFront wrote. */
const out = async (route, body) => {
  const res = await handler({ requestContext: { http: { method: "POST" } }, headers: { "x-fmw-ip": ip }, rawPath: `/api/${route}`, body: typeof body === "string" ? body : JSON.stringify(body) });
  return { status: res.statusCode, text: res.body, headers: res.headers, ...JSON.parse(res.body) };
};
const ask = (q, handle = "ada-l") => out("public-ask", { handle, q });
const card = { handle: "ada-l", name: "Rae Recruiter", email: "rae@example.com", company: "Example Hiring", text: "We have a role you may like. https://example.com/job" };
const write = (more) => out("public-write", { ...card, ...more });
const inbox = () => call("GET", "/api/talks");
beforeEach(() => { ip = `192.0.2.${Math.floor(Math.random() * 1e6)}`; });
let open, secret, shown, hidden, quiet, unticked;

test("a page with the chat on", async () => {
  await call("POST", "/api/me", { name: "Ada Example", headline: "Engineer", place: "Pune", about: "I build things.", links: ["https://example.com/ada"] });
  open = (await call("POST", "/api/company", { name: "Northwind Labs", role: "Senior Engineer", start: "2022-01" })).company;
  secret = (await call("POST", "/api/company", { name: "Acme Freight", role: "Engineer", start: "2019-03", end: "2021-12", confidential: true, alias: "a global freight firm" })).company;
  const vault = (await call("POST", "/api/project", { name: "Vault Tracker", companyId: secret.id, about: "Tracking for Acme Freight carriers.", summary: "Zebra printers for Acme Freight", highlights: ["Marmalade release"] })).project;
  const hub = (await call("POST", "/api/project", { name: "Settlement job", companyId: open.id, about: "Nightly settlement.", tech: ["Go"] })).project;
  await call("POST", "/api/skill", { name: "Go" });
  await call("POST", "/api/skill", { name: "Fortran" });
  shown = (await call("POST", "/api/entry", { text: "Rebuilt the settlement job in Go.", projectId: hub.id, skills: ["Go"] })).entry;
  hidden = (await call("POST", "/api/entry", { text: "Salary talk about pineapple money.", private: true })).entry;
  quiet = (await call("POST", "/api/entry", { text: "Shipped Vault Tracker with walnut support for Acme Freight.", projectId: vault.id })).entry;
  unticked = (await call("POST", "/api/entry", { text: "Fixed the coconut importer." })).entry;
  const fortran = (await call("GET", "/api/skills")).skills.find((s) => s.name === "Go");
  const saved = await call("POST", "/api/site", { handle: "ada-l", sections: { log: { show: true, items: [shown.id, hidden.id, quiet.id] }, skills: { show: true, items: [fortran.id] } }, chat: { ask: true, write: true, answers: [{ q: "What is your notice period?", a: "One month. Acme Freight knows." }] } });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.can, { pictures: false, chat: true, mail: false, words: false });
  assert.equal((await ask("settlement")).text, JSON.stringify({ ok: false, error: "There is no page here." }), "an unpublished page answers as one that is not there");
  assert.equal((await ask("settlement")).text, (await ask("settlement", "nobody-here")).text);
  assert.equal((await write()).text, (await write({ handle: "nobody-here" })).text, "and takes no message, in the same words");
  await call("POST", "/api/site-publish", { published: true });
});

test("a question is answered from the published copy, and the function reads that one row only", async () => {
  asked.length = 0;
  const got = await ask("What has Ada built with Go?");
  assert.equal(got.status, 200);
  assert.equal(got.headers["cache-control"], "no-store");
  assert.equal(got.answer.items[0].text, "Rebuilt the settlement job in Go.");
  assert.deepEqual([...new Set(asked.filter((a) => a.table === "flexmywork-app").map((a) => `${a.sub} ${a.name} ${a.pk}`))], ["null GetCommand HANDLE#ada-l"], "no person was taken on, and nothing of theirs was asked for");
  assert.ok(asked.every((a) => a.sub === null && /^(HANDLE|DESK|SEEN)#/.test(a.pk)), "nor any talk");
});

test("private entries, confidential names, and what was not put on the page can never be reached", async () => {
  for (const q of ["pineapple", "salary talk", "What did Ada say about money?", "walnut", "Acme Freight", "Vault Tracker", "Vault", "zebra printers", "marmalade", "coconut importer", "Fortran", "rae@example.com", hidden.id, quiet.id, unticked.id, ADA]) {
    const got = await ask(q);
    for (const leak of ["pineapple", "walnut", "coconut", "Acme", "Vault", "ebra", "armalade", "Fortran", ADA, hidden.id, "USER#"]) assert.ok(!JSON.stringify(got.answer).includes(leak), `${q}: ${leak}`);
  }
  assert.equal((await ask("walnut")).answer.kind, "none");
  assert.equal((await ask("notice period?")).answer.items[0].text, "One month. a global freight firm knows.", "a confidential name is taken out of a prepared answer too");
  // no field of the request can point the answer at something else
  const tricked = await out("public-ask", { handle: "ada-l", q: "pineapple", sub: ADA, use: ["all"], page: { entries: [{ text: "pineapple" }] }, includePrivate: true });
  assert.equal(tricked.answer.kind, "none");
});

test("the page itself tells which questions it can answer, and not the prepared answers", async () => {
  const got = await call("GET", "/api/public", null, null, { handle: "ada-l" });
  assert.deepEqual([got.chat.ask, got.chat.write, got.chat.suggest[0], got.chat.captcha], [true, true, "What is your notice period?", undefined]);
  assert.ok(!got.text.includes("One month"));
  assert.ok(!got.text.includes("use"), "nor the settings");
  process.env.TURNSTILE_SECRET = "s"; process.env.TURNSTILE_SITE_KEY = "public-site-key";
  try { assert.equal((await call("GET", "/api/public", null, null, { handle: "ada-l" })).chat.captcha, "public-site-key"); } finally { delete process.env.TURNSTILE_SECRET; delete process.env.TURNSTILE_SITE_KEY; }
});

test("making something private, a section hidden or the page unpublished reaches the chat at once", async () => {
  await call("POST", "/api/entry", { id: shown.id, private: true });
  assert.ok(!JSON.stringify((await ask("settlement Go")).answer).includes("Rebuilt"));
  await call("POST", "/api/entry", { id: shown.id, private: false });
  await call("POST", "/api/site", { sections: { log: { show: false, items: [shown.id] } } });
  assert.ok(!JSON.stringify((await ask("settlement Go")).answer).includes("Rebuilt"));
  await call("POST", "/api/site", { sections: { log: { show: true, items: [shown.id] } }, chat: { use: ["skills"] } });
  assert.deepEqual((await ask("settlement in Go")).answer.items.map((i) => i.kind), ["skill"], "on the page, but kept out of the answers");
  assert.equal((await call("GET", "/api/site")).site.chat.answers.length, 1, "the rest of the chat's settings stayed");
  await call("POST", "/api/site", { chat: { use: ["about", "experience", "projects", "skills", "log", "education"] } });
  await call("POST", "/api/site-publish", { published: false });
  assert.equal((await ask("settlement")).status, 400);
  await call("POST", "/api/site-publish", { published: true });
  await call("POST", "/api/site", { chat: { ask: false } });
  assert.deepEqual([(await ask("Go")).status, (await call("GET", "/api/public", null, null, { handle: "ada-l" })).chat.ask], [422, false]);
  await call("POST", "/api/site", { chat: { ask: true } });
});

test("a question without an answer is kept for the person, once, without who asked", async () => {
  ip = "192.0.2.77";
  await ask("Does Ada know Kubernetes?"); await ask("does ada know kubernetes");
  const stats = await call("GET", "/api/site-stats");
  const one = stats.unanswered.find((x) => /ubernetes/.test(x.q));
  assert.deepEqual([one.q, one.n], ["Does Ada know Kubernetes?", 2]);
  assert.ok(stats.now.asks > 10 && stats.now.unanswered >= 2, "numbers only");
  assert.ok(!stats.text.includes("192.0.2"));
  assert.equal((await call("GET", "/api/site-stats", null, bob)).unanswered.length, 0, "and it is the person's alone");
  assert.equal((await call("POST", "/api/site-question-remove", { id: one.id }, bob)).status, 200);
  assert.ok((await call("GET", "/api/site-stats")).unanswered.some((x) => x.id === one.id), "nobody else can take it away");
  await call("POST", "/api/site-question-remove", { id: one.id });
  assert.ok(!(await call("GET", "/api/site-stats")).unanswered.some((x) => x.id === one.id));
  assert.equal((await call("POST", "/api/site-question-remove", { id: "../x" })).status, 400);
});

let link, talk;
test("writing gives a private link; only its hash is kept, and the stranger's copy holds no address", async () => {
  ip = "192.0.2.5";
  asked.length = 0;
  const got = await write();
  assert.equal(got.status, 200);
  link = got.secret;
  assert.match(link, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual([got.talk.name, got.talk.state, got.talk.messages.length, got.talk.messages[0].from], ["Ada Example", "open", 1, "visitor"]);
  const table = JSON.stringify([...sitechat]);
  assert.ok(!table.includes(link), "the link's secret is in no row");
  assert.ok(sitechat.has(`LINK#${createHash("sha256").update(link).digest("hex")}|TALK`));
  assert.ok(!table.includes("192.0.2"), "no plain network address anywhere");
  const theirs = JSON.stringify([...sitechat].filter(([k]) => !k.startsWith("DROP#")));
  assert.ok(!theirs.includes("rae@example.com") && !theirs.includes("Rae Recruiter"), "who wrote is only at the person's door");
  const door = [...sitechat].filter(([k]) => k.startsWith(`DROP#${ADA}`));
  assert.equal(door.length, 1);
  assert.ok(asked.every((a) => a.sub === null && !String(a.pk).startsWith("USER#")), "nothing was written into a person's rows");
  assert.equal([...sitechat.keys()].some((k) => k.startsWith("USER#")), false);
  assert.ok(!got.text.includes(ADA));
});

test("the function itself can neither read a door nor touch a person's side", async () => {
  const cmd = (name, input) => fakePublic().send({ constructor: { name }, input: { TableName: "flexmywork-sitechat", ...input } });
  for (const [name, input] of [["GetCommand", { Key: { pk: `DROP#${ADA}`, sk: "x" } }], ["QueryCommand", { KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": `DROP#${ADA}` }, ScanIndexForward: false }], ["DeleteCommand", { Key: { pk: `DROP#${ADA}`, sk: "x" } }],
    ["GetCommand", { Key: { pk: `USER#${ADA}`, sk: "x" } }], ["PutCommand", { Item: { pk: `USER#${ADA}`, sk: "x" } }]]) await assert.rejects(cmd(name, input), { name: "AccessDeniedException" });
  await assert.rejects(fakeTable(BOB).send({ constructor: { name: "GetCommand" }, input: { TableName: "flexmywork-sitechat", Key: { pk: `DROP#${ADA}`, sk: "x" } } }), { name: "AccessDeniedException" });
});

test("the person is told, reads it in the inbox, and both sides see one conversation", async () => {
  const notes = await call("GET", "/api/notifications");
  const n = notes.notifications.find((x) => x.kind === "talk");
  assert.deepEqual([n.title, n.screen, n.read], ["Rae Recruiter wrote to you from your website", "inbox", false]);
  assert.equal([...sitechat.keys()].filter((k) => k.startsWith("DROP#")).length, 0, "taken in");
  await call("GET", "/api/notifications");
  assert.equal((await call("GET", "/api/notifications")).notifications.filter((x) => x.kind === "talk").length, 1, "told once");
  const list = await inbox();
  assert.deepEqual([list.on, list.unread, list.talks.length], [true, 1, 1]);
  talk = list.talks[0];
  assert.deepEqual([talk.name, talk.email, talk.company, talk.state, talk.answered, talk.unread], ["Rae Recruiter", "rae@example.com", "Example Hiring", "open", false, true]);
  assert.ok(!list.text.includes(link), "the person is not given the link");
  await call("POST", "/api/talk-read", { id: talk.id });
  assert.equal((await inbox()).unread, 0);
  const said = await call("POST", "/api/talk-reply", { id: talk.id, text: "Thank you.\nTell me more." });
  assert.deepEqual([said.status, said.mailed, said.talk.messages.map((m) => m.from)], [200, false, ["visitor", "person"]]);
  assert.equal(letters.length, 0, "email is not switched on");
  const back = await out("public-talk", { secret: link });
  assert.deepEqual(back.talk.messages.map((m) => [m.from, m.text]), [["visitor", card.text], ["person", "Thank you.\nTell me more."]]);
  assert.ok(!back.text.includes("rae@") && !back.text.includes(ADA) && !back.text.includes(talk.id));
  await out("public-say", { secret: link, text: "It is remote." });
  const whole = await call("GET", "/api/talk", null, ada, { id: talk.id });
  assert.deepEqual(whole.talk.messages.map((m) => m.text), [card.text, "Thank you.\nTell me more.", "It is remote."]);
  assert.equal(whole.talk.unread, true);
});

test("nobody else can open, answer or change a talk", async () => {
  assert.deepEqual((await call("GET", "/api/talks", null, bob)).talks, []);
  for (const [m, route, body, q] of [["GET", "talk", null, { id: talk.id }], ["POST", "talk-reply", { id: talk.id, text: "hi" }], ["POST", "talk-state", { id: talk.id, state: "closed" }], ["POST", "talk-read", { id: talk.id }]]) {
    assert.deepEqual([(await call(m, `/api/${route}`, body, bob, q)).status, (await call(m, `/api/${route}`, body, null, q)).status], [400, 401], route);
  }
  assert.equal((await call("POST", "/api/talk-remove", { id: talk.id }, bob)).status, 200);
  assert.equal((await inbox()).talks.length, 1);
  for (const bad of [undefined, "", "x", "a".repeat(43), link.slice(0, 42), `${link}x`, `LINK#${link}`, 5, { a: 1 }]) assert.deepEqual([(await out("public-talk", { secret: bad })).text], [JSON.stringify({ ok: false, error: "This talk is no longer here." })]);
  for (const route of ["public-ask", "public-write", "public-talk"]) assert.equal((await call("GET", `/api/${route}`, null, null)).status, 401, "POST only");
});

test("the answer email goes only after the person's own answer, a few times at most, and says nothing of the talk", async () => {
  process.env.SITECHAT_MAIL = "on";
  assert.equal(letters.length, 0, "nothing a stranger did sent one");
  assert.equal((await call("POST", "/api/talk-reply", { id: talk.id, text: "Good." })).mailed, true);
  assert.deepEqual(letters, [{ to: "rae@example.com", name: "Ada Example", handle: "ada-l", secret: link }], "with the same link");
  assert.equal((await call("POST", "/api/talk-reply", { id: talk.id, text: "And one more thing." })).mailed, false, "not twice in half an hour");
  const key = `USER#${ADA}|TALK#${talk.id}`, hourAgo = () => sitechat.set(key, { ...sitechat.get(key), mailedAt: new Date(Date.now() - 3600e3).toISOString() });
  hourAgo();
  await out("public-quiet", { secret: link, quiet: true });
  assert.equal((await call("POST", "/api/talk-reply", { id: talk.id, text: "x" })).mailed, false, "they asked for no more");
  await out("public-quiet", { secret: link, quiet: false });
  const day = LIMITS.mailsPerDay, per = LIMITS.mailsPerTalk;
  LIMITS.mailsPerTalk = 1;
  try { assert.equal((await call("POST", "/api/talk-reply", { id: talk.id, text: "x" })).mailed, false, "enough for one talk"); } finally { LIMITS.mailsPerTalk = per; }
  LIMITS.mailsPerDay = 1;
  try { assert.equal((await call("POST", "/api/talk-reply", { id: talk.id, text: "x" })).mailed, false, "enough for one day"); } finally { LIMITS.mailsPerDay = day; }
  assert.equal(letters.length, 1);
  delete process.env.SITECHAT_MAIL;
  const l = letter({ name: "Ada https://evil.example buy@evil.example\r\nBcc: x", handle: "ada-l", secret: link });
  assert.equal(l.subject, "Ada Bcc: x answered you");
  assert.ok(l.text.includes(`https://flexmywork.com/ada-l#talk=${link}`) && !l.text.includes("evil") && !l.text.includes("role you may like") && !l.text.includes("Good."));
});

test("closed, blocked and reported", async () => {
  ip = "192.0.2.5";
  const state = (s) => call("POST", "/api/talk-state", { id: talk.id, state: s });
  await state("closed");
  assert.equal((await out("public-talk", { secret: link })).talk.state, "closed");
  const refused = await out("public-say", { secret: link, text: "Hello?" });
  assert.deepEqual([refused.status, refused.error], [422, "Messages cannot be sent here just now."]);
  assert.match((await call("POST", "/api/talk-reply", { id: talk.id, text: "x" })).error, /closed/);
  await state("open");
  assert.equal((await out("public-say", { secret: link, text: "Hello again" })).status, 200);
  await inbox();
  await state("blocked");
  assert.equal((await out("public-talk", { secret: link })).talk.state, "closed", "they are not told that they are blocked");
  assert.equal((await out("public-say", { secret: link, text: "x" })).error, refused.error);
  assert.equal((await write()).error, refused.error, "nor can they start a new one");
  assert.equal((await write({ email: "other@example.com" })).error, refused.error, "from the same place with another address");
  ip = "198.51.100.9";
  assert.equal((await write({ email: " RAE@example.com" })).error, refused.error, "or from another place with the same one");
  assert.equal((await write({ email: "someone@example.com" })).status, 200, "others still can");
  assert.ok(!JSON.stringify([...sitechat].filter(([k]) => k.startsWith("DESK#"))).includes("rae@"), "the block is kept scrambled");
  await state("open");
  ip = "192.0.2.5";
  assert.equal((await write()).status, 200, "unblocked");
  const told = await state("reported");
  assert.deepEqual([told.talk.state, told.told], ["reported", true]);
  assert.equal((await write()).error, refused.error, "a report blocks too");
  const sent = [...support.values()].find((r) => r.sk.startsWith("MSG#"));
  assert.ok(sent.text.includes("I report a message") && sent.text.includes("rae@example.com"));
  assert.equal((await state("deleted")).status, 422);
});

test("what a stranger sends is checked, and a hidden field catches scripts", async () => {
  const before = sitechat.size;
  assert.deepEqual([(await write({ website: "https://spam.example" })).text], [JSON.stringify({ ok: true, sent: true })]);
  assert.equal(sitechat.size, before, "nothing was kept");
  for (const bad of [{ name: "" }, { email: "x" }, { email: "a@b.co, c@d.co" }, { email: "a@b.co\r\nBcc: c@d.co" }, { email: ["a@b.co"] }, { email: "\"x\"@example.com" }, { text: "" }, { text: "x".repeat(LIMITS.talkText + 1) }, { name: "x".repeat(81) }, { company: 5 }]) assert.equal((await write(bad)).status, 422, JSON.stringify(bad).slice(0, 60));
  for (const bad of ["[]", "nope", "null", JSON.stringify({ ...card, pad: "x".repeat(LIMITS.visitorBytes) })]) assert.equal((await out("public-write", bad)).status, 400);
  assert.equal((await ask("x".repeat(LIMITS.askChars + 1))).status, 422);
  assert.equal((await ask("  ")).status, 422);
  process.env.TURNSTILE_SECRET = "s"; process.env.TURNSTILE_SITE_KEY = "k";
  try {
    const no = await write({ email: "new@example.com" });
    assert.deepEqual([no.status, no.captcha], [400, true]);
    assert.equal((await write({ email: "new@example.com", captcha: "ok" })).status, 200);
  } finally { delete process.env.TURNSTILE_SECRET; delete process.env.TURNSTILE_SITE_KEY; }
  // markup is kept as the text it is
  const got = await write({ email: "tag@example.com", name: "<b>Tag</b>", text: "<img src=x onerror=alert(1)>" });
  assert.equal(got.talk.messages[0].text, "<img src=x onerror=alert(1)>");
});

test("each visitor, each sender and each page has a daily limit", async () => {
  const keep = { ...LIMITS };
  try {
    ip = "203.0.113.1"; LIMITS.asksPerVisitor = 2;
    await ask("Go"); await ask("Go");
    assert.equal((await ask("Go")).status, 429);
    ip = "203.0.113.2";
    assert.equal((await ask("Go")).status, 200, "another visitor is not held up");
    LIMITS.asksPerPage = 0;
    assert.equal((await ask("Go")).status, 429);
    Object.assign(LIMITS, keep, { talksPerVisitor: 1 });
    ip = "2001:db8:1:2:aaaa::1";
    assert.equal((await write({ email: "v6@example.com" })).status, 200);
    ip = "2001:db8:1:2:bbbb::9";
    assert.equal((await write({ email: "v6b@example.com" })).status, 429, "one home has one block of addresses");
    Object.assign(LIMITS, keep, { talksPerSender: 1 });
    ip = "203.0.113.4"; await write({ email: "same@example.com" });
    ip = "203.0.113.5"; assert.equal((await write({ email: "same@example.com" })).error, "Messages cannot be sent here just now.");
    Object.assign(LIMITS, keep, { talksPerPage: 0 });
    ip = "203.0.113.6"; assert.equal((await write({ email: "page@example.com" })).error, "Messages cannot be sent here just now.");
    Object.assign(LIMITS, keep, { talkMessages: 2 });
    ip = "203.0.113.7";
    const t = await write({ email: "full@example.com" });
    assert.equal((await out("public-say", { secret: t.secret, text: "two" })).talk.full, true);
    assert.match((await out("public-say", { secret: t.secret, text: "three" })).error, /full/);
    Object.assign(LIMITS, keep, { unansweredPerPage: 0 });
    const n = [...sitechat.keys()].filter((k) => k.includes("|Q#")).length;
    await ask("something nobody ever asked before");
    assert.equal([...sitechat.keys()].filter((k) => k.includes("|Q#")).length, n, "unanswered questions stop being kept, and the visitor is still answered");
  } finally { Object.assign(LIMITS, keep); }
});

test("every row of the chat deletes itself, a year after the last message at most", () => {
  const year = Date.now() / 1000 + 366 * 86400;
  for (const [k, r] of sitechat) if (!k.includes("|BLOCK#") && !k.includes("|DAY#")) assert.ok(r.expiresAt > Date.now() / 1000 && r.expiresAt < year, k);
  assert.ok([...sitechat].filter(([k]) => k.includes("|DAY#")).every(([, r]) => r.expiresAt < Date.now() / 1000 + 401 * 86400));
});

test("removing a talk ends it on both sides", async () => {
  ip = "203.0.113.20";
  const t = await write({ email: "gone@example.com" });
  const mine = (await inbox()).talks.find((x) => x.email === "gone@example.com");
  await call("POST", "/api/talk-remove", { id: mine.id });
  assert.equal((await out("public-talk", { secret: t.secret })).status, 400);
  assert.ok(!(await inbox()).talks.some((x) => x.id === mine.id));
});

test("talks are in the export, and go with the account, with the page and its counts", async () => {
  ip = "203.0.113.30";
  const late = await write({ email: "late@example.com" });   // still at the door
  const copy = await call("GET", "/api/export");
  assert.ok(copy.talks.some((t) => t.email === "rae@example.com" && t.messages.length > 3));
  assert.ok(copy.talks.some((t) => t.email === "late@example.com"));
  await write({ email: "later@example.com" });
  assert.equal((await call("POST", "/api/account-remove", { confirm: "delete my account" })).done, true);
  assert.deepEqual([...sitechat.keys()].filter((k) => !k.startsWith("SEEN#")), [], "only the counters of visitors are left, for two days");
  assert.equal((await out("public-talk", { secret: late.secret })).status, 400);
  assert.equal([...rows.keys()].filter((k) => k.startsWith("HANDLE#")).length, 0);
  assert.equal(rowsOf(ADA, "").length, 0);
});

test("without the key nothing of it is switched on, and a missing table is in nobody's way", async () => {
  const key = process.env.SITECHAT_KEY;
  delete process.env.SITECHAT_KEY;
  try {
    assert.equal((await ask("Go")).status, 422);
    assert.equal((await write()).status, 422);
    assert.deepEqual([(await inbox()).on, (await call("GET", "/api/site-stats")).on], [false, false]);
    assert.equal((await call("GET", "/api/notifications")).status, 200);
  } finally { process.env.SITECHAT_KEY = key; }
  const missing = caller(makeHandler({ jwks, embed: async () => null, publicTable: fakePublic, tableFor: async (sub) => { const db = fakeTable(sub); return { send: (c) => { if (c.input.TableName === "flexmywork-sitechat") throw Object.assign(new Error("x"), { name: "ResourceNotFoundException" }); return db.send(c); } }; } }));
  const errors = await logged(async () => { assert.equal((await missing("GET", "/api/notifications")).status, 200); assert.equal((await missing("GET", "/api/export")).status, 200); });
  assert.deepEqual(errors, ["site talk error ResourceNotFoundException", "export error ResourceNotFoundException"]);
});

test("nothing anyone wrote is in the function's log", () => {
  const all = lines.join("\n");
  for (const leak of ["rae", "Recruiter", "ubernetes", "192.0.2", "ada-l", ADA, link]) assert.ok(!all.includes(leak), leak);
});
