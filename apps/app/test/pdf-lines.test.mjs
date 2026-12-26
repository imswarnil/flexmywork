// Pieces of a PDF page put back into lines: a date at the edge, two real columns, words in any order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pageText, pagesText } from "../src/lib/pdf-lines.ts";

const at = (str, x, y, size = 10) => ({ str, width: str.length * size * 0.5, transform: [size, 0, 0, size, x, y] });

test("a date at the right edge stays on its line, in one column", () => {
  const page = [at("Asha Rao", 50, 780, 24)];
  for (let i = 0; i < 6; i++) page.push(at(`20${10 + i} - 20${11 + i}`, 480, 740 - i * 40), at(`Engineer ${i}`, 50, 740 - i * 40), at("Built a thing that people used every day", 50, 726 - i * 40));
  const lines = pageText(page).split("\n").filter(Boolean);
  assert.equal(lines[0], "Asha Rao");
  assert.equal(lines[1], "Engineer 0   2010 - 2011");
  assert.equal(lines[2], "Built a thing that people used every day");
});

test("two columns are read one after the other, the one with the name first", () => {
  const page = [];
  for (let i = 0; i < 10; i++) page.push(at(`Side line ${"abcdefghij"[i]}`, 40, 760 - i * 14));
  page.push(at("Asha Rao", 220, 770, 24));
  for (let i = 0; i < 12; i++) page.push(at(`Main line ${"abcdefghijkl"[i]} with a good many words in it`, 220, 740 - i * 13));
  const out = pageText(page).split("\n").filter(Boolean);
  assert.equal(out[0], "Asha Rao");
  assert.equal(out[12], "Main line l with a good many words in it");
  assert.equal(out[13], "Side line a");
});

test("single words are joined with the right spaces", () => {
  assert.equal(pageText([at("world", 85, 700), at("Hello", 50, 700), at("!", 110, 700)]), "Hello world!");
});

test("a word in two pieces is one word, and does not make a column", () => {
  const page = [];
  for (let i = 0; i < 12; i++) page.push(at("S", 50, 700 - i * 14, 12), at("kills and the rest of a line that goes on", 56, 700 - i * 14));
  assert.equal(pageText(page).split("\n")[0], "Skills and the rest of a line that goes on");
});

test("headings in the margin get their own line, two lines of one heading are joined", () => {
  const page = [at("Asha Rao", 50, 780, 20)], body = (y, n) => { for (let i = 0; i < n; i++) page.push(at("A line of work that says something real", 160, y - i * 14)); };
  page.push(at("Summary", 50, 740)); body(740, 4); page.push(at("Experience", 50, 670)); body(670, 6); page.push(at("Side", 50, 570), at("projects", 50, 556)); body(570, 5);
  const out = pageText(page).split("\n").filter(Boolean);
  assert.deepEqual([out[1], out[2], out[6], out[13], out.length], ["Summary", "A line of work that says something real", "Experience", "Side projects", 19]);
});

test("a column that goes on over the page is read on before the one beside it", () => {
  const one = [], two = [];
  for (let i = 0; i < 12; i++) one.push(at(`Main ${"abcdefghijkl"[i]} with some words in it`, 50, 740 - i * 14), at(`Side ${"abcdefghijkl"[i]} words`, 400, 740 - i * 14));
  for (let i = 0; i < 3; i++) two.push(at(`Next ${"abc"[i]} with some words in it`, 50, 780 - i * 14));
  const out = pagesText([one, two]).split("\n").filter(Boolean);
  assert.deepEqual([out[11], out[12], out[15], out.length], ["Main l with some words in it", "Next a with some words in it", "Side a words", 27]);
});
