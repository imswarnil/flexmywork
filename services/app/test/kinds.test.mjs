// The kinds of an entry since January 2027: worked, learned, challenge. Entries kept before, and apps and connections that still
// say the old words, go on working, and nothing that was stored is changed.
import test from "node:test";
import assert from "node:assert/strict";
import { KINDS, entryFields, kindNow, searchFields } from "../src/check.mjs";
import { wire } from "../src/log.mjs";
import { helpedIn, kindOf } from "../src/propose.mjs";

test("an entry kept as shipped or helped reads as work", () => {
  assert.deepEqual(KINDS, ["worked", "learned", "challenge"]);
  assert.deepEqual(["shipped", "helped", "learned", "challenge", "worked"].map((kind) => wire({ id: "a", kind }).kind), ["worked", "worked", "learned", "challenge", "worked"]);
  assert.equal(kindNow("toString"), "toString", "only the two old words are changed");
  assert.equal(kindNow(undefined), undefined);
});
test("the old words are taken, other words are not", () => {
  assert.equal(entryFields({ text: "Did it", kind: "shipped" }, { create: true }).kind, "worked");
  assert.deepEqual(entryFields({ text: "Showed a new joiner around", kind: "helped" }, { create: true }), { text: "Showed a new joiner around", kind: "worked", helped: true });
  assert.equal(searchFields({ q: "x", kind: "helped" }).kind, "worked");
  for (const kind of ["done", "toString", 4]) assert.throws(() => entryFields({ text: "Did it", kind }, { create: true }), /Unknown kind/);
});
test("helping someone is read from the words, or from what an older entry said", () => {
  assert.ok(helpedIn({ text: "Mentored three engineers", kind: "worked" }));
  assert.ok(helpedIn({ text: "Showed a new joiner around", kind: "helped" }) && helpedIn({ text: "Showed a new joiner around", helped: true }));
  assert.ok(!helpedIn({ text: "Fixed the export", kind: "worked" }) && !helpedIn({}));
});
test("something hard is guessed as a challenge, and only when the words say so", () => {
  assert.deepEqual(["Stuck on the login bug all day", "Could not reproduce the crash", "The release was blocked by a failing test"].map((t) => kindOf(t).kind), ["challenge", "challenge", "challenge"]);
  assert.deepEqual(["Unblocked the release", "Learned how blocked threads are found", "Built the challenge page"].map((t) => kindOf(t).kind), ["worked", "learned", "worked"]);
});
