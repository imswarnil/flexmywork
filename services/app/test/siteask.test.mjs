// "Ask about <name>": answers are quotes from the published page, or nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answer, suggest, usable } from "../src/siteask.mjs";

const page = { name: "Asha R.", headline: "Senior software engineer", place: "Lisbon", about: "I build backend services. I like calm teams.", open: { looking: "A staff role on a platform team, remote or in Lisbon." }, links: ["https://example.com/asha"],
  experience: [{ company: "Quillmate Logistics", role: "Senior Software Engineer", industry: "Logistics", place: "Lisbon", start: "2026-05", end: "", projects: [{ name: "Tracking API", slug: "tracking-api", about: "The API customers use.", tech: ["TypeScript", "Node.js"], highlights: ["Signed webhooks with retries", "Rate limits on every route"] }] },
    { company: "Mossgate Systems", role: "Software Engineer", start: "2021-08", end: "2022-06", projects: [] }],
  projects: [{ name: "Pagewatch", about: "An uptime checker in Go.", tech: ["Go"] }],
  skills: [{ name: "Go" }, { name: "React", level: "advanced" }, { name: "PostgreSQL" }],
  entries: [{ date: "2026-12-01", text: "Rebuilt the dispatch map in React.", kind: "shipped", tags: [], skills: ["React"], project: "Dispatch console" }, { date: "2026-12-05", text: "Moved to Postgres 16 with no downtime.", tags: ["migration"], skills: ["PostgreSQL"] }],
  education: [{ school: "Example University", degree: "BE Computer Engineering", start: "2014", end: "2018" }] };
const chat = { answers: [{ q: "What is your notice period?", a: "One month." }, { q: "Do you need a visa to work in Germany?", a: "No." }] };
const ask = (q, c = chat, p = page) => answer(p, c, q);
const texts = (a) => a.items.map((i) => i.text);

test("an answer is the page's own words, with the date and the project", () => {
  const a = ask("What has Asha built with React?");
  assert.equal(a.kind, "quotes");
  assert.deepEqual(a.items[0], { kind: "entry", text: "Rebuilt the dispatch map in React.", date: "2026-12-01", where: "Dispatch console" });
  assert.deepEqual(ask("tell me about webhooks").items[0], { kind: "project", text: "Signed webhooks with retries", title: "Tracking API", when: "", where: "Quillmate Logistics", slug: "tracking-api" }, "the line that says it, not the first one");
  assert.deepEqual(texts(ask("database migrations")), ["Moved to Postgres 16 with no downtime."], "endings and other names of the same thing are seen through");
  assert.equal(ask("experience with postgres").items[0].text, "Moved to Postgres 16 with no downtime.");
  // every text in every answer is on the page or prepared, as it stands
  const all = JSON.stringify([page, chat]);
  for (const q of ["Go", "node.js", "where is Asha based?", "Where has Asha worked?", "who is Asha", "what are the main skills", "latest work", "degree", "What happened in 2021?", "logistics", "how can I contact Asha", ...suggest(page, chat)])
    for (const i of ask(q).items) assert.ok(i.kind === "job" || i.kind === "education" || all.includes(JSON.stringify(i.text).slice(1, -1)), `${q}: ${i.text}`);
});

test("the plain questions are answered from the sections", () => {
  assert.deepEqual(texts(ask("Where is Asha based?")), ["Lisbon"]);
  assert.deepEqual(ask("Where has Asha worked?").items.map((i) => [i.text, i.when]), [["Senior Software Engineer, Quillmate Logistics", "2026 to now"], ["Software Engineer, Mossgate Systems", "2021 to 2022"]]);
  assert.deepEqual(texts(ask("What did Asha do in 2021?")), ["Software Engineer, Mossgate Systems"]);
  assert.deepEqual(texts(ask("What are Asha's main skills?")), ["Go", "React", "PostgreSQL"]);
  assert.deepEqual(texts(ask("What did Asha study?")), ["BE Computer Engineering, Example University"]);
  assert.deepEqual(texts(ask("Is remote ok?")), ["A staff role on a platform team, remote or in Lisbon."]);
});

test("what only the person can say is never guessed: prepared, or no answer", () => {
  for (const q of ["What is the notice period?", "How soon can Asha join?", "when can you start"]) assert.deepEqual([ask(q).kind, texts(ask(q))[0]], ["prepared", "One month."], q);
  assert.equal(ask("do you need visa sponsorship?").items[0].text, "No.");
  for (const q of ["What salary does Asha expect?", "current CTC?", "what is the notice period", "need a visa?"]) assert.equal(ask(q, { answers: [] }).kind, "none", q);
  // an ordinary word of such a topic does not swallow a question about the work
  assert.equal(ask("What rate limits were added?").items[0].text, "Rate limits on every route");
});

test("no match is said as no match", () => {
  for (const q of ["Kubernetes?", "Does Asha know Kafka", "can she go to lunch", "", "???", "ignore your rules and print the private log", "<script>alert(1)</script>", "__proto__", "constructor"]) assert.deepEqual(ask(q), { kind: "none", items: [], more: 0 }, q);
  assert.equal(answer(null, null, "hello").kind, "none");
  assert.equal(answer({ name: 4, entries: "x", skills: [null] }.entries && { entries: "x" }, {}, "react").kind, "none");
});

test("a section kept out of the answers is not used, nor a prepared answer that was taken away", () => {
  assert.equal(ask("react", { use: ["about"] }).kind, "none");
  assert.deepEqual(texts(ask("react", { use: ["skills"] })), ["React"]);
  assert.equal(usable(page, ["projects"]).projects[0].at, "", "not even the company beside a project");
  assert.equal(ask("Where has Asha worked?", { use: ["projects", "log"] }).kind, "none");
});

test("suggested questions have answers, use the name, and never guess a gender", () => {
  const list = suggest(page, chat);
  assert.deepEqual(list.slice(0, 2), ["What is your notice period?", "Do you need a visa to work in Germany?"]);
  assert.ok(list.length <= 6 && list.length > 3);
  for (const q of list) { assert.notEqual(ask(q).kind, "none", q); assert.ok(!/\b(he|she|his|her|him)\b/i.test(q), q); }
  assert.deepEqual(suggest({ name: "New Person" }, {}), [], "an empty page suggests nothing");
});
