import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
process.env.JOURNEY_GAP_MS = "0";
const { account, ago, GET, hooks, LIST, list, mails, person, POST, put, quiet, quota, reset, tables, CONTACT } = await import("./fake.mjs");
const { tick } = await import("../src/journeys.mjs");
beforeEach(reset);
const DAY = 86400000, later = (days) => tick({ now: Date.now() + days * DAY });
const send = (template = "first-tip", id = "send1") => ({ id, type: "send", template });
const base = { name: "Hello", kind: "marketing", topic: "tips", trigger: { type: "joined" }, conditions: { match: "all", list: [] }, steps: [send()] };
const make = async (o = {}, on = { on: true }) => { const s = await POST("journey-save", { ...base, ...o }); assert.equal(s.status, 200, s.text); if (on) { const d = await POST("journey-switch", { id: s.journey.id, ...on }); assert.equal(d.status, 200, d.text); return { ...d.journey, waiting: d.waiting }; } return s.journey; };
const run = (j, e = "new@example.com") => list(`#run#${j.id}#${e}`), counts = async (j) => (await GET("journeys")).journeys.find((x) => x.id === j.id).counts;
const joinNow = (e = "new@example.com", o = {}) => person(e, { createdAt: ago(0, 50), consentAt: ago(0, 50), ...o });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("three come ready, all off, and the page says whether the timer runs", async () => {
  const d = await GET("journeys");
  assert.deepEqual([d.journeys.length, d.journeys.every((j) => j.ready && !j.on), d.timer.lastAt, d.limits], [3, true, null, { perRun: 40, perPersonDays: 1, steps: 20 }]); assert.match(d.timer.note, /has not run/);
  assert.deepEqual(d.triggers.map((t) => t.id), ["joined", "account", "never", "away", "caseClosed", "notePinned", "label"]); assert.ok(d.fields.find((f) => f.id === "plan").choices.includes("premium"));
  person("a@example.com"); await tick(); assert.equal(mails.length, 0); assert.match((await GET("journeys")).timer.note, /every 15 minutes/);
});
test("save, copy, switch and delete", async () => {
  const j = await make({ steps: [{ type: "wait", days: 2 }, { type: "send", template: "first-tip" }, { type: "label", do: "add", label: "tipped" }, { type: "stopif", field: "plan", op: "is", value: "premium" }], conditions: { match: "any", list: [{ field: "country", op: "is", value: "IN" }, { field: "opens", op: "over", value: 3 }] } }, null);
  assert.deepEqual([j.on, new Set(j.steps.map((s) => s.id)).size, j.conditions.match], [false, 4, "any"]);
  const same = await POST("journey-save", { ...j, name: "Renamed" }); assert.deepEqual(same.journey.steps, j.steps, "steps keep their ids");
  const c = (await POST("journey-copy", { id: j.id })).journey; assert.deepEqual([c.name, c.on], ["Renamed copy", false]);
  await POST("journey-switch", { id: j.id, on: true }); assert.equal((await POST("journey-remove", { id: j.id })).status, 422);
  await POST("journey-switch", { id: j.id, on: false }); put(LIST, { email: `#run#${j.id}#a@example.com`, state: "done" });
  assert.equal((await POST("journey-remove", { id: j.id })).status, 200); assert.deepEqual([list(`#journey#${j.id}`), list(`#run#${j.id}#a@example.com`)], [undefined, undefined]);
  for (const o of [{ name: "" }, { trigger: { type: "toString" } }, { trigger: { type: "away" } }, { trigger: { type: "label" } }, { steps: [{ type: "wait" }] }, { steps: [{ type: "send" }] }, { steps: [{ type: "label", do: "eat", label: "x" }] }, { steps: [{ type: "stopif", field: "plan" }] }, { steps: [{ type: "x" }] }, { steps: Array(21).fill({ type: "wait", days: 1 }) }, { conditions: { list: [{ field: "plan", op: "is", value: "gold" }] } }, { id: "nope-nope" }]) assert.equal((await POST("journey-save", { ...base, ...o })).status, 400, JSON.stringify(o));
  const empty = await make({ steps: [] }, null); assert.equal((await POST("journey-switch", { id: empty.id, on: true })).status, 422);
  const ghost = await make({ steps: [send("nope-nope")] }, null); assert.equal((await POST("journey-switch", { id: ghost.id, on: true })).status, 422);
});
test("turning one on leaves the people already here alone, unless they are chosen", async () => {
  person("old@example.com"); person("old2@example.com");
  const j = await make(); assert.equal(j.waiting, 0); await tick(); assert.equal(mails.length, 0); assert.equal(run(j, "old@example.com"), undefined);
  await wait(60); joinNow(); await wait(60); await tick(); assert.deepEqual(mails.map((m) => m.to), ["new@example.com"]);
  const all = await make({ name: "For all" }, { on: true, includeExisting: true }); assert.equal(all.waiting, 3);
});
test("each step goes out once, however often the timer calls, even twice at the same time", async () => {
  const j = await make({ steps: [send("first-tip", "one"), { id: "w1", type: "wait", days: 2 }, send("come-back", "two")] }); await wait(5); joinNow(); await wait(60);
  await Promise.all([tick(), tick(), tick()]); await tick(); assert.equal(mails.length, 1);
  assert.match(mails[0].html, /unsubscribe\?e=/); assert.ok(mails[0].headers[0].Name === "List-Unsubscribe");
  await later(1); assert.equal(mails.length, 1); await Promise.all([later(2.1), later(2.1)]); await later(9); assert.equal(mails.length, 2);
  assert.equal(run(j).state, "done"); assert.deepEqual(list("new@example.com").mails.map((m) => m.kind), ["journey", "journey"]);
  const c = await counts(j); assert.deepEqual([c.entered, c.sent, c.finished, c.going, c.steps.one, c.steps.two], [1, 2, 1, 0, 1, 1]);
});
test("a function that died after the email went out does not send it again", async () => {
  const j = await make(); await wait(5); joinNow(); await wait(60);
  let sent = false; hooks.mail = () => { sent = true; }; hooks.before = (n, i) => { if (sent && n !== "Get") throw new Error("the function died"); };
  await tick().catch(() => {}); assert.equal(mails.length, 1); hooks.before = hooks.mail = null; await tick(); await later(3); assert.equal(mails.length, 1); assert.equal(run(j).state, "done");
});
test("a send that fails is not tried twice, and three in a row end the look", async () => {
  await make(); await wait(5); for (let i = 0; i < 6; i++) joinNow(`n${i}@example.com`); await wait(60);
  let tries = 0; hooks.mail = () => { tries += 1; throw new Error("refused"); }; const d = await tick(); assert.deepEqual([tries, d.failed, d.sent], [3, 3, 0]);
  hooks.mail = null; await tick(); assert.equal(mails.length, 3);
});
test("one journey email a day for a person, over all journeys", async () => {
  await make(); await make({ name: "Second", steps: [send("come-back")] }); await wait(5); joinNow(); await wait(60);
  await tick(); assert.equal(mails.length, 1); await later(0.5); assert.equal(mails.length, 1); await later(1.1); assert.equal(mails.length, 2); await later(3); assert.equal(mails.length, 2);
});
test("forty in one look, the rest in the next, and room is left for sign-in codes", async () => {
  for (let i = 0; i < 45; i++) person(`p${i}@example.com`); await make({}, { on: true, includeExisting: true });
  quota.SentLast24Hours = 45000; await tick(); assert.equal(mails.length, 0); quota.SentLast24Hours = 0;
  await tick(); assert.equal(mails.length, 40); await tick(); assert.equal(mails.length, 45); assert.equal(new Set(mails.map((m) => m.to)).size, 45);
});
test("who must not get one does not", async () => {
  person("left@example.com", { status: "unsubscribed" }); person("none@example.com", { status: "none", token: undefined }); person("topic@example.com", { topics: new Set(["product"]) }); person("off@example.com"); account("off@example.com", { enabled: false }); person("fine@example.com");
  const j = await make({}, { on: true, includeExisting: true }); assert.equal(j.waiting, 1); await tick(); assert.deepEqual(mails.map((m) => m.to), ["fine@example.com"]);
});
test("someone who leaves while waiting, even a moment before the send, gets nothing", async () => {
  const j = await make({ steps: [{ id: "w1", type: "wait", days: 1 }, send()] }, { on: true, includeExisting: false }); await wait(5); joinNow("a@example.com"); joinNow("b@example.com"); await wait(60); await tick();
  list("a@example.com").status = "unsubscribed";
  hooks.before = (n, i) => { if (n === "Update" && i.Key.email === "b@example.com" && i.ConditionExpression.includes("journeyMailAt")) list("b@example.com").status = "unsubscribed"; };
  await later(2); assert.equal(mails.length, 0); assert.deepEqual([run(j, "a@example.com").state, run(j, "b@example.com").state, run(j, "b@example.com").why], ["stopped", "stopped", "They unsubscribed."]);
});
test("while email is off nothing goes out and nobody moves on; the same when the journey is off", async () => {
  const j = await make({}, { on: true, includeExisting: true }); person("a@example.com"); put(LIST, { email: "#settings", emailsOff: true });
  assert.equal((await tick()).stopped, "email is off"); assert.deepEqual([mails.length, run(j, "a@example.com")], [0, undefined]);
  list("#settings").emailsOff = false; await POST("journey-switch", { id: j.id, on: false }); await tick(); assert.equal(mails.length, 0);
});
test("a service journey reaches an account that never joined the list, and never one who unsubscribed", async () => {
  await make({ kind: "service", trigger: { type: "never", days: 3 }, steps: [send("open-the-app")] }, { on: true, includeExisting: true });
  account("only@example.com", { created: new Date(ago(5)) }); account("fresh@example.com", { created: new Date(ago(1)) }); account("left@example.com", { created: new Date(ago(5)) }); person("left@example.com", { status: "unsubscribed" }); account("user@example.com", { created: new Date(ago(5)) }); person("user@example.com", { accountId: "sub-user", accountAt: ago(4), lastSeenAt: ago(4) });
  await tick(); assert.deepEqual(mails.map((m) => m.to), ["only@example.com"]); assert.equal(list("only@example.com").status, "none"); assert.match(mails[0].headers[0].Value, /mailto:admin@flexmywork\.com/);
});
test("an account we could not read is not a person who is gone", async () => {
  account("only@example.com", { created: new Date(ago(5)) }); const j = await make({ kind: "service", trigger: { type: "account" }, steps: [{ id: "w1", type: "wait", days: 1 }, send()] }, { on: true, includeExisting: true }); await tick();
  hooks.accounts = () => { throw new Error("down"); }; await later(2); assert.equal(run(j, "only@example.com").state, "going"); hooks.accounts = null; await later(2); assert.equal(mails.length, 1);
});
test("each trigger starts from its own moment", async () => {
  const made = {}; for (const [t, k] of [[{ type: "away", days: 10 }, "away"], [{ type: "caseClosed" }, "case"], [{ type: "notePinned" }, "note"], [{ type: "label", label: "vip" }, "label"]]) made[k] = await make({ name: k + " one", trigger: t });
  await wait(5);
  person("away@example.com", { lastSeenAt: ago(10, 20), accountAt: ago(40) }); person("case@example.com"); put(CONTACT, { id: "m1", createdAt: ago(3), email: "case@example.com", status: "closed", closedAt: ago(0) }); person("note@example.com", { wall: "1", noteAt: ago(0) }); person("label@example.com"); await POST("person", { email: "label@example.com", tags: ["vip"] }); person("oldlabel@example.com", { tags: new Set(["vip"]) });
  await wait(60); await tick(); assert.deepEqual(mails.map((m) => m.to).sort(), ["away@example.com", "case@example.com", "label@example.com", "note@example.com"]);
});
test("labels, stops and conditions", async () => {
  person("a@example.com", { country: "IN" }); person("b@example.com", { country: "IN", plan: "premium" }); person("c@example.com", { country: "US" });
  const j = await make({ conditions: { match: "all", list: [{ field: "country", op: "is", value: "in" }] }, steps: [{ id: "l1", type: "label", do: "add", label: "seen" }, { id: "l2", type: "label", do: "remove", label: "waitlist" }, { id: "s1", type: "stopif", field: "plan", op: "is", value: "premium" }, send()] }, { on: true, includeExisting: true });
  assert.equal(j.waiting, 2); await tick(); assert.deepEqual(mails.map((m) => m.to), ["a@example.com"]);
  assert.ok(list("a@example.com").tags.has("seen") && list("a@example.com").labelAt.seen && !list("a@example.com").segments?.has("waitlist")); assert.deepEqual([run(j, "b@example.com").state, run(j, "c@example.com")], ["stopped", undefined]);
  const r = await POST("journey-runs", { id: j.id }); assert.deepEqual(r.runs.map((x) => x.state).sort(), ["done", "stopped"]);
});
test("a dry run says who and what, and changes nothing", async () => {
  person("a@example.com", { name: "Asha" }); person("left@example.com", { status: "unsubscribed" });
  const steps = [{ id: "w1", type: "wait", days: 2 }, send(), send("come-back", "send2")], before = tables[LIST].size, d = await POST("journey-try", { journey: { ...base, steps }, email: "a@example.com" });
  assert.deepEqual([d.match, d.sample, d.person.enters, d.person.steps.map((s) => s.would)], [1, [{ email: "a@example.com", name: "Asha" }], true, [true, true, true]]); assert.match(d.person.steps[1].text, /^Send "/);
  assert.ok(Date.parse(d.person.steps[2].at) - Date.parse(d.person.steps[1].at) >= DAY);
  const no = await POST("journey-try", { journey: { ...base, steps }, email: "left@example.com" }); assert.equal(no.person.enters, false); assert.ok(no.person.why.includes("They unsubscribed.")); assert.ok(no.person.steps.every((s) => !s.would));
  assert.deepEqual([tables[LIST].size, mails.length], [before, 0]); assert.equal((await POST("journey-try", { id: "ready-come-back" })).status, 200); assert.equal((await POST("journey-try", { id: "ready-come-back", email: "nobody@example.com" })).status, 400);
});
test("a ready one that is deleted comes back as it was, and nobody gets it twice", async () => {
  person("a@example.com"); await POST("journey-switch", { id: "ready-first-tip", on: true, includeExisting: true }); await tick(); await later(3.1); assert.equal(mails.length, 1);
  await POST("journey-switch", { id: "ready-first-tip", on: false }); await POST("journey-remove", { id: "ready-first-tip" }); assert.equal((await GET("journeys")).journeys.length, 3);
  assert.equal((await POST("journey-switch", { id: "ready-first-tip", on: true, includeExisting: true })).waiting, 0); await later(9); assert.equal(mails.length, 1);
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
