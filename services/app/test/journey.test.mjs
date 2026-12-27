// What fits a person (match.mjs), the plan to a job and how it measures itself (journey.mjs), openings read again by
// themselves (watch.mjs), and the days up to an interview (prepare.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { score, titleFit, wants } from "../src/match.mjs";
import { careersLink } from "../src/careers.mjs";
import { readOpenings } from "../src/watch.mjs";
import { daysOf } from "../src/prepare-days.mjs";
import { rows, fakeTable, jwks, ADA, bob, caller } from "./fake.mjs";

console.log = () => {};
let page = "", reads = 0;
const handler = makeHandler({ jwks, tableFor: fakeTable, fetchPage: async (url) => { reads += 1; return { url, html: page }; }, fetchBoard: async () => { throw new Error("down"); }, fetchIcon: async () => null });
const call = caller(handler);
const want = (titles, more = {}) => ({ titles, keywords: [], exclude: [], place: "", ...more });
const fits = (title, wanted, more, text, place) => score({ title, text, place }, want(wanted, more)).match;

test("a title fits by the kind of work, not by a word it happens to share", () => {
  for (const [title, wanted] of [["Senior Salesforce Engineer", "Salesforce Developer"], ["Backend Engineer II", "Software Engineer"], ["Full-Stack Developer", "Fullstack Engineer"], ["Manager, Customer Success", "Customer Success Manager"],
    ["SDE II", "Engineer"], ["Software Engineer, Payments", "Software Engineer"], ["Registered Nurse - Night Shift", "Nurse"], ["Sr. Data Analyst", "Data Analyst"]]) assert.ok(fits(title, [wanted]), `${title} for ${wanted}`);
  for (const [title, wanted] of [["Product Designer", "Product Manager"], ["Software Engineer", "Salesforce Developer"], ["Engineering Manager", "Software Engineer"], ["Sales Engineer", "Backend Engineer"], ["Senior Accountant", "Senior Engineer"],
    ["Office Manager", "Product Manager"], ["Data Center Technician", "Data Analyst"]]) assert.ok(!fits(title, [wanted]), `${title} is not ${wanted}`);
  assert.equal(titleFit("Anything", "").part, 0);
});

test("words to leave out, the place, and words in the text count", () => {
  assert.ok(!fits("Backend Engineer, Intern", ["Backend Engineer"], { exclude: ["Intern"] }));
  assert.ok(!fits("Backend Engineer", ["Backend Engineer"], { place: "Pune, Remote" }, "", "Berlin"));
  assert.ok(fits("Backend Engineer", ["Backend Engineer"], { place: "Pune, Remote" }, "", "Remote, India"));
  assert.ok(fits("Backend Engineer", ["Backend Engineer"], { place: "Pune" }, "", ""), "one that does not say where stays");
  assert.deepEqual(score({ title: "Something Else", text: "We build payments in the open" }, want([], { keywords: ["Payments"] })).matched, ["payments"]);
  assert.ok(!fits("Something Else", [], { keywords: ["Payments"] }));
});

test("with no titles named, who the person is decides", () => {
  const companies = [{ role: "Nurse", end: "" }, { role: "Trainee", end: "2020-01" }];
  assert.deepEqual(wants({}, { profile: { targetRole: "Ward Manager" }, companies }).titles, ["Ward Manager"]);
  assert.deepEqual([wants({}, { companies }).titles, wants({}, { companies }).from], [["Nurse"], "work"]);
  assert.deepEqual(wants({ titles: ["Doctor"] }, { companies }).titles, ["Doctor"]);
  assert.deepEqual(wants({}, {}).titles, []);
});

test("a company's front page leads to its openings, one step and only on its own site", async () => {
  const html = '<a href="/">Home</a><a href="/about">About us</a><a href="/careers">Careers</a><a href="https://evil.example/jobs">Open jobs</a>';
  assert.equal(careersLink(html, "https://acme.example/"), "https://acme.example/careers");
  assert.equal(careersLink('<a href="https://jobs.lever.co/acme">View open roles</a>', "https://acme.example/"), "https://jobs.lever.co/acme");
  assert.equal(careersLink('<a href="https://acme.example/careers#x">Careers</a>', "https://acme.example/careers"), "");
  const asked = [], deps = { fetchPage: async (url) => { asked.push(url); return { url, html: url.endsWith("/careers") ? '<a href="/careers">Careers</a><a href="/jobs/1">Nurse</a><a href="/jobs/2">Porter Technician</a>' : html }; } };
  const out = await readOpenings(deps, "https://acme.example/");
  assert.deepEqual([out.found.length, out.page, asked.length], [2, "https://acme.example/careers", 2]);
});

const OPEN = (...titles) => titles.map((t, i) => `<a href="/jobs/${i + 1}">${t}</a>`).join("");
test("lists are read again when the app is opened, only what fits is kept, and what is new is told once", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() - 12 * 86400000 });
  await call("POST", "/api/me", { targetRole: "Backend Engineer" });
  const { watch } = await call("POST", "/api/watch", { company: "Fjordline", url: "https://fjordline.example/careers", exclude: ["Intern"], place: "" });
  await call("POST", "/api/watch", { company: "No page yet" });
  page = OPEN("Backend Engineer", "Backend Engineer Intern", "Product Designer", "Office Manager");
  assert.deepEqual(await call("POST", "/api/watch-refresh", {}).then(({ read, fresh }) => [read, fresh]), [1, 1]);
  const [first] = (await call("GET", "/api/watches")).watches.filter((w) => w.id === watch.id);
  assert.deepEqual([first.findings.map((f) => f.title), first.listed], [["Backend Engineer"], 4]);
  const before = reads;
  assert.equal((await call("POST", "/api/watch-refresh", {})).read, 0, "not again the same day");
  assert.equal(reads, before);
  t.mock.timers.tick(3 * 86400000);
  page = OPEN("Backend Engineer", "Senior Backend Engineer", "Product Designer", "Office Manager");
  assert.deepEqual(await call("POST", "/api/watch-refresh", {}).then(({ read, fresh }) => [read, fresh]), [1, 1]);
  const { notifications } = await call("GET", "/api/notifications");
  assert.deepEqual(notifications.filter((n) => n.kind === "match").map((n) => n.body), ["Senior Backend Engineer", "Backend Engineer"]);
  assert.equal((await call("POST", "/api/watch-refresh", {}, bob)).read, 0, "nobody else's are touched");
});

test("a plan is proposed and not saved, then saved as a goal that measures itself", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() - 86400000 });
  await call("POST", "/api/job", { title: "Platform Engineer", company: "Fjordline", text: "You know Kubernetes and Terraform.", requirements: ["Kubernetes in production"] });
  const { draft, basis } = await call("POST", "/api/plan-draft", { situation: "service-to-product", role: "Platform Engineer", hours: 8 });
  assert.ok(basis.missing.some((m) => m.name === "Kubernetes" && m.where[0] === "Platform Engineer, Fjordline"));
  assert.equal([...rows.keys()].filter((k) => k.startsWith(`USER#${ADA}|GOAL#`)).length, 0, "nothing is saved yet");
  assert.ok(draft.steps.length > 12 && draft.steps.every((s) => s.due > new Date().toISOString().slice(0, 10) && s.due <= draft.target && draft.phases[s.phase]));
  assert.deepEqual([...draft.steps.map((s) => s.phase)].sort((a, b) => a - b), draft.steps.map((s) => s.phase), "in order");
  for (const situation of ["first-job", "laid-off", "grow", "change-field", "return"]) assert.equal((await call("POST", "/api/goal", (await call("POST", "/api/plan-draft", { situation })).draft)).status, 200, situation);
  assert.equal((await call("POST", "/api/plan-draft", { situation: "rich" })).status, 422);
  assert.equal((await call("POST", "/api/plan-draft", { situation: "grow", target: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10) })).status, 422);

  const { goal } = await call("POST", "/api/goal", draft), step = (g, by) => g.steps.find((s) => s.measure?.by === by);
  const read = async () => (await call("GET", "/api/journeys")).goals.find((g) => g.id === goal.id);
  assert.deepEqual([step(await read(), "entries").now, step(await read(), "entries").done], [0, false]);
  t.mock.timers.tick(60000);
  for (let i = 0; i < 3; i++) await call("POST", "/api/entry", { text: `Set up Kubernetes for team ${i}`, kind: "shipped", date: "2026-11-05" });
  const now = await read();
  assert.deepEqual([step(now, "entries").now, step(now, "entries").done], [3, false], "old work written down now counts");
  assert.deepEqual([now.steps.find((s) => s.measure?.of === "Kubernetes").done, step(now, "numbers").now], [true, 3]);
  const plain = now.steps.find((s) => !s.measure);
  const ticked = (await call("POST", "/api/goal-step", { id: goal.id, stepId: plain.id, done: true })).goal.steps.find((s) => s.id === plain.id);
  assert.deepEqual([ticked.done, ticked.due, ticked.phase], [true, plain.due, plain.phase], "a tick keeps the day and the part");
  const renamed = (await call("POST", "/api/goal", { id: goal.id, steps: now.steps.map((s) => ({ id: s.id, text: s.text })) })).goal;
  assert.deepEqual(renamed.steps.map((s) => s.due), now.steps.map((s) => s.due), "a tool that only knows words does not lose the rest");
  assert.deepEqual((await call("GET", "/api/journeys", undefined, bob)).goals, []);
  for (const bad of [{ measure: { by: "constructor", need: 1 } }, { measure: { by: "entries", need: 0 } }, { due: "soon" }, { phase: 99 }]) assert.equal((await call("POST", "/api/goal", { title: "T", steps: [{ text: "s", ...bad }] })).status, 422, JSON.stringify(bad));
  const { fits: list } = await call("GET", "/api/jobs-fit");
  assert.deepEqual([list[0].have, list[0].missing, list[0].percent], [["Kubernetes"], ["Terraform"], 50]);
});

test("an interview date spreads what is left over the days before it", async (t) => {
  const theme = (id, n = 0, ready = false) => ({ id, ready, evidence: Array(n) }), checks = [{ id: "company" }, { id: "questions", done: true }, { id: "link" }, { id: "notes" }];
  assert.deepEqual(daysOf("2027-03-04", [theme("a", 2), theme("b"), theme("c", 1, true)], checks, "2027-03-01"), [{ date: "2027-03-01", items: ["b"] }, { date: "2027-03-02", items: ["a"] }, { date: "2027-03-03", items: ["company"] }, { date: "2027-03-04", items: ["link", "notes"] }]);
  assert.deepEqual([daysOf("", [], checks), daysOf("2027-02-01", [], checks, "2027-03-01")], [[], []]);
  assert.deepEqual(daysOf("2027-03-01", [theme("a")], checks, "2027-03-01"), [{ date: "2027-03-01", items: ["a", "company", "link", "notes"] }]);
  const { jobs } = await call("GET", "/api/jobs"), date = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const { prepare } = await call("POST", "/api/prepare-note", { jobId: jobs[0].id, date });
  assert.equal(prepare.date, date);
  const id = prepare.themes[0].id, done = (await call("POST", "/api/prepare-note", { jobId: jobs[0].id, themeId: id, ready: true })).prepare;
  assert.deepEqual([done.themes[0].ready, done.days.some((d) => d.items.includes(id))], [true, false]);
  assert.equal((await call("POST", "/api/prepare-note", { jobId: jobs[0].id, date: "tomorrow" })).status, 422);
});

test("an employer's own name is no skill to learn, and is one anywhere else", async () => {
  const { asksOf, skillFinder } = await import("../src/plan.mjs");
  const finder = skillFinder([], []), text = "GitLab is hiring. You know Kubernetes and GitLab.";
  assert.deepEqual([...asksOf(finder, text, "GitLab, Inc.").values()], ["Kubernetes"]);
  assert.deepEqual([...asksOf(finder, text, "Example Co").values()].sort(), ["GitLab", "Kubernetes"]);
});
