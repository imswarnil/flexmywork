// Upskill, what the log shows of each skill, and strengths: one item per name, reasons kept, only the person's own rows.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { rows, fakeTable, jwks, ADA, BOB, ada, bob, AWS_KEY, rowsOf, caller, connected } from "./fake.mjs";

console.log = () => {};
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), signalsTable: () => ({ send: async () => ({}) }) });
const call = caller(handler);
const get = (route, who = ada) => call("GET", `/api/${route}`, null, who), post = (route, body, who = ada) => call("POST", `/api/${route}`, body, who);
beforeEach(() => rows.clear());

test("an upskill item: made, changed, ticked, done and removed", async () => {
  const made = await post("upskill", { name: "  Kubernetes ", reasons: [{ kind: "self", label: "I want to" }], steps: [{ text: "Run one service" }, { text: "Break it" }], owner: BOB });
  assert.equal(made.status, 200, made.text);
  const { item } = made;
  assert.deepEqual([item.kind, item.name, item.status, item.icon, item.reasons, item.steps.map((s) => s.done), made.merged, "owner" in item], ["skill", "Kubernetes", "planned", "kubernetes", [{ kind: "self", label: "I want to" }], [false, false], false, false]);
  assert.match(item.skillId, /^[0-9a-f]{16}$/);
  const doing = (await post("upskill", { id: item.id, status: "doing", steps: [{ ...item.steps[0], done: true }, { id: item.steps[1].id, text: "Break it well" }], hours: 2.3 })).item;
  assert.deepEqual([doing.status, !!doing.startedAt, doing.steps.map((s) => [s.id, s.done, !!s.doneAt]), doing.hours], ["doing", true, [[item.steps[0].id, true, true], [item.steps[1].id, false, false]], 2.25]);
  const kept = (await post("upskill", { id: item.id, steps: doing.steps.map(({ id, text }) => ({ id, text })) })).item;
  assert.deepEqual([kept.steps[0].done, kept.steps[0].doneAt], [true, doing.steps[0].doneAt], "a tick stays when it is not said");
  const done = (await post("upskill", { id: item.id, status: "done" })).item;
  assert.ok(done.doneAt && done.startedAt);
  assert.equal((await post("upskill", { id: item.id, status: "doing" })).item.doneAt, "");
  assert.equal((await post("upskill", { id: item.id, hours: null })).item.hours, null);
  assert.deepEqual([(await get("upskill")).items.length, (await get("upskill", bob)).items.length], [1, 0]);
  assert.equal((await post("upskill", { id: item.id, notes: "mine" }, bob)).status, 400, "another person's item is not there");
  assert.equal((await post("upskill-remove", { id: item.id }, bob)).status, 200);
  assert.equal((await get("upskill")).items.length, 1, "and is not removed by them");
  await post("upskill-remove", { id: item.id });
  assert.equal(rowsOf(ADA, "LEARN#").length, 0);
});

test("a name that is already there takes the new reason instead of being made twice", async () => {
  const job = (n) => ({ kind: "job", id: `20261225T10150012${n}Z-1a2b3c4d5e6f`, label: `Job ${n}` });
  const one = (await post("upskill", { name: "Postgres", reasons: [job(1)], notes: "read the manual" })).item;
  await post("upskill", { id: one.id, status: "doing" });
  const two = await post("upskill", { name: "postgresql", reasons: [job(1), job(2)], status: "planned", target: "2027-06", notes: "other" });
  assert.deepEqual([two.merged, two.item.id, two.item.name, two.item.status, two.item.reasons.map((r) => r.label), two.item.target, two.item.notes], [true, one.id, "Postgres", "doing", ["Job 1", "Job 2"], "2027-06", "read the manual"]);
  assert.equal((await post("upskill", { name: "Postgres", kind: "certificate" })).merged, false, "a certificate of that name is another thing");
  const other = (await post("upskill", { name: "Kafka" })).item;
  assert.equal((await post("upskill", { id: other.id, name: "PostgreSQL" })).status, 422, "nor renamed into one that is there");
  for (let n = 0; n < LIMITS.upskillReasons + 3; n += 1) await post("upskill", { name: "Kafka", reasons: [{ kind: "self", label: `why ${n}` }] });
  assert.equal((await get("upskill")).items.find((i) => i.id === other.id).reasons.length, LIMITS.upskillReasons);
});

test("a certificate: topics, exam day, practice and result; what cannot be used is refused", async () => {
  const { item } = await post("upskill", { kind: "certificate", name: "Cloud practitioner", provider: "The provider", examDate: "2027-03-10", topics: [{ text: "Storage" }], practice: [{ date: "2026-12-20", text: "Mock one", hours: 1.5 }], links: ["https://example.com/guide"] });
  assert.deepEqual([item.examDate, item.topics[0].text, item.practice, item.icon, item.skillId], ["2027-03-10", "Storage", [{ date: "2026-12-20", text: "Mock one", hours: 1.5 }], undefined, undefined]);
  assert.equal((await post("upskill", { id: item.id, result: "passed", status: "done" })).item.result, "passed");
  for (const bad of [{}, { name: " " }, { name: "A", kind: "hobby" }, { name: "A", status: "later" }, { name: "A", examDate: "2027-03" }, { name: "A", examDate: "2027-02-30" }, { name: "A", target: "soon" }, { name: "A", reasons: [{ kind: "boss", label: "x" }] },
    { name: "A", reasons: [{ kind: "job", label: "" }] }, { name: "A", steps: [{ text: "" }] }, { name: "A", steps: "all" }, { name: "A", links: ["javascript:alert(1)"] }, { name: "A", practice: [{ text: "no day" }] }, { name: "A", hours: -1 }, { name: "A", result: "maybe" }, { name: "A", notes: `key ${AWS_KEY}` },
    { name: "A", topics: Array.from({ length: LIMITS.upskillTopics + 1 }, () => ({ text: "t" })) }]) assert.equal((await post("upskill", bad)).status, 422, JSON.stringify(bad).slice(0, 60));
  assert.equal((await post("upskill", { id: "PROFILE", name: "A" })).status, 400);
  assert.equal(rowsOf(ADA, "LEARN#").length, 1);
});

test("ideas say why: the jobs, dream roles and goals that ask, and nothing the log shows, the list knows or is already planned", async () => {
  await post("entry", { text: "Moved the API to Docker." });
  await post("skill", { name: "Terraform", level: "advanced" });
  await post("skill", { name: "Public speaking", wantToLearn: true });
  const a = (await post("job", { title: "Platform engineer", company: "Acme", requirements: ["Kubernetes", "Docker", "Terraform"] })).job, b = (await post("job", { title: "SRE", requirements: ["k8s", "Kafka"] })).job;
  await post("job", { title: "Old one", requirements: ["Kafka"], status: "closed" });
  await post("goal", { title: "Lead platform", skills: ["Kubernetes"] });
  const { ideas } = await get("upskill-ideas");
  assert.deepEqual(ideas.map((i) => [i.name, i.reasons.length]), [["Kubernetes", 3], ["Kafka", 1], ["Public speaking", 1]]);
  const [k8s, , speak] = ideas;
  assert.deepEqual(k8s.reasons.map((r) => [r.kind, r.id === undefined, r.label]).sort(), [["goal", false, "Lead platform"], ["job", false, "Platform engineer at Acme"], ["job", false, "SRE"]]);
  assert.ok(k8s.reasons.some((r) => r.id === a.id) && k8s.reasons.some((r) => r.id === b.id));
  assert.deepEqual(speak.reasons.map((r) => r.kind), ["self"]);
  assert.equal((await post("upskill", { name: k8s.name, reasons: k8s.reasons })).item.reasons.length, 3, "an idea's reasons go straight in");
  assert.ok(!(await get("upskill-ideas")).ideas.some((i) => i.name === "Kubernetes"));
  assert.deepEqual((await get("upskill-ideas", bob)).ideas, []);
});

test("a skill has a group and a note, and an old row reads the same", async () => {
  rows.set(`USER#${ADA}|SKILL#0123456789abcdef`, { pk: `USER#${ADA}`, sk: "SKILL#0123456789abcdef", id: "0123456789abcdef", name: "Oldest", level: "expert", handsOn: true, lastUsed: "2024-03" });
  assert.deepEqual((({ level, handsOn, lastUsed, group, note }) => [level, handsOn, lastUsed, group, note])((await get("skills")).skills[0]), ["expert", true, "2024-03", "", ""]);
  const one = (await post("skill", { name: "Negotiation", group: "interpersonal", note: "Two supplier contracts.\n\n\n\nBoth renewed." })).skill;
  assert.deepEqual([one.group, one.note], ["interpersonal", "Two supplier contracts.\n\nBoth renewed."]);
  assert.deepEqual([(await post("skill", { name: "Negotiation", group: "", note: "" })).skill].map((s) => [s.group, s.note]), [["", ""]]);
  for (const bad of [{ group: "magic" }, { note: 5 }, { note: "n".repeat(LIMITS.skillNote + 1) }, { note: AWS_KEY }]) assert.equal((await post("skill", { name: "Negotiation", ...bad })).status, 422);
});

test("evidence: counts, last day, projects and the person's own line; found skills are only suggested, and one set aside stays aside", async () => {
  const p = (await post("project", { name: "Atlas", summary: "A map. Drawn with React." })).project;
  await post("skill", { name: "Docker" }); await post("skill", { name: "Leadership" });
  await post("entry", { text: "Quiet day. Packed the API with Docker. Then lunch.", date: "2026-11-02", projectId: p.id });
  await post("entry", { text: "Docker again, with Terraform.", date: "2026-12-01", private: true });
  await post("entry", { text: "Showed a new joiner around.", kind: "helped", date: "2026-10-01" });
  const out = await get("skill-evidence"), by = new Map((await get("skills")).skills.map((s) => [s.name, out.skills.find((x) => x.id === s.id)]));
  const docker = by.get("Docker");
  assert.deepEqual([docker.count, docker.first, docker.last, docker.projects, docker.lines.map((l) => l.text)], [2, "2026-11-02", "2026-12-01", [{ id: p.id, name: "Atlas" }], ["Docker again, with Terraform.", "Packed the API with Docker."]]);
  assert.deepEqual([by.get("Leadership").count, by.get("Leadership").lines], [0, []]);
  assert.deepEqual(out.found.map((f) => [f.name, f.count]), [["Terraform", 1]]);
  assert.deepEqual([out.helped.count, out.helped.lines[0].text], [1, "Showed a new joiner around."]);
  assert.equal((await get("skills")).skills.some((s) => s.name === "Terraform"), false, "nothing was added");
  await post("skill-ignore", { name: "terraform", ignore: true });
  assert.deepEqual([(await get("skill-evidence")).found, (await get("skill-evidence")).ignored], [[], ["terraform"]]);
  await post("skill-ignore", { name: "Terraform", ignore: false });
  assert.equal((await get("skill-evidence")).found.length, 1);
  assert.equal((await post("skill-ignore", { name: "Terraform" })).status, 400);
  assert.deepEqual((await get("skill-evidence", bob)).skills, []);
});

test("strengths are the person's own, are in their export, and no tool can read them or the upskill list", async () => {
  const s = (await post("strength", { kind: "strength", title: "Calm in an outage", proof: [{ text: "Led the review.", date: "2026-12-01" }], skills: ["On-call"] })).strength;
  const w = (await post("strength", { kind: "work", title: "Saying no", doing: "I ask for a day before I answer." })).strength;
  await post("upskill", { name: "Hidden plan" });
  assert.equal((await get("skills")).skills.length, 0, "a skill named here does not join the list");
  assert.deepEqual([(await get("strengths")).strengths.map((x) => x.title).sort(), (await get("strengths", bob)).strengths], [["Calm in an outage", "Saying no"], []]);
  assert.equal((await post("strength", { id: w.id, doing: "" })).strength.doing, "");
  for (const bad of [{}, { kind: "strength" }, { kind: "flaw", title: "x" }, { kind: "work", title: "x", proof: [{ text: "" }] }, { kind: "work", title: "x", proof: [{ text: "a", entryId: "PROFILE" }] }]) assert.equal((await post("strength", bad)).status, 422, JSON.stringify(bad));
  const copy = await get("export");
  assert.deepEqual([copy.strengths.length, copy.upskill.length, copy.skillsIgnored], [2, 1, []]);
  const t = connected(ADA);
  for (const path of ["skills", "goals", "overview"]) {
    const res = await handler({ requestContext: { http: { method: "GET" } }, rawPath: `/api/v1/${path}`, headers: { authorization: `Bearer ${t}` } });
    assert.equal(res.statusCode, 200, path);
    assert.ok(!/Calm in an outage|Saying no|Hidden plan/.test(res.body), path);
  }
  await post("strength-remove", { id: s.id });
  assert.equal(rowsOf(ADA, "STRENGTH#").length, 1);
});
