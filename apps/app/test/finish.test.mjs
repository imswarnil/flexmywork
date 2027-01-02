// Finishing what somebody is writing: from their own words, never with a figure of another day, and endings that leave the facts to them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve: (name, context, next) => next(/^\.\/[\w-]+$/.test(name) ? `${name}.ts` : name, context) });
const { aheadOf, blankIn, endingsFor, ghostFor, joined, knownFrom, startsFor } = await import("../src/data/finish.ts");
const { PHRASES } = await import("../src/data/phrases.ts");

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
  assert.deepEqual(endingsFor("Fixed it", "worked"), []); assert.ok(endingsFor("Fixed the list", "worked").length, "three words are enough");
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
test("from the first letters on: how they begin themselves, then how an entry often begins, with blanks for the facts", () => {
  assert.deepEqual(ghostFor(known, "Fi"), { rest: "nished [what]", text: "Finished [what]" });
  assert.equal(rest("fix"), "ed [what]"); assert.equal(rest("Fixed "), "[what]"); assert.equal(rest("Done with that. Met "), "[who] about [what]");
  assert.equal(rest("F"), null, "one letter says too little"); assert.equal(rest("Xy"), null);
  assert.equal(ghostFor(known, "Le", "learned").text, "Learned how to [do what]");
  const mine = knownFrom(["Stand up with the team", "Stand up with the founders", "Fixed 3 bugs", "Fixed 3 more bugs"], []);
  assert.equal(ghostFor(mine, "Sta").text, "Stand up with", "their own way comes first");
  assert.deepEqual(startsFor(mine, "worked"), ["Stand up with", "Finished [what]", "Fixed [what]", "Met [who] about [what]"]);
  assert.ok(!mine.starts.some((s) => /\d/.test(s)), "never a figure of another day");
  for (const [kind, all] of Object.entries(PHRASES)) { assert.ok(all.length >= 8, kind); for (const p of all) { assert.ok(blankIn(p), p); assert.ok(!/\d/.test(p), p); } assert.equal(new Set(all).size, all.length); }
});
test("an ending stands behind the last letter only when it changes nothing before it", () => {
  assert.deepEqual(aheadOf("Fixed the list", "so that [who] can [do what]"), { rest: " so that [who] can [do what]", text: "Fixed the list so that [who] can [do what]" });
  assert.equal(aheadOf("Fixed the list ", "so that [who]").text, "Fixed the list so that [who]");
  assert.equal(aheadOf("Fixed the list", "It now takes [time]").rest, ". It now takes [time]");
  assert.equal(aheadOf("Fixed the list.", "so that [who]"), null, "the full stop would have to go");
});
