// The file manager's own rules: starter folders, nesting, guesses from a file's name, and dates that run out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { STARTERS, MAX_DEPTH, missingStarters, tops, childrenOf, pathOf, under, moveProblem, guessKind, cleanName, fileNameFor, expiryOf, sortDocs, matches, starterPlace, starterIn } from "../src/components/files/rules.ts";
import { LIMITS } from "../../../services/app/src/limits.mjs";

const f = (id, parentId, name = id) => ({ id, name, parentId });

test("the starters a person does not have yet are offered, until they have folders of their own", () => {
  assert.equal(STARTERS.length, 8);
  assert.equal(missingStarters([]).length, 8);
  assert.deepEqual(missingStarters([f("a", undefined, "payslips "), f("b", undefined, "Tax")]).map((s) => s.name), ["Offers and contracts", "Certificates", "Identity", "Resumes", "Education", "Reviews"]);
  assert.equal(missingStarters(Array.from({ length: 8 }, (_, i) => f(`x${i}`))).length, 0);
  assert.equal(starterIn(starterPlace("Tax")).name, "Tax");
  assert.equal(starterIn("20261225T101500123Z-1a2b3c4d5e6f"), undefined);
});

test("folders nest to the depth the API allows, never into themselves, and a loop is read as the top", () => {
  assert.equal(MAX_DEPTH, LIMITS.folderDepth);
  const all = [f("a"), f("b", "a"), f("c", "b"), f("d", "c"), f("e", "d"), f("x"), f("y", "x"), f("lost", "gone")];
  assert.deepEqual(pathOf(all, "c").map((x) => x.id), ["a", "b", "c"]);
  assert.deepEqual(under(all, "b"), ["b", "c", "d", "e"]);
  assert.deepEqual(tops(all).map((x) => x.id), ["a", "x", "lost"]);
  assert.deepEqual(childrenOf(all, "a").map((x) => x.id), ["b"]);
  assert.equal(moveProblem(all, ["a"], "c"), "A folder cannot go inside itself.");
  assert.equal(moveProblem(all, ["a"], "a"), "A folder cannot go inside itself.");
  assert.match(moveProblem(all, ["x"], "d"), /levels deep/);
  assert.equal(moveProblem(all, ["x"], "c"), null);
  assert.equal(moveProblem(all, ["e"], ""), null);
  const loop = [f("p", "q"), f("q", "p"), f("r")];
  assert.deepEqual(tops(loop).map((x) => x.id), ["p", "q", "r"]);
  assert.deepEqual(childrenOf(loop, "p"), []);
});

test("a file's name says what it is, then its folder does", () => {
  const says = { "Offer_Letter-2026.pdf": "offer", "salary slip nov.pdf": "payslip", "Passport.jpg": "id", "AWS certification.pdf": "certificate", "my-cv.docx": "resume", "NDA signed.pdf": "contract", "relieving-letter.pdf": "letter", "Annual appraisal.pdf": "review", "scan0001.pdf": "other", "Covid notes.pdf": "other" };
  for (const [name, kind] of Object.entries(says)) assert.equal(guessKind(name), kind, name);
  assert.equal(guessKind("scan0001.pdf", "Payslips"), "payslip");
  assert.deepEqual(["offer-letter_2026.pdf", "IMG_2034.JPG", "2026-04-01.pdf", ".pdf", "Mr. Smith.docx"].map(cleanName), ["Offer letter 2026", "IMG 2034", "2026-04-01", "Untitled", "Mr. Smith"]);
  assert.equal(fileNameFor("Offer: 1/2", "application/pdf"), "Offer 1 2.pdf");
  assert.equal(fileNameFor("a.PDF", "application/pdf"), "a.PDF");
});

test("a paper runs out calmly: over, soon, later", () => {
  const on = (d) => expiryOf(d, "2026-12-26");
  assert.equal(on(""), null);
  assert.deepEqual([on("2026-12-25").state, on("2026-12-26").says, on("2026-12-27").says, on("2027-03-26").state, on("2027-03-27").state], ["over", "Runs out today", "Runs out tomorrow", "soon", "later"]);
});

test("order and search", () => {
  const d = (name, createdAt, kind, size) => ({ name, createdAt, kind, size, note: "", tags: [] });
  const all = [d("b 10", "2", "offer", 1), d("a", "1", "resume", 3), d("B 9", "3", "id", 2)];
  const names = (sort, flip) => sortDocs(all, sort, flip, (x) => x.size).map((x) => x.name);
  assert.deepEqual([names("Newest"), names("Name"), names("Name", true), names("Kind"), names("Size")], [["B 9", "b 10", "a"], ["a", "B 9", "b 10"], ["b 10", "B 9", "a"], ["B 9", "b 10", "a"], ["a", "B 9", "b 10"]]);
  assert.ok(matches({ name: "Offer letter", note: "signed", tags: ["2026"] }, "signed offer 2026"));
  assert.ok(!matches({ name: "Offer letter", note: "", tags: [] }, "offer payslip"));
});
