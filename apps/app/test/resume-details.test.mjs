// The details at the top of a resume, and the small pictures that may stand on one: what is kept, what is
// dropped, and that the words are the same on the page, in Word and in plain text with or without them.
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
const K = await import("../src/data/resume-details.ts");
const D = await import("../src/data/resume-doc.ts");
const L = await import("../src/data/resume-layout.ts");
const { docxOf } = await import("../src/components/resume/docx.ts");
const { LIMITS } = await import("../../../services/app/src/limits.mjs");
const { unzipSync, strFromU8 } = await import("fflate");

const source = { name: "Asha Rao", headline: "", place: "Lisbon", about: "Builds things.", links: ["https://www.github.com/asha/", "asha.example"], companies: [{ id: "c", name: "Northwind", role: "Engineer", start: "2020-01", end: "", place: "", industry: "", confidential: false }], projects: [], skills: ["Go", "SQL"], skillRows: [], entries: [], privateCount: 0 };
const again = (x) => JSON.parse(JSON.stringify(x)), mark = `data:image/png;base64,iVBORw0KGgo${"Ab1+".repeat(60)}`;
const word = (doc) => strFromU8(unzipSync(docxOf(doc))["word/document.xml"]);

test("a detail knows what it is, by what was said or by how it looks", () => {
  for (const [text, kind] of [["a@b.example", "email"], ["+351 900 000 000", "phone"], ["Lisbon, Portugal", "place"], ["https://github.com/asha", "github"], ["www.linkedin.com/in/asha", "linkedin"], ["pt.linkedin.com/in/asha", "linkedin"], ["twitter.com/asha", "x"], ["x.com/asha", "x"], ["asha.example/work", "website"], ["notgithub.com/asha", "website"]]) assert.equal(K.detailOf(undefined, text), kind, text);
  assert.equal(K.detailOf("portfolio", "asha.example"), "portfolio");
  assert.equal(K.detailOf("constructor", "asha.example"), "website");
});

test("addresses are written the short way and still lead to the same place", () => {
  assert.equal(K.shortLink("https://www.github.com/asha/"), "github.com/asha");
  assert.equal(K.shortLink("https://www.asha.example/"), "www.asha.example", "some sites need their www");
  assert.equal(K.shortLink("http://old.example/a/"), "http://old.example/a/", "not every site answers on https");
  assert.equal(K.shortLink("Lisbon, Portugal"), "Lisbon, Portugal");
  assert.equal(K.tidyDetail("github", "@asha"), "github.com/asha");
  assert.equal(K.tidyDetail("linkedin", "asha-r"), "linkedin.com/in/asha-r");
  assert.equal(K.tidyDetail("place", "Lisbon"), "Lisbon");
  assert.equal(K.detailHref("github", "github.com/asha"), "https://github.com/asha");
  assert.equal(K.detailHref("email", "a@b.example"), "mailto:a@b.example");
  assert.equal(K.detailHref("link", "javascript:alert(1)"), "");
});

test("the icon of a site goes when the detail leads to another site, not when the page changes", () => {
  const b = { text: "asha.example", mark };
  K.retype(b, "text", "www.asha.example/work"); K.retype(b, "label", "My site");
  assert.deepEqual([b.mark, b.label], [mark, "My site"]);
  K.retype(b, "text", "other.example");
  assert.ok(!("mark" in b));
});

test("a new resume takes the details from the profile; an old one opens unchanged", () => {
  const doc = D.docFromLog(source, "wove");
  assert.deepEqual(doc.header.contact.map((c) => [c.as, c.text]), [["place", "Lisbon"], ["github", "github.com/asha"], ["website", "asha.example"]]);
  const old = { ...again(doc), header: { name: "Asha", title: "", contact: [{ id: "a", text: "https://www.github.com/asha/" }, { id: "b", text: "Lisbon" }] } };
  assert.deepEqual(again(D.wholeDoc(again(old))), old);
});

test("the name of a link stands in its place on the page and in Word, and beside it in plain text", () => {
  const doc = D.docFromLog(source, "wove");
  doc.header.contact[1].label = "My code"; doc.header.contact[2].hidden = true;
  const xml = word(doc), text = D.toText(doc);
  assert.ok(xml.includes("My code") && !xml.includes("asha.example"));
  assert.ok(text.includes("My code: github.com/asha") && !text.includes("asha.example"));
});

test("small icons are kept when they are what they say, dropped when not, and change no word", () => {
  const doc = D.docFromLog(source, "bifolium"), job = doc.sections.find((s) => s.kind === "experience"), skills = doc.sections.find((s) => s.kind === "skills"), plain = [word(doc), D.toText(doc)];
  job.style = { logos: true }; skills.style = { logos: true }; job.items[0].mark = mark; skills.bullets[0].logo = ""; doc.header.contact[1].mark = mark; doc.header.contact[1].bare = true;
  doc.design = { ...doc.design, icons: true, photoShape: "round", photoSide: "left" };
  assert.deepEqual(again(D.wholeDoc(again(doc))), again(doc));
  assert.deepEqual([word(doc), D.toText(doc)], plain, "the files hold the same words");
  for (const bad of ["https://example.com/a.png", "data:image/svg+xml;base64,PHN2Zz4=", `${mark}" onerror="x`, 7, `data:image/png;base64,iVBORw0KGgo${"A".repeat(L.MARK_MAX)}`]) {
    const one = again(doc); one.header.contact[1].mark = bad; one.sections.find((s) => s.kind === "experience").items[0].mark = bad;
    const read = D.wholeDoc(one);
    assert.ok(!("mark" in read.header.contact[1]) && !("mark" in read.sections.find((s) => s.kind === "experience").items[0]), String(bad).slice(0, 40));
    assert.equal(read.header.contact[1].text, "github.com/asha");
  }
  assert.deepEqual([L.MARK_MAX, L.MARKS_MOST], [LIMITS.resumeMark, LIMITS.resumeMarks], "the server holds icons to the same");
});

test("a plain template is free of small pictures: icons are switched off on the way in, logos are not drawn", () => {
  const doc = D.docFromLog(source, "bifolium");
  doc.design = { ...doc.design, icons: true, photoShape: "square" };
  D.takeTemplate(doc, "octavo");
  assert.deepEqual([doc.design.icons, doc.design.photoShape, L.logosFit(doc.design)], [true, "square", true]);
  D.takeTemplate(doc, "wove");
  assert.deepEqual([doc.design.icons, doc.design.photoShape, L.logosFit(doc.design)], [false, "square", false]);
  L.takeColumns(doc, "right", (s) => !!D.KINDS[s.kind].side);
  assert.equal(L.logosFit(doc.design), true);
  doc.design.icons = true;
  L.takeColumns(doc, "one", (s) => !!D.KINDS[s.kind].side);
  assert.equal(doc.design.icons, false);
});

test("the page knows every shape and side of a photo, and one section alone", () => {
  const css = readFileSync(new URL("../src/components/resume/resume.css", import.meta.url), "utf8");
  for (const c of ["rz-photo-square", "rz-photo-round", "rz-photo-left", "rz-only", "rz-logo", "rz-mark"]) assert.ok(css.includes(`.${c}`), c);
  assert.deepEqual(L.photoOf({ photoShape: "star", photoSide: 4 }), { shape: "tall", side: "right" });
});
