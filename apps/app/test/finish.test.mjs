// Finishing what somebody is writing: from their own words, never with a figure of another day, and endings that leave the facts to them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { blankIn, endingsFor, ghostFor, joined, knownFrom } from "../src/data/finish.ts";

const known = knownFrom(["Reviewed the release notes with the support team.", "Reviewed the release plan, then went home.", "Met the release notes owner", "Cut the load time from 3 s to 1 s."], ["PostgreSQL", "Dispatch console", "Go"]);
const rest = (text) => ghostFor(known, text)?.rest ?? null;

test("the next words are the ones they used after the same two or three before", () => {
  assert.equal(rest("Reviewed the release "), "notes with the support");
  assert.equal(rest("Today I reviewed the release pl"), "an");
  assert.equal(ghostFor(known, "Reviewed the release no").text, "Reviewed the release notes with the support");
  assert.equal(rest("Cut the load time from "), null, "a figure of another day is never offered");
  assert.equal(rest("Reviewed the release notes"), null, "a whole word is left alone until the space");
  assert.equal(rest("Something else entirely "), null);
  assert.equal(rest(""), null); assert.equal(rest("Done. "), null);
});
test("names come in their own spelling, and short or everyday words are left alone", () => {
  assert.deepEqual(ghostFor(known, "Moved it to postg"), { rest: "reSQL", text: "Moved it to PostgreSQL" });
  assert.equal(rest("Fixed the disp"), "atch console");
  assert.equal(rest("Fixed the go"), null); assert.equal(rest("x for"), null); assert.equal(rest("Moved it to PostgreSQL"), null);
});
test("endings ask for what is missing, and never say it", () => {
  assert.deepEqual(endingsFor("Fixed it", "worked"), []);
  const all = endingsFor("Fixed the slow shipment list", "worked");
  assert.equal(all.length, 3); for (const e of all) assert.ok(blankIn(e), e);
  assert.deepEqual(endingsFor("Fixed the shipment list with Ravi, 3 s to 1 s, so that support can work", "worked"), []);
  assert.ok(endingsFor("Learned how indexes work today", "learned").some((e) => /from \[where\]/.test(e)));
  assert.ok(endingsFor("The release went wrong twice today", "challenge").some((e) => /What helped/.test(e)));
  assert.deepEqual(endingsFor("Fixed the slow list so that [who] can [do what]", "worked"), [], "one at a time");
});
test("an ending goes on with the sentence or starts one, and its blank is found", () => {
  assert.deepEqual(joined("Fixed the list.", "so that [who] can [do what]"), { text: "Fixed the list so that [who] can [do what]", blank: { from: 23, to: 28 } });
  assert.equal(joined("Fixed the list", "It now takes [time]").text, "Fixed the list. It now takes [time]");
  assert.deepEqual(blankIn("so that Ravi can [do what]", 5), { from: 17, to: 26 });
  assert.equal(blankIn("nothing"), null);
});
