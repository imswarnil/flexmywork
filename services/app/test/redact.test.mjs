// Stand-in names: what is found, what is left alone, and the way back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { redactor, holdsMark, walk, Cut, letters } from "../src/redact.mjs";
import { AWS_KEY } from "./fake.mjs";

const acme = { id: "1", name: "Acme Freight", confidential: true }, bank = { id: "2", name: "Quill & Sons", confidential: true, alias: "a family printer" }, open = { id: "3", name: "Openco" };
const hub = { id: "p1", name: "Dashboard Hub", companyId: "1" };
const names = (more = {}) => redactor({ companies: [acme, bank, open], projects: [hub, { id: "p2", name: "Press", companyId: "2" }, { id: "p3", name: "Garden", companyId: "3" }],
  hide: [{ word: "Zoë Müller", as: "Person 1", kind: "person" }, { word: "Zoë", as: "Person 2", kind: "person" }, { word: "C++", as: "Lang" }, { word: "田中", as: "Person 3" }, { word: "Straße 9", as: "Place 1" }], ...more });

test("names are found as whole words, whatever the capitals, the joins or the unseen characters", () => {
  const { mask } = names();
  for (const [from, to] of [
    ["ACME FREIGHT shipped", "Company A shipped"], ["acme-freight, acme_freight and acmefreight.com", "Company A, Company A and Company A.com"], ["Acme\nFreight's hub", "Acme\nFreight's hub"],
    ["https://x.test/Acme%20Freight/1", "https://x.test/Company A/1"], ["Ac\u200bme Fre\u00adight", "Company A"], ["(Acme Freight)", "(Company A)"], ["Acme Freightliner", "Acme Freightliner"], ["xAcme Freight", "xAcme Freight"],
    ["Quill & Sons, quill and sons", "a family printer, quill and sons"], ["Dashboard-hub for Openco, Garden", "Project A1 for Openco, Garden"], ["Press", "Project B1"],
    ["Zoe\u0308 Mu\u0308ller and ZOË", "Person 1 and Person 2"], ["C++ and C and c", "Lang and C and c"], ["昨日田中さんと", "昨日Person 3さんと"], ["STRASSE 9 or straße 9", "STRASSE 9 or Place 1"],
  ]) assert.equal(mask(from), to, from);
});

test("a stand-in is steady, is never replaced itself, and never gives a name away", () => {
  const first = names();
  assert.deepEqual([first.given, first.changed], [{ 1: "A", 2: "B", p1: "A1", p2: "B1" }, true]);
  // a company that sorts before the others does not take their letter
  const later = redactor({ companies: [{ id: "0", name: "Zeta Works", confidential: true }, acme], projects: [hub], given: first.given });
  assert.deepEqual([later.mask("Zeta Works and Acme Freight, Dashboard Hub"), later.changed], ["Company C and Company A, Project A1", true]);
  assert.equal(redactor({ companies: [acme], projects: [hub], given: first.given }).changed, false);
  assert.equal(redactor({ hide: [{ word: "Client", as: "Client 1" }] }).mask("Client and client"), "Name 1 and Name 1", "a stand-in that holds the word it hides is not used");
  assert.equal(redactor({ companies: [{ ...acme, alias: "the Acme Freight people" }] }).mask("Acme Freight"), "Company A", "an alias that holds the name is not used");
  assert.deepEqual(redactor({ companies: [{ ...acme, alias: "a firm" }, { ...bank, alias: "a firm" }] }).names.map((n) => n.as), ["a firm", "Company B"], "and one alias cannot stand for two");
  assert.equal(redactor({ companies: [acme, { id: "9", name: "Company A" }] }).mask("Acme Freight"), "Company B", "nor is a real name used as a stand-in");
  assert.equal(redactor({ companies: [acme, { ...acme, id: "8" }] }).mask("Acme Freight"), "Company A", "two jobs at one company are one name");
  assert.deepEqual([letters(0), letters(25), letters(26)], ["A", "Z", "AA"]);
  assert.equal(redactor({ companies: [{ id: "x", name: "Q", confidential: true }] }).mask("Q"), "Company A", "a name of one letter, where it stands alone");
});

test("addresses, numbers, keys and money", () => {
  const { mask } = names(), rich = names({ money: true }).mask;
  for (const t of ["zoe.m+x@acmefreight.com", "+44 20 7946 0958", "(020) 7946 0958", "415-555-0142", "+351 912 345 678"]) assert.match(mask(`Write to ${t}, please`), /^Write to \[(email|phone) hidden\], please$/, t);
  for (const t of ["call me on 555 0142", "phone: 5550142"]) assert.match(mask(t), /\[phone hidden\]$/, t);
  for (const t of ["4111 1111 1111 1111", "4111111111111111", "123-45-6789", "ABCDE1234F", "DE89370400440532013000", "987654321"]) assert.equal(mask(`No ${t}.`), "No [number hidden].", t);
  for (const t of [AWS_KEY, "sk_" + "live_" + "a1B2c3D4e5F6", "gh" + "p_" + "aB3".repeat(12), "Bearer " + "aB3x".repeat(8), "-----BEGIN " + "PRIVATE KEY-----\nabc\ndef\n-----END " + "PRIVATE KEY-----"]) assert.equal(mask(`Key ${t} here`), "Key [key hidden] here");
  for (const t of ["40 million rows in 1.8 s, down to 240 ms", "2026-12-20 and 2026-12-21", "2022-03 to 2024-05", "20261225T101500123Z-1a2b3c4d5e6f", "v1.2.3 on 10.0.0.1", "1,000,000 users", "a1b2c3d".repeat(5), "saved 200-1500 hours"]) assert.equal(mask(t), t);
  for (const t of ["$4,500.50", "€2m", "₹20 lakh", "INR 1200", "300 euros", "18 LPA", "2 million dollars"]) { assert.equal(rich(`Paid ${t} more`), "Paid [amount hidden] more", t); assert.equal(mask(`Paid ${t} more`), `Paid ${t} more`, t); }
  assert.ok(holdsMark("see [Phone hidden]") && !holdsMark("hidden phone"));
});

test("the way back takes exact stand-ins only", () => {
  const { mask, unmask } = names();
  for (const t of ["Shipped Dashboard Hub for Acme Freight with Zoë Müller.", "昨日田中さんと", "Quill & Sons and C++"]) assert.equal(unmask(mask(t)), t);
  for (const t of ["company a", "Company Ab", "Company A1", "XCompany A", "Person 12"]) assert.equal(unmask(t), t);
  assert.equal(unmask(mask("acme-freight")), "Acme Freight", "another spelling comes back as the name is saved");
});

test("texts are cut after names are replaced, and hostile patterns end quickly", () => {
  const { mask } = names();
  assert.deepEqual(walk({ a: new Cut("For Acme Freight today", 12), n: 3, l: ["Zoë"] }, mask), { a: "For Company…", n: 3, l: ["Person 2"] });
  assert.match(walk(new Cut("x".repeat(25), 10, 3), mask), /^x{5}\n\[part 3 of 3\]$/);
  assert.match(walk(new Cut("x".repeat(25), 10, 9), mask), /no part 9/);
  const from = Date.now();
  for (const t of ["1 ".repeat(30000), "a@".repeat(20000), "-".repeat(60000), "Acme ".repeat(12000), "a.".repeat(30000) + "@", "$1,".repeat(20000), "1,".repeat(30000)]) names({ money: true }).mask(t);
  assert.ok(Date.now() - from < 2000, `${Date.now() - from} ms`);
});
