// What stands on top of a template: the columns, the head, the headings, the photo and the length; the
// widgets; and the templates offered for the answers of someone starting fresh.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";

registerHooks({
  resolve(name, context, next) {
    if (name === "@/lib/analytics") return { url: "data:text/javascript,export const track = () => {};", shortCircuit: true };
    if (name.startsWith("@/")) return next(new URL(`../src/${name.slice(2)}.ts`, import.meta.url).href, context);
    return next(name.startsWith("./") && !/\.\w+$/.test(name) ? `${name}.ts` : name, context);
  },
});
const T = await import("../src/data/resume-templates.ts");
const D = await import("../src/data/resume-doc.ts");
const L = await import("../src/data/resume-layout.ts");
const W = await import("../src/data/resume-widgets.ts");
const { docxOf } = await import("../src/components/resume/docx.ts");
const { unzipSync, strFromU8 } = await import("fflate");

const nobody = { name: "", headline: "", place: "", about: "", links: [], companies: [], projects: [], skills: [], skillRows: [], entries: [], privateCount: 0 };
const source = { ...nobody, name: "Asha Rao", about: "Builds things.", links: ["asha.example"], companies: [{ id: "c", name: "Northwind", role: "Engineer", start: "2020-01", end: "", place: "", industry: "", confidential: false }], skills: ["Go", "SQL"], skillRows: [{ id: "g", name: "Go", level: "Advanced" }, { id: "s", name: "SQL" }] };
const again = (x) => JSON.parse(JSON.stringify(x));

test("a resume that chose nothing is laid out as its template, and gets no new field when it is read", () => {
  for (const t of T.THEMES) {
    const doc = D.docFromLog(source, t.id), l = L.layoutOf(doc.design);
    assert.deepEqual([l.two, l.own, l.beside], [t.columns === 2, true, t.details === "side"], t.id);
    assert.equal(L.pagesFor(doc.design), t.pages);
    assert.deepEqual([L.headerOf(doc.design), L.headingOf(doc.design)], ["theme", "theme"]);
    for (const key of ["columns", "split", "top", "heads", "photo", "pages"]) assert.ok(!(key in D.wholeDoc(again(doc)).design), `${t.id} ${key}`);
  }
});

test("choices are read back as they were saved, and nonsense falls back to the template", () => {
  const doc = D.docFromLog(source, "wove"), photo = `data:image/jpeg;base64,/9j/${"Ab1+".repeat(50)}`;
  doc.design = { ...doc.design, columns: "equal", split: 35, top: "band", heads: "bar", photo: true, pages: 1 };
  doc.header.photo = photo;
  assert.deepEqual(again(D.wholeDoc(again(doc))), again(doc));
  const odd = { theme: "wove", columns: "nine", split: "wide", top: 4, heads: "__proto__", pages: 12 }, l = L.layoutOf(odd);
  assert.deepEqual([l.plan, l.split, L.headerOf(odd), L.headingOf(odd), L.pagesFor(odd)], ["one", 30, "theme", "theme", 2]);
  assert.equal(L.layoutOf({ theme: "wove", columns: "left", split: 900 }).split, L.SPLIT[1]);
  for (const bad of ["https://example.com/a.jpg", "data:image/svg+xml;base64,/9j/AAAA", `${photo}" onload="x`, 7, "data:image/jpeg;base64," + "/9j/" + "A".repeat(L.PHOTO_MAX)]) assert.ok(!("photo" in D.wholeDoc({ ...again(doc), header: { ...doc.header, photo: bad } }).header), String(bad).slice(0, 30));
});

test("any template takes any columns: no word is lost, the second column is not empty, and its own columns leave no mark", () => {
  for (const t of T.THEMES) for (const plan of L.COLUMN_PLANS) {
    const doc = D.docFromLog({ ...source, education: [{ school: "Westfield", degree: "BEng", start: "2012", end: "2016" }] }, t.id), was = doc.sections.map((s) => JSON.stringify({ ...s, column: "" }));
    doc.sections.forEach((s) => { s.column = "main"; });
    L.takeColumns(doc, plan, (s) => !!D.KINDS[s.kind].side);
    assert.deepEqual(doc.sections.map((s) => JSON.stringify({ ...s, column: "" })), was);
    assert.equal(L.layoutOf(doc.design).plan, plan);
    assert.equal("columns" in doc.design, L.planOf(t) !== plan);
    if (plan !== "one") assert.ok(doc.sections.some((s) => s.column === "side") && doc.sections.some((s) => s.column === "main"), `${t.id} ${plan}`);
  }
});

test("another template keeps the photo and the length, and brings its own columns, head and headings", () => {
  const doc = D.docFromLog(source, "wove");
  doc.design = { ...doc.design, columns: "left", split: 40, top: "band", heads: "caps", photo: true, pages: 1 };
  D.takeTemplate(doc, "octavo");
  assert.deepEqual([doc.design.columns, doc.design.split, doc.design.top, doc.design.heads, doc.design.photo, doc.design.pages], [undefined, undefined, undefined, undefined, true, 1]);
});

test("a widget lands empty, or with what the person saved, and never with words of ours", () => {
  assert.equal(new Set(W.WIDGETS.map((w) => w.id)).size, W.WIDGETS.length);
  const doc = D.blankDoc(nobody, "wove"), words = (s) => [s.text, ...s.bullets.flatMap((b) => [b.text, b.label ?? ""]), ...s.items.flatMap((i) => [i.title, i.org, i.place, i.start, i.end, i.tech ?? "", i.link ?? "", ...i.bullets.map((b) => b.text)])].filter(Boolean);
  for (const w of W.WIDGETS) {
    assert.ok(W.WIDGET_GROUPS.includes(w.group) && w.says && !/[—–]|\bAI\b/.test(w.says + w.name), w.id);
    const s = W.makeWidget(w, doc, nobody);
    assert.deepEqual(words(s), w.labels ?? [], w.id);
    assert.equal(D.isEmpty(s), !D.isBlock(s.kind), w.id);
    if (w.variant) assert.equal(s.variant, w.variant);
  }
  const pick = (id) => W.WIDGETS.find((w) => w.id === id), empty = { ...doc, sections: [] };
  assert.deepEqual(words(W.makeWidget(pick("skills"), empty, source)), ["Go", "SQL"]);
  assert.deepEqual(W.makeWidget(pick("skill-words"), empty, source).bullets.map((b) => [b.text, b.level]), [["Go", 3]], "a level is never guessed");
  assert.deepEqual(words(W.makeWidget(pick("skills"), D.docFromLog(source, "wove"), source)), [], "not a second time");
});

test("a widget goes after the section the person is in, in its column, or to the end", () => {
  const doc = D.docFromLog(source, "bifolium"), two = (id) => doc.sections.findIndex((s) => s.id === id), quote = W.WIDGETS.find((w) => w.id === "quote");
  const skills = doc.sections.find((s) => s.kind === "skills"), a = W.makeWidget(quote, doc, source), b = W.makeWidget(quote, doc, source), c = W.makeWidget(quote, doc, source);
  W.addAfter(doc, a, skills.id);
  assert.equal(a.column, "side");
  const side = doc.sections.filter((s) => s.column === "side").map((s) => s.id);
  assert.equal(side[side.indexOf(skills.id) + 1], a.id);
  W.addAfter(doc, b, null); assert.equal(b.column, "main"); assert.ok(two(b.id) >= 0);
  W.addAt(doc, c, "side", skills.id);
  assert.deepEqual([c.column, two(c.id)], ["side", two(skills.id) - 1]);
});

test("every widget, filled in, is in the text file and in the Word file, in order, and the Word file is whole", () => {
  for (const heads of L.HEADINGS.map((h) => h.id)) {
    const doc = D.blankDoc(source, "wove"), want = [];
    doc.sections = []; doc.design = { ...doc.design, heads, top: "centre", columns: "equal" };
    W.WIDGETS.forEach((w, n) => {
      const s = W.makeWidget(w, { ...doc, sections: [] }, nobody), say = (k) => { const t = `W${n}${k}`; want.push(t); return t; };
      if (D.KINDS[s.kind].text) s.text = say("x");
      s.items = s.items.slice(0, 1).map((i) => ({ ...i, title: say("t"), org: say("o"), start: "2021" , bullets: [] }));
      s.bullets = s.bullets.slice(0, 1).map((b) => ({ ...b, text: say("b"), level: 3 }));
      doc.sections.push(s);
    });
    const files = unzipSync(docxOf(doc)), xml = strFromU8(files["word/document.xml"]), styles = strFromU8(files["word/styles.xml"]);
    for (const text of [D.toText(doc), xml.replace(/<[^>]+>/g, " ")]) { let at = -1; for (const w of want) { const next = text.indexOf(w, at + 1); assert.ok(next > at, w); at = next; } assert.equal(text.split("Advanced").length, 3, "a level is said in words"); }
    for (const x of [xml, styles]) { const deep = []; for (const m of x.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) { if (m[3]) continue; if (m[1]) assert.equal(deep.pop(), m[2]); else deep.push(m[2]); } assert.deepEqual(deep, []); }
  }
});

test("starting fresh: every answer finds templates, a plain one first for one column, and nothing is ever left out", () => {
  for (const field of [null, ...T.FIELDS.map((f) => f.id)]) for (const stage of [null, ...T.STAGES.map((s) => s.id)]) for (const columns of L.COLUMN_PLANS) for (const pages of [0, 1, 2]) {
    const { all, best } = L.suited({ field, stage, columns, pages }), what = [field, stage, columns, pages].join(" ");
    assert.equal(new Set(all.map((x) => x.t.id)).size, 12, what);
    assert.ok(best >= 3 && best <= 6, what);
    if (columns === "one") assert.equal(all[0].t.columns, 1, what);
  }
  assert.equal(L.suited({ field: "software", stage: "middle", columns: "one", pages: 1 }).all[0].t.id, "plumbline");
  assert.equal(L.suited({ field: null, stage: "senior", columns: "left", pages: 2 }).all[0].t.id, "octavo");
  assert.deepEqual([L.stageFrom([], 2026), L.stageFrom(["2025-01"], 2026), L.stageFrom(["2018-01", "2024"], 2026), L.stageFrom(["2001"], 2026), L.stageFrom(["soon"], 2026)], ["start", "start", "middle", "senior", "start"]);
});

test("a colour of one's own is told apart by how it reads on paper", () => {
  assert.equal(L.contrast("#1f3a5f").ok, true);
  const light = L.contrast("#f2b705");
  assert.ok(!light.ok && light.ratio < 4.5 && T.onWhite(light.used) >= 4.5);
  assert.ok(L.HEX.test("1f3a5f") && L.HEX.test("#1F3A5F") && !L.HEX.test("#12") && !L.HEX.test("red"));
});

test("the drawing knows every column plan, head and heading there is", () => {
  const css = readFileSync(new URL("../src/components/resume/resume.css", import.meta.url), "utf8");
  for (const p of ["right", "left", "equal"]) assert.ok(css.includes(`.rz-side-${p} .rz-body`), p);
  for (const h of L.HEADERS) if (h.id !== "theme") assert.ok(css.includes(`.rz-hd-${h.id}`), h.id);
  for (const h of L.HEADINGS) if (!["theme", "plain"].includes(h.id)) assert.ok(css.includes(`.rz-hs-${h.id}`), h.id);
});
