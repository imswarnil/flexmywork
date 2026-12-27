// Practice interviews: what is asked, when it is asked further, what is said about an answer, what is kept and for whom.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { LIMITS } from "../src/limits.mjs";
import { all } from "../src/store.mjs";
import { again, ask, look, readResume, weigh } from "../src/interview-words.mjs";
import { narrowed } from "../src/mcp/gate.mjs";
import { ADA, AWS_KEY, bob, caller, fakeFiles, fakePublic, fakeTable, jwks, logged, measured, rows, rowsOf } from "./fake.mjs";

const call = caller(makeHandler({ jwks, embed: async () => { throw new Error("no model is asked"); }, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic, filesFor: fakeFiles }));
const post = (route, body, who) => call("POST", `/api/${route}`, body, who), read = (route, who) => { const [path, id] = route.split("?id="); return call("GET", `/api/${path}`, null, who, id && { id }); };
const DOC = { name: "Backend", header: {}, sections: [
  { kind: "experience", items: [
    { title: "Engineer", org: "Acorn Bank", bullets: [{ text: "Cut the *nightly* import from 40 to 12 minutes with Go", from: { id: "" } }, { text: "Something I would rather not show anyone", hidden: true }] },
    { title: "Developer", org: "Birch Shop", bullets: [{ text: "Built the [returns page](https://example.com) used by the shops" }] }] },
  { kind: "education", items: [{ title: "BSc", org: "A School", bullets: [{ text: "A thesis nobody should ask about" }] }] },
  { kind: "projects", hidden: true, items: [{ title: "Old", bullets: [{ text: "A hidden project that is not in the resume" }] }] },
] };
const job = async (more = {}, who) => (await post("job", { title: "Backend Engineer", company: "Sample Cloud", text: "We use Go and PostgreSQL.\n- Run payment services with no downtime\n- Mentor other engineers in the payments team", ...more }, who)).job;
const entry = async (text, more = {}) => (await post("entry", { text, ...more })).entry;
beforeEach(() => { rows.clear(); delete process.env.PLAN_LIMITS; });

test("a resume is read as it was sent: nothing hidden, no school, no markup", () => {
  const r = readResume(DOC);
  assert.deepEqual(r.jobs, [{ title: "Engineer", org: "Acorn Bank" }, { title: "Developer", org: "Birch Shop" }]);
  assert.deepEqual(r.lines.map((l) => l.text), ["Cut the nightly import from 40 to 12 minutes with Go", "Built the returns page used by the shops"]);
  for (const bad of [null, {}, { sections: "x" }, { sections: [null, { kind: "experience", items: [null, { bullets: [null, { text: 4 }] }] }] }]) assert.deepEqual(readResume(bad).lines, []);
});

test("the questions stand on what is there, in the length asked for, and none comes twice", () => {
  const theme = (id, kind, title, ready = false) => ({ id, kind, title, ready, evidence: [{ entry: { id: "e1" } }] });
  const from = { job: { title: "Backend Engineer", company: "Sample Cloud" }, themes: [theme("skill:1", "skill", "Go", true), theme("skill:2", "skill", "Kafka"), theme("duty:1", "duty", "Run payment services")], resume: readResume(DOC), profile: { targetRole: "Staff Engineer" }, projects: [{ name: "Atlas", entries: ["e2"] }], recent: ["e3"] };
  for (const kind of ["mixed", "technical", "about"]) for (const count of [5, 8, 12]) for (const seed of ["a", "b", "c"]) {
    const qs = ask({ ...from, kind, count, seed });
    assert.equal(new Set(qs.map((q) => q.q)).size, qs.length, "none twice");
    assert.equal(qs.length, count, `${kind} ${count}`);
    assert.equal(qs.at(-1).type, "closing");
    if (kind !== "technical") assert.match(qs[0].q, /^Tell me about yourself/);
    assert.deepEqual(qs, ask({ ...from, kind, count, seed }), "the same seed asks the same");
  }
  const mixed = ask({ ...from, count: 5, seed: "a" });
  assert.equal(mixed.find((q) => q.skill)?.skill, "Kafka", "what is not marked ready comes first");
  assert.ok(ask({ ...from, count: 12, seed: "a" }).some((q) => q.q.includes("from Birch Shop to Acorn Bank")));
  const bare = ask({ job: { title: "Architect", company: "" }, count: 12 });
  assert.equal(bare.length, 12, "a posting with nothing in it still gives a practice");
  assert.ok(bare.some((q) => q.q === "Why do you want to be an Architect?"));
});

test("a story is asked further once, by what is missing in it", () => {
  const story = { type: "story" }, long = "The import was slow and people waited for it every single morning before they could start with anything else at all. ";
  assert.match(again(story, "I fixed it."), /say a little more/);
  assert.match(again(story, `${long}We rewrote it and our team shipped it.`), /You said we/);
  assert.match(again(story, `${long}I looked at every query and wrote them anew.`), /what came of it/);
  assert.match(again(story, `${long}I wrote the queries anew and it got faster for everybody.`), /number/);
  assert.equal(again(story, `${long}I wrote the queries anew and cut it from 40 to 12 minutes.`), null);
  assert.equal(again(story, ""), null, "passing is fine");
  assert.equal(again({ type: "about" }, "I am an engineer."), null);
});

test("an answer is only counted, never graded", () => {
  const w = weigh("Um, I basically cut the import, you know, from forty to twelve minutes.");
  assert.deepEqual([w.words, w.own, w.result, w.number, w.fillers.map((f) => f.word)], [13, true, true, true, ["um", "you know", "basically"]]);
  assert.equal(weigh("we did our part").team, true);
  const log = [{ id: "e1", text: "Moved the billing database to PostgreSQL without downtime" }];
  assert.deepEqual(look({ type: "story" }, "I moved our billing database over the weekend.", log).unsaid, []);
  const l = look({ type: "story" }, "I like tea.", log);
  assert.deepEqual(l.unsaid, ["e1"]);
  assert.ok(l.work.some((x) => x.startsWith("Your log has work")) && l.work.some((x) => x.startsWith("3 words")));
  assert.deepEqual(look({ type: "closing" }, "What does the first month look like?").work, []);
  assert.equal(look({ type: "closing" }, "No, nothing.").work.length, 1);
  assert.ok(!("score" in l));
});

test("a practice from the job, its resume and the log: started, answered, asked further, answered again", async () => {
  const e = await entry("Moved the payment service to Go and cut errors by half."), used = (await post("resume-doc", { doc: DOC, name: "For banks" })).resume;
  await post("resume-doc", { doc: { ...DOC, sections: [] }, name: "Newer" });
  const j = await job({ resumeId: used.id });
  const s = await post("interview-start", { jobId: j.id, kind: "mixed", count: 8 });
  assert.equal(s.status, 200, s.error);
  const { interview: i } = s;
  assert.deepEqual([i.resume, i.job, i.count, i.questions.length], [{ id: used.id, name: "For banks" }, { id: j.id, title: "Backend Engineer", company: "Sample Cloud" }, 8, 8]);
  assert.ok(i.questions.some((q) => q.q.startsWith("Your resume says:")));
  const go = i.questions.find((q) => q.backing.includes(e.id));
  assert.ok(go && i.entries.some((x) => x.id === e.id), "the entry behind a question is there");
  const story = i.questions.find((q) => q.type === "story");
  const a = await post("interview-answer", { id: i.id, question: story.id, text: "We did it." });
  assert.match(a.question.answer.again, /say a little more/);
  const b = await post("interview-answer", { id: i.id, question: story.id, more: "I wrote the new version, and errors dropped by half." });
  assert.deepEqual([b.question.answer.text, b.question.look.own, b.question.look.result, b.question.look.number], ["We did it.", true, true, true]);
  const back = (await read(`interview?id=${i.id}`)).interview;
  assert.equal(back.questions.find((q) => q.id === story.id).answer.more, "I wrote the new version, and errors dropped by half.");
  const c = await post("interview-answer", { id: i.id, question: story.id, text: "" });
  assert.deepEqual([c.question.answer.text, c.question.answer.more], ["", ""], "answering again writes over all of it");
  assert.equal((await post("interview-answer", { id: i.id, question: story.id, more: "x" })).status, 400);
  assert.equal((await post("interview-start", { jobId: j.id, resumeId: "" })).interview.resume, null, "or with no resume at all");
});

test("what a request may hold", async () => {
  const j = await job(), { interview: i } = await post("interview-start", { jobId: j.id });
  assert.equal(i.questions.length, 5);
  for (const bad of [{}, { jobId: "nope" }, { jobId: j.id, count: 6 }, { jobId: j.id, kind: "hard" }]) assert.equal((await post("interview-start", bad)).status, 400);
  for (const bad of [{ question: "q99" }, { question: "x" }, { id: "nope" }]) assert.equal((await post("interview-answer", { id: i.id, question: "q1", text: "x", ...bad })).status, 400);
  assert.equal((await post("interview-answer", { id: i.id, question: "q1", text: "a".repeat(LIMITS.interviewAnswer + 1) })).status, 422);
  assert.equal((await post("interview-answer", { id: i.id, question: "q1", text: `the key is ${AWS_KEY}` })).status, 422, "a key is never kept");
});

test("it is one person's own: nobody else, no connected tool, and not a word in the logs", async () => {
  const j = await job(), { interview: i } = await post("interview-start", { jobId: j.id });
  const lines = [];
  lines.push(...await logged(async () => { lines.push(...await measured(async () => {
    await post("interview-answer", { id: i.id, question: "q1", text: "A walnut nobody may read." });
    await post("interview-answer", { id: i.id, question: "q1", text: `walnut ${AWS_KEY}` });
  })); }));
  assert.equal((await read(`interview?id=${i.id}`, bob)).status, 400);
  assert.equal((await post("interview-answer", { id: i.id, question: "q1", text: "x" }, bob)).status, 400);
  await post("interview-remove", { id: i.id }, bob);
  assert.deepEqual((await read("interviews", bob)).interviews, []);
  assert.equal((await read("interviews")).interviews.length, 1);
  assert.ok(lines.length && !JSON.stringify(lines).includes("walnut") && !JSON.stringify(lines).includes(i.id));
  const areas = { log: true, projects: true, learning: true, jobs: true, resumes: true }, tool = narrowed(fakeTable(ADA), { areas, private: true });
  assert.equal((await all(tool, ADA, "JOB#")).length, 1, "a tool allowed everything reads the job");
  for (const kind of ["INTERVIEW#", "INTERVIEWSAID#"]) { assert.equal(rowsOf(ADA, kind).length, 1); assert.deepEqual(await all(tool, ADA, kind), [], "and never the practice"); }
});

test("only the newest are kept, one past its day is gone, and all of it is in the export and can be removed", async () => {
  const j = await job(), ids = [];
  for (let n = 0; n < LIMITS.interviews + 1; n += 1) {
    if (n % LIMITS.interviewsPerDay === 0) for (const k of [...rows.keys()].filter((x) => x.includes("|COUNT#"))) rows.delete(k);   // another day
    const s = await post("interview-start", { jobId: j.id }); assert.equal(s.status, 200, s.error); ids.push(s.interview.id);
    await post("interview-answer", { id: s.interview.id, question: "q1", text: `Answer ${n}` });
    await new Promise((ok) => setTimeout(ok, 2));
  }
  const kept = (await read("interviews")).interviews.map((x) => x.id);
  assert.deepEqual(kept, ids.slice(1).reverse());
  assert.equal(rowsOf(ADA, `INTERVIEWSAID#${ids[0]}#`).length, 0, "its answers went with it");
  const out = await read("export");
  assert.equal(out.interviews.length, LIMITS.interviews);
  assert.ok(JSON.stringify(out.interviews).includes(`Answer ${LIMITS.interviews}`));
  rows.get(`USER#${ADA}|INTERVIEW#${ids[1]}`).expiresAt = Math.floor(Date.now() / 1000) - 1;
  assert.equal((await read(`interview?id=${ids[1]}`)).status, 400);
  assert.equal((await post("interview-remove", { id: ids[2] })).status, 200);
  assert.equal((await read("interviews")).interviews.length, LIMITS.interviews - 2);
  for (const r of rowsOf(ADA, "INTERVIEWSAID#")) assert.ok(r.expiresAt > 0, "every answer has its last day");
  for (;;) { const r = await post("interview-start", { jobId: j.id }); if (r.status !== 200) { assert.equal(r.status, 429); break; } }
});

test("Prepare keeps the common questions, what they want to ask and how it went, and says which interview has a day", async () => {
  const j = await job(), note = (b) => post("prepare-note", { jobId: j.id, ...b });
  await note({ themeId: "about:self", note: "I build payment systems." }); await note({ themeId: "about:self", ready: true });
  await note({ themeId: "ask", note: "Who would I work with?\nWhat is hard right now?" });
  await note({ date: "2027-03-01" });
  const { prepare: p } = await note({ themeId: "after", note: "They asked about Go." });
  assert.deepEqual([p.common.length, p.common[0].note, p.common[0].ready, p.ask.split("\n").length, p.after], [4, "I build payment systems.", true, 2, "They asked about Go."]);
  assert.deepEqual((await read("prep-dates")).dates, { [j.id]: "2027-03-01" });
  assert.deepEqual((await read("prep-dates", bob)).dates, {});
  assert.equal((await note({ themeId: "about:other", note: "x" })).status, 400);
});
