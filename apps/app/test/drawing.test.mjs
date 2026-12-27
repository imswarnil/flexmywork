import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { namesUsed } from "../../../scripts/drawing-font.mjs";

const dir = new URL("../assets/drawings/", import.meta.url);
test("every drawing the app names is in its own small font", () => {
  const have = Object.keys(JSON.parse(readFileSync(new URL("drawings.json", dir), "utf8")));
  assert.deepEqual(namesUsed().filter((n) => !have.includes(n)), [], "run: node scripts/drawing-font.mjs");
  assert.ok(statSync(new URL("drawings.ttf", dir)).size < 100 * 1024, "the font stays small");
});
