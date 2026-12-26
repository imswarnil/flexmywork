// The resume templates: what each one promises, the order they put sections in, and that a resume saved
// with one of the old looks still opens as itself. The document file asks for two app modules by "@/", so
// those are answered here: counting does nothing, and the file beside it is found without its ending.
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
const { docxOf } = await import("../src/components/resume/docx.ts");
const { unzipSync, strFromU8 } = await import("fflate");

const OLD = ["classic", "modern", "sidebar", "compact", "editorial", "mono", "bold", "minimal", "timeline", "executive", "duo", "cards", "swiss"];
const source = { name: "Asha Rao", headline: "Engineer", place: "Lisbon", about: "Builds things.", links: ["asha.example"], companies: [{ id: "c", name: "Northwind", role: "Engineer", start: "2020-01", end: "", place: "", industry: "", confidential: false }], projects: [], skills: ["Go", "SQL"], skillRows: [], entries: [{ id: "e", date: "2026-01-02", text: "Cut the report to 20 minutes", kind: "shipped", companyId: "c", tags: [], skills: [] }], education: [{ school: "Westfield", degree: "BEng", start: "2012", end: "2016" }], privateCount: 0 };
/** Every word of a resume with the ids it hangs on, whatever the order of the sections. */
const words = (doc) => doc.sections.map((s) => JSON.stringify({ ...s, column: "" })).sort();

test("twelve templates, each whole, with its own name and a colour that can be read", () => {
  assert.equal(T.THEMES.length, 12);
  assert.deepEqual(T.THEMES.map((t) => t.id).sort(), [...T.THEME_IDS].sort());
  assert.equal(new Set(T.THEMES.map((t) => t.name.toLowerCase())).size, 12);
  const css = readFileSync(new URL("../src/components/resume/resume.css", import.meta.url), "utf8");
  for (const t of T.THEMES) {
    assert.ok(!/^(classic|modern|minimal|executive|simple|professional|elegant|creative|basic)$/i.test(t.name), t.name);
    assert.ok(t.fields.length && t.stages.length && t.tips.length >= 3 && t.starts.length >= 4, t.id);
    assert.ok(css.includes(`.rz-t-${t.id} `), `${t.id} is drawn`);
    assert.ok(D.PAIRINGS.some((p) => p.id === t.set.fonts), t.id);
    assert.equal(T.readable(t.set.accent), t.set.accent, `${t.id}: its colour reads as it is`);
    for (const [key, [low, high]] of Object.entries(D.LIMITS)) assert.ok(t.set[key] >= low && t.set[key] <= high, `${t.id} ${key}`);
    if (t.plain) assert.ok(t.columns === 1 && t.head !== "left", `${t.id} is one plain column`);
    if (t.columns === 2) assert.ok(t.beside?.length, t.id);
    for (const text of [t.name, t.says, t.forWhom, ...t.tips]) assert.ok(!/[—–]|\bAI\b|\d%/.test(text), text);
  }
});

test("a filter always finds something for a field, and only plain ones when asked", () => {
  for (const f of T.FIELDS) { assert.ok(T.templatesFor({ field: f.id }).length >= 2, f.id); assert.ok(T.templatesFor({ field: f.id, plain: true }).length, f.id); }
  for (const s of T.STAGES) assert.ok(T.templatesFor({ stage: s.id }).length, s.id);
  assert.ok(T.templatesFor({ plain: true }).every((t) => t.columns === 1));
});

test("a colour too light for words is made darker, one that reads is left alone", () => {
  assert.equal(T.readable("#14161a"), "#14161a");
  for (const c of ["#ff5a1f", "#ffff00", "#ffffff", "#1fa59c", "nonsense"]) assert.ok(T.onWhite(T.readable(c)) >= 4.5, c);
});

test("a resume saved with an old look opens with every word, its own colour, letters and size", () => {
  for (const theme of OLD) {
    const design = { theme, paper: "letter", accent: "#8a1c3c", fonts: "editorial", size: 9.5, line: 1.31, margin: 15, gap: 11, dates: "long", bullets: "arrow", icons: true, monogram: false };
    const saved = { ...D.docFromLog(source), v: 2, design }, doc = D.wholeDoc(JSON.parse(JSON.stringify(saved)));
    assert.equal(doc.v, 3);
    assert.ok(T.THEME_IDS.includes(doc.design.theme), theme);
    assert.deepEqual({ ...doc.design, theme }, design, theme);
    assert.deepEqual(JSON.parse(JSON.stringify(doc.sections)), JSON.parse(JSON.stringify(saved.sections)));
    assert.deepEqual(D.wholeDoc(doc), doc, "a second reading changes nothing");
  }
  for (const id of T.THEME_IDS) assert.equal(D.wholeDoc({ ...D.blankDoc(source, id) }).design.theme, id);
  for (const id of ["hologram", undefined, 7, "constructor", "__proto__"]) assert.equal(D.wholeDoc({ ...D.blankDoc(source), design: { theme: id } }).design.theme, "wove");
  // From before the sizes were kept apart (no `v`): what was never changed takes the size of the template.
  const first = D.wholeDoc({ ...D.blankDoc(source), v: undefined, design: { theme: "modern", size: 9.5, line: 1.5, margin: 14, gap: 13 } });
  assert.deepEqual([first.design.theme, first.design.size, first.design.line], ["bifolium", T.themeOf("bifolium").set.size, 1.5]);
});

test("taking a template never drops, adds or changes words, and moves sections only when asked", () => {
  const base = D.docFromLog(source);
  base.sections.push({ ...D.section("custom", "Patents"), text: "One." }, D.section("divider"), { ...D.section("awards"), hidden: true, bullets: [] }, { ...D.section("experience", "Earlier work"), items: [D.item({ title: "Clerk" })] });
  for (const id of T.THEME_IDS) {
    const look = structuredClone(base); D.takeTemplate(look, id);
    assert.deepEqual(look.sections, base.sections, `${id}: only the look`);
    assert.deepEqual([look.header, look.design.paper], [base.header, base.design.paper]);
    const both = structuredClone(base); D.takeTemplate(both, id, true);
    assert.deepEqual(words(both), words(base), `${id}: every word is there`);
    assert.ok(T.inOrder(both, id), id);
    const at = both.sections.findIndex((s) => s.title === "Patents");
    assert.equal(both.sections[at - 1].kind, base.sections[base.sections.findIndex((s) => s.title === "Patents") - 1].kind, "a section of their own stays behind the one it followed");
    const jobs = both.sections.filter((s) => s.kind === "experience").map((s) => s.title);
    assert.deepEqual(jobs, ["Experience", "Earlier work"], "two of a kind keep their order");
  }
  const kinds = (id) => T.arranged(base.sections, id).filter((s) => !s.hidden).map((s) => s.kind);
  assert.deepEqual(kinds("ledgerline").slice(0, 2), ["summary", "education"]);
  assert.deepEqual(kinds("gatefold").slice(0, 2), ["summary", "skills"]);
});

test("the way dates are written follows the template, until the person chose one", () => {
  const doc = D.docFromLog(source, "wove");
  assert.equal(D.designFor("offprint", doc.design).dates, "year");
  assert.equal(D.designFor("offprint", { ...doc.design, dates: "long" }).dates, "long");
});

test("a new resume starts with the sections of its template and nothing made up", () => {
  for (const id of T.THEME_IDS) {
    const doc = D.blankDoc(source, id, "Mine", "letter"), t = T.themeOf(id);
    assert.deepEqual(doc.sections.map((s) => s.kind).sort(), [...t.starts].sort(), id);
    assert.ok(doc.sections.every((s) => D.isEmpty(s)), `${id} is empty`);
    assert.equal(doc.design.paper, "letter");
  }
  assert.equal(D.joint("Warm winters."), " ");
  assert.equal(D.joint("Engineer"), ", ");
});

test("the Word file of every template opens as whole parts, with the words in the order of the page", () => {
  for (const id of T.THEME_IDS) {
    const doc = D.docFromLog(source, id), files = unzipSync(docxOf(doc)), xml = strFromU8(files["word/document.xml"]), styles = strFromU8(files["word/styles.xml"]);
    const text = xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    let at = -1;
    for (const w of ["Asha Rao", "asha.example", ...doc.sections.filter((s) => !D.isEmpty(s)).map((s) => s.title)]) { const next = text.indexOf(w, at + 1); assert.ok(next > at, `${id}: ${w}`); at = next; }
    const folio = !!T.themeOf(id).folio;
    assert.equal("word/footer1.xml" in files, folio, id);
    assert.equal(strFromU8(files["[Content_Types].xml"]).includes("footer1.xml"), folio);
    assert.equal(strFromU8(files["word/_rels/document.xml.rels"]).includes("footer1.xml"), folio);
    for (const x of [xml, styles, ...(folio ? [strFromU8(files["word/footer1.xml"])] : [])]) { const open = [...x.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)].filter((m) => !m[3]), deep = []; for (const m of open) if (m[1]) assert.equal(deep.pop(), m[2], id); else deep.push(m[2]); assert.deepEqual(deep, [], id); }
  }
});
