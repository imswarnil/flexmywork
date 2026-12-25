// The roadmap and the interview preparation: both made from the person's own rows by fixed rules, so
// every count, date and line can be traced to something they wrote or saved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { skillFinder } from "../src/plan.mjs";
import { rows, fakeTable, jwks, ADA, BOB, bob, AWS_KEY, rowsOf, caller } from "./fake.mjs";

console.log = () => {};
const embedded = [];
const call = caller(makeHandler({ jwks, embed: async (text) => { embedded.push(text); return null; }, tableFor: async (sub) => fakeTable(sub) }));
const NOW = Date.parse("2026-12-20T10:00:00Z");
const NONE = "20200101T000000000Z-000000000000";

test("a skill is found by its name as a whole word, and a plain word is not read as a skill", () => {
  const f = skillFinder([{ name: "Go" }, { name: "Postgres" }, { name: "Stakeholder management" }], [{ tech: ["Kafka"] }]);
  const found = (text) => [...f.find(text).values()];
  assert.deepEqual(found("We react fast and go to market. The rest of the team will excel. In spring, be swift and express yourself."), [], "plain words are not skills");
  assert.deepEqual(found("Spring is here."), ["Spring"], "the known limit: a plain word written with its capital, as at the start of a sentence, is read as the technology");
  assert.deepEqual(found("You know React, Go, REST and Excel."), ["React", "Go", "REST", "Excel"]);
  assert.deepEqual(found("React Native, C++, C#, Node.js, .NET and K8s"), ["React Native", "C++", "C#", "Node.js", ".NET", "K8s"], "a name inside a longer one is not counted");
  assert.deepEqual(found("PostgreSQL and postgres; kafka; STAKEHOLDER MANAGEMENT; Javascripting; AWS/aws"), ["Postgres", "Kafka", "Stakeholder management", "AWS"], "two spellings are one skill, shown as the person wrote it");
  assert.deepEqual(found("mongodb.com, a Gopher, Golang, typescripted"), ["Go"], "a web address and a longer word are not the skill");
  assert.deepEqual([...f.seen({ text: "Moved the queue.", skills: ["Figma"], tags: ["kafka", "react-native", "misc"] }).values()], ["Figma", "Kafka", "react native"]);
  assert.deepEqual(found(""), []);
});

let job, old, fit;
test("the plan is made from the log, the saved jobs and the watches, with a reason for every step", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const empty = (await call("GET", "/api/plan")).plan;
  assert.deepEqual([empty.goal, empty.have, empty.missing, empty.steps.map((s) => [s.id, s.kind, s.title])], [{ title: "", company: "", from: "" }, [], [], [["goal", "goal", "Set the role you want"], ["log", "log", "Write your first entry"]]]);
  assert.deepEqual(empty.basis, { entries: 0, jobs: 0, watches: 0, firstEntry: "", lastEntry: "" });

  await call("POST", "/api/skill", { name: "Go", level: "advanced" });
  await call("POST", "/api/skill", { name: "Rust", wantToLearn: true });
  await call("POST", "/api/skill", { name: "Public speaking", wantToLearn: true });
  for (const [date, text, more] of [["2026-11-02", "Rewrote the settlement worker in Go.", {}], ["2026-11-20", "Fixed a race in the Go scheduler.", {}], ["2026-12-01", "Go service now retries.", { private: true }],
    ["2025-06-10", "Wrote Terraform for the staging account.", {}], ["2026-10-05", "Added a Kafka consumer for refunds.", {}], ["2026-09-01", "Gave a talk to the team.", { skills: ["Public speaking"] }]]) {
    t.mock.timers.tick(1000);
    assert.equal((await call("POST", "/api/entry", { text, date, ...more })).status, 200);
  }
  t.mock.timers.tick(1000);
  old = (await call("POST", "/api/job", { title: "Platform Engineer", company: "Closed Co", status: "closed", text: "Needs Haskell and Erlang." })).job;
  t.mock.timers.tick(1000);
  fit = (await call("POST", "/api/job", { title: "Go Developer", company: "Lumen Freight", text: "You will write Go services." })).job;
  t.mock.timers.tick(1000);
  job = (await call("POST", "/api/job", { title: "Senior Backend Engineer", company: "Northwind Labs", url: "https://example.com/jobs/1", requirements: ["Five years of Go in production", "Experience running Kafka consumers at scale", "Strong Kubernetes and Terraform skills", "Mentoring other engineers"],
    text: "We go fast. You will react to incidents.\n\n- Own the settlement pipeline and its retries\n- PostgreSQL tuning" })).job;
  await call("POST", "/api/watch", { company: "Harbor Health", titles: ["Staff Engineer"], keywords: ["Kubernetes", "payments"] });

  const plan = (await call("GET", "/api/plan")).plan;
  assert.deepEqual(plan.goal, { title: "Staff Engineer", company: "Harbor Health", from: "watch" });
  assert.deepEqual(plan.have, [
    { name: "Go", icon: "go", count: 3, firstUsed: "2026-11-02", lastUsed: "2026-12-01", level: "advanced", asked: 2 },
    { name: "Kafka", icon: "kafka", count: 1, firstUsed: "2026-10-05", lastUsed: "2026-10-05", asked: 1 },
    { name: "Public speaking", count: 1, firstUsed: "2026-09-01", lastUsed: "2026-09-01", asked: 0 },
    { name: "Terraform", icon: "terraform", count: 1, firstUsed: "2025-06-10", lastUsed: "2025-06-10", asked: 1 },
  ]);
  assert.deepEqual(plan.missing, [{ name: "Kubernetes", icon: "kubernetes", jobs: 1, watches: 1, wantToLearn: false }, { name: "PostgreSQL", icon: "postgres", jobs: 1, watches: 0, wantToLearn: false },
    { name: "Rust", icon: "rust", jobs: 0, watches: 0, wantToLearn: true }]);
  assert.deepEqual(plan.steps.map((s) => [s.id.split(":")[0], s.kind, s.title, s.reason]), [
    ["learn", "learn", "Learn Kubernetes", "Asked for in 1 saved job and 1 watch. Nothing in your log shows it yet."],
    ["learn", "learn", "Learn PostgreSQL", "Asked for in 1 saved job. Nothing in your log shows it yet."],
    ["refresh", "refresh", "Use Terraform again", "Asked for in 1 saved job. Last in your log 18 months ago."],
    ["prove", "prove", "Log more Kafka work", "Asked for in 1 saved job. 1 entry in your log shows it."],
    ["learn", "learn", "Start on Rust", "You marked it as one to learn. Nothing in your log shows it yet."],
    ["log", "log", "Write down what you did lately", "Your last entry is 19 days old."],
    ["apply", "apply", "Apply to Go Developer at Lumen Freight", "Your log shows the one skill its text names."],
  ]);
  assert.ok(plan.steps.every((s) => s.done === false && s.doneAt === ""));
  assert.equal(plan.steps.at(-1).jobId, fit.id);
  assert.deepEqual(plan.basis, { entries: 6, jobs: 2, watches: 1, firstEntry: "2025-06-10", lastEntry: "2026-12-01" });
  const text = JSON.stringify(plan);
  for (const never of ["Haskell", "Erlang", "React", "Closed Co"]) assert.ok(!text.includes(never), `${never}: a closed job asks for nothing, and a plain word is not a skill`);
  assert.deepEqual((await call("GET", "/api/plan")).plan, plan, "the same rows give the same plan");
  assert.equal(embedded.length, 5, "the model was asked only when the 5 entries that are not private were saved, never for the plan");

  await call("POST", "/api/me", { targetRole: "Principal Engineer" });
  assert.deepEqual((await call("GET", "/api/plan")).plan.goal, { title: "Principal Engineer", company: "", from: "profile" });
  assert.deepEqual((await call("GET", "/api/plan", null, bob)).plan.have, [], "Bob's plan is made from Bob's rows");
});

test("a step can be ticked, and a tick lasts only while the step does", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const steps = (await call("GET", "/api/plan")).plan.steps, rust = steps.find((s) => s.title === "Start on Rust"), log = steps.find((s) => s.id === "log");
  const ticked = await call("POST", "/api/plan-step", { id: rust.id, done: true });
  assert.deepEqual([ticked.status, ticked.plan.steps.find((s) => s.id === rust.id).done, ticked.plan.steps.find((s) => s.id === rust.id).doneAt], [200, true, "2026-12-20T10:00:00.000Z"]);
  await call("POST", "/api/plan-step", { id: log.id, done: true });
  assert.deepEqual((await call("GET", "/api/plan")).plan.steps.filter((s) => s.done).map((s) => s.id), [rust.id, "log"]);
  assert.equal((await call("POST", "/api/plan-step", { id: rust.id, done: false })).plan.steps.find((s) => s.id === rust.id).done, false);
  for (const bad of [{ id: "learn:0000000000000000", done: true }, { id: "goal", done: true }, { id: rust.id }, { id: 5, done: true }, { id: rust.id, done: "yes" }, {}]) assert.equal((await call("POST", "/api/plan-step", bad)).status, 400, JSON.stringify(bad));
  assert.equal((await call("POST", "/api/plan-step", { id: rust.id, done: true }, bob)).status, 400, "Ada's step is not in Bob's plan");
  await call("POST", "/api/entry", { text: "Wrote today's entry.", date: "2026-12-20" });
  assert.equal((await call("GET", "/api/plan")).plan.steps.some((s) => s.id === "log"), false, "the cause is gone, and so is the step");
  assert.deepEqual(Object.keys(rows.get(`USER#${ADA}|PLAN`).done), ["log"]);
  await call("POST", "/api/plan-step", { id: rust.id, done: true });
  assert.deepEqual(Object.keys(rows.get(`USER#${ADA}|PLAN`).done), [rust.id], "a tick for a step that is gone is dropped at the next tick");
});

test("preparing for an interview: themes from the job's own words, the person's entries under each, and the gaps", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const out = await call("GET", "/api/prepare", null, undefined, { jobId: job.id });
  assert.equal(out.status, 200);
  const p = out.prepare;
  assert.deepEqual(p.job, { id: job.id, title: "Senior Backend Engineer", company: "Northwind Labs", status: "saved", hasText: true });
  assert.deepEqual(p.themes.map((x) => [x.kind, x.title, x.evidence.map((e) => e.entry.text)]), [
    ["skill", "Go", ["Go service now retries.", "Fixed a race in the Go scheduler.", "Rewrote the settlement worker in Go."]],
    ["skill", "Kafka", ["Added a Kafka consumer for refunds."]],
    ["skill", "Kubernetes", []],
    ["skill", "Terraform", ["Wrote Terraform for the staging account."]],
    ["skill", "PostgreSQL", []],
    ["duty", "Five years of Go in production", []],
    ["duty", "Experience running Kafka consumers at scale", ["Added a Kafka consumer for refunds."]],
    ["duty", "Strong Kubernetes and Terraform skills", []],
    ["duty", "Mentoring other engineers", []],
  ]);
  assert.equal(p.themes[0].evidence[0].entry.private, true, "the person's own view: a private entry is there, and marked");
  assert.deepEqual([p.themes[0].question, p.themes[6].question], ["Tell me about a time you used Go.", 'Tell me about your experience with this: "Experience running Kafka consumers at scale"']);
  assert.ok(p.themes.every((x) => /^(skill:[0-9a-f]{16}|duty:[0-9a-f]{12})$/.test(x.id) && x.note === ""));
  assert.deepEqual(p.gaps, p.themes.filter((x) => !x.evidence.length).map((x) => x.id));
  assert.deepEqual(p.checklist, [
    { id: "gaps", text: "Think of an answer for each of the 5 themes your log does not cover.", done: false },
    { id: "stories", text: "Pick one entry to tell as a story for each of the 4 themes your log covers.", done: false },
    { id: "company", text: "Read about Northwind Labs: what it makes and who uses it.", done: false },
    { id: "questions", text: "Write three questions to ask them.", done: false },
    { id: "link", text: "Open the posting again and check that nothing changed.", done: false },
    { id: "notes", text: "Read your notes once more before the call.", done: false },
  ]);
  assert.ok(!out.text.includes('"vec"') && !out.text.includes("USER#"));
  assert.equal(embedded.length, 6, "no model is asked: still only the entries saved so far");

  const bare = (await call("POST", "/api/job", { title: "Role with no text" })).job;
  const none = (await call("GET", "/api/prepare", null, undefined, { jobId: bare.id })).prepare;
  assert.deepEqual([none.themes, none.gaps, none.job.hasText, none.checklist.map((c) => c.id)], [[], [], false, ["questions", "notes"]]);
  const listed = (await call("POST", "/api/job", { title: "Ops", text: "About us.\n\n- Own the settlement pipeline and its retries\n- Be nice\n1. Run the Kafka consumers for refunds" })).job;
  assert.deepEqual((await call("GET", "/api/prepare", null, undefined, { jobId: listed.id })).prepare.themes.filter((x) => x.kind === "duty").map((x) => [x.title, x.evidence.length]),
    [["Own the settlement pipeline and its retries", 0], ["Run the Kafka consumers for refunds", 1]], "with no requirements, the list items of the text; one shared word is not proof");
  for (const jobId of [undefined, "", NONE, "PROFILE", job.id.replace(/.$/, (c) => (c === "0" ? "1" : "0"))]) assert.equal((await call("GET", "/api/prepare", null, undefined, { jobId })).status, 400, String(jobId));
  assert.equal((await call("GET", "/api/prepare", null, bob, { jobId: job.id })).status, 400, "Bob cannot prepare for Ada's job");
});

test("the person's own notes and ticks stay with the job, and go with it", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const themes = (await call("GET", "/api/prepare", null, undefined, { jobId: job.id })).prepare.themes, go = themes[0];
  const noted = await call("POST", "/api/prepare-note", { jobId: job.id, themeId: go.id, note: "The settlement rewrite: 4 hours to 20 minutes.\n\n\n\nMention the retries." });
  assert.deepEqual([noted.status, noted.prepare.themes[0].note], [200, "The settlement rewrite: 4 hours to 20 minutes.\n\nMention the retries."]);
  await call("POST", "/api/prepare-note", { jobId: job.id, themeId: "general", note: "Ask about on-call." });
  const ticked = await call("POST", "/api/prepare-note", { jobId: job.id, check: "questions", done: true });
  assert.deepEqual([ticked.prepare.note, ticked.prepare.checklist.find((c) => c.id === "questions").done, ticked.prepare.themes[0].note.startsWith("The settlement")], ["Ask about on-call.", true, true]);
  assert.deepEqual(Object.keys(rows.get(`USER#${ADA}|PREP#${job.id}`)).sort(), ["checks", "createdAt", "notes", "pk", "sk", "updatedAt"]);
  assert.equal((await call("POST", "/api/prepare-note", { jobId: job.id, themeId: go.id, note: "" })).prepare.themes[0].note, "", "an empty note takes it off");
  assert.equal((await call("POST", "/api/prepare-note", { jobId: job.id, check: "questions", done: false })).prepare.checklist.find((c) => c.id === "questions").done, false);
  for (const [bad, status] of [[{ jobId: job.id, themeId: go.id, note: "x".repeat(LIMITS.prepNote + 1) }, 422], [{ jobId: job.id, themeId: go.id, note: `key ${AWS_KEY}` }, 422], [{ jobId: job.id, themeId: "__proto__", note: "x" }, 400],
    [{ jobId: job.id, themeId: "skill:xyz", note: "x" }, 400], [{ jobId: job.id, check: "everything", done: true }, 422], [{ jobId: job.id, check: "gaps", done: "yes" }, 422], [{ jobId: NONE, themeId: "general", note: "x" }, 400], [{ themeId: "general", note: "x" }, 400]]) {
    assert.equal((await call("POST", "/api/prepare-note", bad)).status, status, JSON.stringify(bad).slice(0, 60));
  }
  assert.equal((await call("POST", "/api/prepare-note", { jobId: job.id, themeId: "general", note: "Bob was here" }, bob)).status, 400);
  assert.equal(rowsOf(BOB, "PREP#").length, 0);
  assert.equal((await call("GET", "/api/export")).prepare[0].notes.general, "Ask about on-call.");
  await call("POST", "/api/job-remove", { id: job.id });
  assert.equal(rowsOf(ADA, `PREP#${job.id}`).length, 0, "the notes go with the job");
});

test("preparing counts as a search of the day", async () => {
  const bare = (await call("POST", "/api/job", { title: "One more" })).job;
  const key = `USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`;
  rows.set(key, { ...rows.get(key), searches: LIMITS.searchesPerDay });
  assert.equal((await call("GET", "/api/prepare", null, undefined, { jobId: bare.id })).status, 429);
});
