// The parts of the resume builder that decide something: where a line lands, which figures are offered, what could go,
// where a word of a job stands, and what a program finds. Also that new kinds of rows never print half said.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { strFromU8, unzipSync } from "fflate";

registerHooks({ resolve(name, context, next) {
  if (name === "@/lib/analytics") return { url: "data:text/javascript,export const track = () => {};", shortCircuit: true };
  if (name.startsWith("@/data/")) return next(new URL(`../src/data/${name.slice(7)}.ts`, import.meta.url).href, context);
  return next(name.startsWith("./") && !/\.\w+$/.test(name) ? `${name}.ts` : name, context);
} });
const D = await import("../src/data/resume-doc.ts"), W = await import("../src/data/resume-widgets.ts"), A = await import("../src/data/resume-advice.ts"), F = await import("../src/data/resume-figures.ts"), L = await import("../src/data/resume-layout.ts"), Fit = await import("../src/data/resume-fit.ts");
const { docxOf } = await import("../src/components/resume/docx.ts");

const nobody = { name: "", headline: "", place: "", about: "", links: [], companies: [], projects: [], skills: [], skillRows: [], entries: [], privateCount: 0 };
const line = (id, text, more) => ({ id, text, ...more }), job = (id, org, start, end, bullets, more) => D.item({ id, title: "Engineer", org, start, end, bullets, ...more });
const make = (...sections) => { const doc = D.blankDoc(nobody, "wove"); doc.sections = sections.map((s) => ({ ...D.makeSection(s.kind, nobody), text: "", items: [], bullets: [], ...s })); return doc; };
const widget = (id, source = nobody, doc = make()) => W.makeWidget(W.WIDGETS.find((w) => w.id === id), doc, source);

test("an entry dropped on a job lands where it was let go, keeps where it came from, and uses up a blank line", () => {
  const doc = make({ id: "s", kind: "experience", items: [job("i", "Paper Co", "2020", "", [line("a", "First"), line("z", ""), line("h", "Hidden", { hidden: true }), line("b", "Second")])] });
  const e = { id: "e1", text: "Moved a job", date: "2021-02-03", tags: [] }, list = () => doc.sections[0].items[0].bullets;
  D.placeLine(doc, D.fromEntry(e), "s", "i", "b");
  assert.deepEqual(list().map((b) => b.text), ["First", "Hidden", "Moved a job", "Second"], "what is hidden is not lost");
  assert.equal(list().find((b) => b.text === "Moved a job").from.id, "e1");
  assert.ok(D.usedEntries(doc).has("e1"));
  D.placeLine(doc, line("n", "Last"), "s", "i", null);
  assert.equal(list().at(-1).id, "n");
  D.placeLine(doc, line("x", "Nowhere"), "gone", null, null);
});

test("a figure is only ever what the person wrote, never a year, a date or a lone digit", () => {
  const n = (t) => F.figuresIn(t).map((f) => f.number);
  assert.deepEqual(n("Cut the export from 40 minutes to 6 minutes for 1,200 users"), ["40 minutes to 6 minutes", "1,200 users"]);
  assert.deepEqual(n("Raised sales by 18% in 2024, with 3 people"), ["18%", "3 people"]);
  assert.deepEqual(n("Released v2 on 12/05/2024 at 10:30, in 2019 to 2021, one of 4"), []);
  assert.deepEqual(n("Saved $2.5m and £300 a week"), ["$2.5m", "£300"]);
  assert.deepEqual(n("Moved to EC2, COVID-19, S3 and 99.95% uptime"), ["99.95%"]);
  assert.deepEqual(F.figuresIn("Answered 300 tickets a week, alone").map((f) => f.counts), ["tickets a week"]);
  for (const f of F.figuresIn("Cut **40%** of the cost")) assert.ok(f.line.includes(f.number));
});

test("figures come from the page first, then the log, and one that is taken is not offered again", () => {
  const entries = [{ id: "e1", text: "Handled 300 tickets", date: "2024-01-02", tags: [] }], doc = make({ id: "r", kind: "achievements", variant: "tiles" }, { id: "s", kind: "experience", items: [job("i", "Paper Co", "2020", "", [line("a", "Cut cost by 12%"), line("h", "Hid 77% of it", { hidden: true })])] });
  assert.deepEqual(F.figuresFor(doc, entries).map((f) => [f.number, f.from?.id]), [["12%", undefined], ["300", "e1"]]);
  doc.sections[0].bullets = [line("t", "300")];
  assert.deepEqual(F.figuresFor(doc, entries).map((f) => f.number), ["12%"]);
});

test("a fact on one line prints only with its answer, on the page, in the text and in Word", () => {
  const s = widget("terms");
  assert.ok(D.isEmpty(s) && s.bullets.length === 4 && s.bullets.every((b) => b.label && !b.text));
  s.bullets[0].text = "One month"; s.bullets[3].text = "Yes";
  assert.equal(D.isEmpty(s), false);
  const doc = make(s), text = D.toText(doc), xml = strFromU8(unzipSync(docxOf(doc))["word/document.xml"]).replace(/<[^>]+>/g, "");
  assert.ok(text.includes("Notice period: One month | Open to moving: Yes"), text);
  assert.ok(xml.includes("Notice period: One month | Open to moving: Yes"), xml);
  for (const all of [text, xml]) assert.equal(all.includes("Work permit"), false);
});

test("skills with years start without a length: we never guess one", () => {
  const source = { ...nobody, skills: ["Go", "SQL"], skillRows: [{ id: "1", name: "Go", level: "Advanced" }, { id: "2", name: "SQL" }] }, s = widget("skill-years", source);
  assert.deepEqual(s.bullets.map((b) => [b.text, b.label ?? ""]), [["Go", ""], ["SQL", ""]]);
  s.bullets[0].label = "5 years";
  assert.match(D.toText(make(s)), /Go.*5 years/);
});

test("the project grid brings saved projects only when the page shows none", () => {
  const project = (n) => ({ id: `p${n}`, name: `Project ${n}`, role: "", start: "2024", end: "", tech: [], links: [], about: "What it is" }), source = { ...nobody, projects: [1, 2, 3, 4, 5].map(project) };
  const s = widget("project-grid", source);
  assert.deepEqual([s.items.length, s.style.grid, s.items[0].ref.id], [4, true, "p1"]);
  assert.ok(D.isEmpty(widget("project-grid", source, make({ id: "x", kind: "projects", items: [job("i", "Mine", "2024", "", [])] }))));
  assert.match(D.toText(make(s)), /Project 4/);
});

const three = () => make({ id: "k", kind: "skills", bullets: [line("k1", "Kafka"), line("k2", "Go")] },
  { id: "s", kind: "experience", title: "Experience", items: [job("new", "Now Co", "2023", "", ["a", "b", "c", "d"].map((x) => line(`n${x}`, `Did ${x}`))), job("mid", "Mid Co", "2020", "2022", [line("m1", "Ran Go services")]), job("old", "Old Co", "2015", "2017", [line("o1", "Cut cost by 20%"), line("o2", "Wrote pages"), line("o3", "Fixed pages")])] },
  { id: "i", kind: "interests", title: "Interests", bullets: [line("i1", "Chess")] });

test("what could go: rarely read parts, then the oldest job without its figure, and every job keeps lines", () => {
  const doc = three(), all = A.couldGo(doc);
  assert.deepEqual(all.map((s) => s.at.line ?? s.at.sec), ["i", "o3", "o2", "nd"]);
  for (let s; (s = A.couldGo(doc)[0]);) D.hideEl(doc, s.at);
  assert.deepEqual(doc.sections[1].items.map((i) => i.bullets.filter((b) => !b.hidden).length), [3, 1, 1]);
  assert.equal(doc.sections[1].items[2].bullets.find((b) => !b.hidden).id, "o1");
});

test("where a word of the job stands, and whether a line shows it or a list only names it", () => {
  const doc = three();
  assert.deepEqual(A.placesOf(doc, "Kafka").map((p) => [p.at.line, p.shown]), [["k1", false]]);
  assert.deepEqual(A.placesOf(doc, "Go").map((p) => [p.at.line, p.name, p.shown]), [["k2", "Skills", false], ["m1", "Mid Co", true]]);
  assert.deepEqual(A.placesOf(doc, "Rust"), []);
});

test("what a program finds: the name, the email, jobs with dates, and headings it knows", () => {
  const doc = three(), of = (what) => A.readBy(doc).find((f) => f.what === what);
  assert.deepEqual([of("Name").ok, of("Email").ok, of("Jobs").ok, of("Skills").says, of("Headings").ok], [false, false, true, "2 skills", true]);
  doc.header.name = "Asha Rao"; doc.header.contact = [line("c", "asha@example.com"), line("d", "+44 20 7946 0000")];
  assert.ok(of("Name").ok && of("Email").ok && of("Phone").ok);
  doc.sections[1].title = "Where I shone"; doc.sections[1].items[0].start = "";
  assert.ok(!of("Headings").ok && !of("Jobs").ok);
});

test("making it fit ends, and never goes below what reads well", () => {
  let g = { ...D.blankDoc(nobody, "wove").design }, n = 0;
  for (let next; (next = L.tighter(g)); n++) { g = { ...g, ...next }; assert.ok(n < 100); }
  assert.ok(g.size >= 9 && g.margin >= 12 && g.line >= 1.24, JSON.stringify([g.size, g.margin, g.line]));
});

test("lines under a confidential company, or under a project of one, are never sent", () => {
  const doc = three(), closed = Fit.closedTo({ companies: [{ id: "c1", confidential: true }, { id: "c2" }], projects: [{ id: "p1", companyId: "c1" }, { id: "p2", companyId: "c2" }] }), items = doc.sections[1].items;
  items[0].ref = { kind: "company", id: "c1" }; items[1].ref = { kind: "company", id: "c2" }; items[2].ref = { kind: "project", id: "p1" };
  for (const all of [JSON.stringify(Fit.fitBody(doc, { title: "t", company: "c", text: "" }, [], closed)), Fit.wordsOfResume(doc, closed)]) {
    assert.ok(all.includes("Ran Go services"));
    for (const no of ["Did a", "Wrote pages", "Cut cost"]) assert.equal(all.includes(no), false, no);
  }
});
