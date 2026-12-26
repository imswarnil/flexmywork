// The list of skills: every picture it names is there and is only a drawing, and names are found the way people write them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const at = (p) => new URL(`../${p}`, import.meta.url);
const list = JSON.parse(readFileSync(at("src/data/skill-list.json"), "utf8"));
const src = readFileSync(at("src/data/skill-list.ts"), "utf8");

test("every skill has its picture, once, and no name belongs to two", () => {
  const files = readdirSync(at("public/skills")).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4)).sort();
  assert.deepEqual(list.map(([slug]) => slug).sort(), files);
  const names = list.flatMap(([, ...n]) => n.map((x) => x.toLowerCase()));
  assert.equal(new Set(names).size, names.length);
  assert.ok(list.every((r) => r.length > 1 && r.slice(1).every((n) => n.trim() && n.length <= 40)));
});

test("no picture can run, load or link to anything", () => {
  for (const [slug] of list) {
    const svg = readFileSync(at(`public/skills/${slug}.svg`), "utf8");
    assert.match(svg, /^<svg[\s>]/, slug);
    assert.doesNotMatch(svg, /<script|<foreignObject|\son\w+=|javascript:|<image|(?:href|src)\s*=\s*["'](?!#)/i, slug);
  }
});

test("well-known names are there", () => {
  const names = new Set(list.flatMap(([, ...n]) => n.map((x) => x.toLowerCase())));
  for (const n of ["react", "postgres", "aws", "k8s", "node.js", "c++", "figma", "google analytics", "autocad", "sap", "photoshop", "golang"]) assert.ok(names.has(n), n);
  assert.match(src, /'Public speaking'/);
});
