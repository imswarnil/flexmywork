// The jobs that look ahead (questions for an interview, project ideas, entries put into projects, a chat made into a goal), the answer in words
// in a chat and on a public page, and the search for openings. The model and the job lists here are made up.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { LIMITS } from "../src/limits.mjs";
import { forgetPlans } from "../src/plan-gate.mjs";
import { makeModel } from "../src/model.mjs";
import { forgetFinds } from "../src/find.mjs";
import { inWords } from "../src/sitewords.mjs";
import { ADA, caller, fakeFiles, fakePublic, fakeTable, jwks, plans, rows, rowsOf, sitechat } from "./fake.mjs";

let says = {}, sent = [], pages = [], feed = {};
const model = makeModel(async (id, body) => { sent.push(JSON.parse(body)); return JSON.stringify({ stop_reason: "end_turn", usage: { input_tokens: 900, output_tokens: 100 }, content: [{ type: "text", text: typeof says === "string" ? says : JSON.stringify(says) }] }); });
const fetchBoard = async (url) => { pages.push(url); const host = new URL(url).hostname; if (!feed[host]) throw new (await import("../src/check.mjs")).Refused("down"); return { url, text: JSON.stringify(feed[host]) }; };
const call = caller(makeHandler({ jwks, embed: async () => null, model, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic, filesFor: fakeFiles, fetchBoard }));
const post = async (route, body) => { const r = await call("POST", `/api/${route}`, body); assert.equal(r.status, 200, r.error); return r; };
const asked = () => sent.at(-1).messages[0].content;
const entry = async (text, more = {}) => { const e = (await post("entry", { text, ...more })).entry; await new Promise((ok) => setTimeout(ok, 2)); return e; };
beforeEach(() => { rows.clear(); sitechat.clear(); plans.clear(); plans.set(`USER#${ADA}|PLAN`, { pk: `USER#${ADA}`, sk: "PLAN", plan: "premium", by: "owner" }); forgetPlans(); forgetFinds(); sent = []; pages = []; feed = {}; process.env.WRITER = "on"; });

test("questions for a job are written from its posting and the log, kept with it, and come first in a practice interview", async () => {
  const mine = await entry("Moved the lead routing to a queue, 3 hours to 10 minutes."), hidden = await entry("Lead routing row with the boss", { private: true });
  const job = (await post("job", { title: "GTM Engineer", company: "Kestrel", text: "You own lead routing and the CRM. You work with sales every day." })).job;
  says = { questions: [
    { q: "How would you rebuild lead routing here?", why: "Whether you know where routing breaks.", tip: "Tell how you moved it to a queue, from 3 hours to 10 minutes.", from: ["E1"] },
    { q: "Tell me about a time sales asked for something you said no to.", why: "How you work with sales.", tip: "Say you saved them 40% of the time.", from: ["E1"] },
    { q: "Why this job?", why: "Whether you read the posting.", tip: "", from: [] },
    { q: "Why this job?", why: "Twice.", tip: "", from: [] },
    { q: "What did you build with Marketo?", why: "", tip: "", from: [] } ] };
  const { prepare, credits } = await post("prepare-questions", { jobId: job.id });
  assert.ok(credits > 0);
  assert.ok(!asked().includes("boss"), "a private entry is never sent");
  assert.deepEqual(prepare.written.map((x) => x.question), [says.questions[0].q, says.questions[1].q, "Why this job?"], "twice the same, and a tool nobody named, are left out");
  assert.deepEqual([prepare.written[0].evidence.map((e) => e.entry.id), prepare.written[1].tip, prepare.written[1].evidence], [[mine.id], "", []], "a tip with a figure that is not in the entry goes, with its entry");
  const id = prepare.written[0].id;
  assert.equal((await post("prepare-note", { jobId: job.id, themeId: id, note: "My answer" })).prepare.written[0].note, "My answer");
  assert.equal((await call("GET", "/api/prepare", null, undefined, { jobId: job.id })).prepare.written.length, 3);
  const talk = (await post("interview-start", { jobId: job.id, kind: "mixed", count: 8 })).interview;
  assert.ok(JSON.stringify(talk).includes("Written for this job"));
  assert.ok(hidden.id);
});

test("project ideas come from the log and the role, never twice and never with a tool nobody named", async () => {
  await post("me", { targetRole: "GTM Engineer" });
  await post("skill", { name: "SQL" });
  assert.equal((await call("POST", "/api/write", { task: "ideas" })).status, 422, "three entries at least");
  for (const t of ["Cleaned 4,000 leads by hand.", "Wrote SQL to find double leads.", "Told sales which leads were stale."]) await entry(t);
  const idea = (name, more = {}) => ({ name, about: "Finds leads that are there twice, for a sales team.", why: "You cleaned leads by hand.", uses: ["sql", "Python"], first: ["List what makes two leads the same", "Write the check", "Try it on made-up leads"], from: ["E1"], ...more });
  says = { ideas: [idea("Double lead finder"), idea("Double lead finder"), idea("Lead board", { about: "Shows leads in Tableau." }), idea("Stale lead list", { from: [] })] };
  const { ideas } = await post("write", { task: "ideas", not: ["Old thing"] });
  assert.deepEqual(ideas.map((i) => [i.name, i.uses, i.first.length, i.from.length]), [["Double lead finder", ["SQL"], 3, 1]]);
  assert.match(asked(), /GTM Engineer/); assert.match(asked(), /Old thing/);
  assert.equal(rowsOf(ADA, "PROJECT#").length, 0, "nothing is saved");
  const watch = (await post("watch", { company: "Kestrel", board: { kind: "greenhouse", token: "kestrel" }, titles: ["Revenue Engineer"] })).watch;
  rowsOf(ADA, "WATCH#")[0].findings = [{ title: "Revenue Engineer", match: true, have: ["SQL"], missing: ["dbt"] }, { title: "Chef", match: false }];
  await post("write", { task: "ideas", watch: watch.id });
  assert.match(asked(), /The job they want: Revenue Engineer/); assert.match(asked(), /Openings they want to be ready for: Revenue Engineer \(asks for dbt, SQL\)/);
  assert.ok(!/Kestrel|Chef|GTM/.test(asked()), "the company is not named, and what does not fit stays out");
  await post("write", { task: "ideas", role: "Data Analyst" }); assert.match(asked(), /The job they want: Data Analyst/);
});

test("entries without a project are put together, one company at a time, and nothing is moved", async () => {
  const a = (await post("company", { name: "Kestrel" })).company, z = (await post("company", { name: "Zephyr Bank", confidential: true, alias: "a bank" })).company;
  const one = await entry("Built the quote import", { companyId: a.id }), two = await entry("Fixed the quote import for large files", { companyId: a.id });
  await entry("Wrote the pay run", { companyId: z.id });
  says = { projects: [{ name: "Quote import", about: "Brings quotes in.", have: "", from: ["E1", "E2"] }, { name: "Quotes again", about: "", have: "", from: ["E1", "E2"] }] };
  const r = await post("write", { task: "group", companyId: a.id });
  assert.deepEqual(r.projects.map((p) => [p.name, p.companyId, p.entries.map((e) => e.id).sort()]), [["Quote import", a.id, [one.id, two.id].sort()]]);
  assert.ok(!asked().includes("pay run") && !asked().includes("Zephyr"));
  assert.ok(rowsOf(ADA, "ENTRY#").every((e) => !e.projectId));
});

test("a question of a chat becomes a goal with steps, to be saved by the person", async () => {
  const e = await entry("Wrote my first SQL report for sales.");
  says = { title: "Move into a GTM engineer job", why: "You already write reports for sales.", steps: ["List three GTM engineer postings", "Write one SQL report a week", "Finish the Coursera course", "Show the reports to a hiring manager"] };
  const r = await post("write", { task: "goal", q: "How do I get to a GTM engineer job?", entries: [e.id] });
  assert.deepEqual([r.title, r.steps], ["Move into a GTM engineer job", says.steps.filter((s) => !s.includes("Coursera"))]);
  assert.equal(rowsOf(ADA, "GOAL#").length, 0);
});

test("a chat answers in words only when asked to, keeps the words, and answers with the entries when there are no credits", async () => {
  const e = await entry("Fixed the walnut importer.");
  assert.equal((await post("chat-ask", { q: "What about the walnut importer?" })).message.lines, undefined); assert.equal(sent.length, 0);
  says = { lines: [{ text: "You fixed the walnut importer.", from: ["E1"] }] };
  const r = await post("chat-ask", { q: "What did I do with the walnut importer?", write: true });
  assert.deepEqual([r.message.lines, r.writing.credits > 0], [[{ text: says.lines[0].text, from: [e.id] }], true]);
  assert.deepEqual((await call("GET", "/api/chat", null, undefined, { id: r.chat.id })).messages[0].lines, r.message.lines);
  await post("chat-ask", { q: "What went wrong with the walnut importer?", id: r.chat.id, write: true });
  assert.match(asked(), /asked just before/);
  rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 7)}`).credits = 1e6;
  const none = await post("chat-ask", { q: "And what of the walnut importer?", write: true });
  assert.ok(none.writing.no && none.message.sources.length && !none.message.lines);
});

test("a visitor gets a sentence from the quotes, and only the quotes when it says more than they do", async () => {
  const items = [{ kind: "entry", text: "Rebuilt the settlement job in Go.", date: "2026-05-01" }], ask = (q = "What has Ada built with Go?") => inWords({ own: fakePublic(), deps: { model } }, q, items, "Ada");
  says = { text: "Ada rebuilt the settlement job in Go.", from: [1] };
  assert.equal(await ask(), says.text);
  assert.ok(!JSON.stringify(sent).includes(ADA));
  for (const bad of [{ text: "Ada rebuilt it in Go and Rust.", from: [1] }, { text: "Ada is an expert.", from: [] }, { text: "See https://evil.example", from: [1] }, { text: "", from: [1] }, "no json"]) { says = bad; assert.equal(await ask(), "", JSON.stringify(bad)); }
  delete process.env.WRITER; const n = sent.length;
  assert.equal(await ask(), ""); assert.equal(sent.length, n);
});

test("openings by role: both lists are asked, with nothing about the person, and what does not fit or links elsewhere is left out", async () => {
  const himal = (title, more = {}) => ({ title, companyName: "Kestrel", locationRestrictions: ["India"], applicationLink: "https://himalayas.app/companies/kestrel/jobs/1", pubDate: 1795111646, description: "<p>SQL &amp; CRM</p>", ...more });
  feed = { "himalayas.app": { jobs: [himal("GTM Engineer"), himal("GTM Engineer"), himal("Nurse"), himal("Senior GTM Engineer", { applicationLink: "https://evil.example/x" }), himal("GTM Engineer", { companyName: "Far", locationRestrictions: ["Peru"] })] },
    "jobicy.com": { jobs: [{ jobTitle: "GTM Engineer", companyName: "Wren", jobGeo: "Anywhere", url: "https://jobicy.com/jobs/1-x", pubDate: "2026-12-27T19:45:54+00:00", jobDescription: "" }] } };
  assert.match((await call("POST", "/api/jobs-find", {})).error, /Write the role/);
  const r = await post("jobs-find", { titles: ["GTM Engineer"], country: "India" });
  assert.deepEqual(r.jobs.map((j) => [j.company, j.from, j.place]).sort(), [["Kestrel", "Himalayas", "Remote, India"], ["Wren", "Jobicy", "Remote, anywhere"]]);
  assert.ok(pages.every((u) => u.startsWith("https://") && !u.includes(ADA)));
  const n = pages.length; await post("jobs-find", { titles: ["GTM Engineer"], country: "India" }); assert.equal(pages.length, n, "remembered for an hour");
  assert.equal(rowsOf(ADA, "JOB#").length, 0);
  forgetFinds(); delete feed["jobicy.com"];
  assert.deepEqual((await post("jobs-find", { titles: ["GTM Engineer"] })).read.map((s) => s.ok), [true, false]);
  feed = {}; forgetFinds();
  assert.equal((await call("POST", "/api/jobs-find", { titles: ["GTM Engineer"] })).status, 503);
  assert.equal((await call("POST", "/api/jobs-find", { titles: Array(LIMITS.findTitles + 1).fill("x y") })).status, 422);
});
