// The product tour: every stop leads to a released page and to something that is there, and the card never covers the light or leaves the window.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { STOPS, placed, seen } from "../src/data/tour.ts";

const src = new URL("../src/", import.meta.url), code = readdirSync(src, { recursive: true }).filter((f) => /\.tsx$/.test(f)).map((f) => readFileSync(new URL(f, src), "utf8")).join("\n");
test("every stop is a page that is released, and its spot is marked somewhere", () => {
  const tabs = readFileSync(new URL("constants/tabs.ts", src), "utf8");
  for (const s of STOPS) {
    const line = tabs.split("\n").find((l) => l.includes(`href: '${s.href}'`));
    assert.ok(line && !/state:/.test(line), `${s.href} is not open`);
    assert.ok(code.includes(`<Spot name="${s.spot}"`), `nothing is marked ${s.spot}`);
  }
});
test("the card stays in the window and off the light, where there is room", () => {
  const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const [win, card] of [[{ w: 1440, h: 900 }, { w: 380, h: 220 }], [{ w: 390, h: 844 }, { w: 366, h: 240 }]])
    for (const light of [{ x: 300, y: 20, w: 700, h: 200 }, { x: 10, y: 600, w: 240, h: 40 }, { x: 4, y: 4, w: 360, h: 300 }, { x: 0, y: 780, w: 78, h: 60 }]) {
      const at = placed(light, card, win), box = { ...at, ...card };
      assert.ok(at.x >= 0 && at.y >= 0 && at.x + card.w <= win.w && at.y + card.h <= win.h, JSON.stringify([win, light, at]));
      assert.ok(!over(box, light), JSON.stringify([win, light, at]));
    }
  assert.deepEqual(placed(null, { w: 400, h: 200 }, { w: 1000, h: 800 }), { x: 300, y: 300 });
  assert.equal(seen({ x: 0, y: 2000, w: 100, h: 100 }, { w: 400, h: 800 }), null, "below the window: no light");
  assert.deepEqual(seen({ x: 20, y: 700, w: 100, h: 900 }, { w: 400, h: 800 }), { x: 12, y: 692, w: 116, h: 104 });
});
