import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { SENSITIVE } from "../src/check.mjs";
import { caller, fakeTable, jwks, ada, bob, rowsOf, ADA, connected } from "./fake.mjs";

const call = caller(makeHandler({ jwks, tableFor: async (sub, email) => fakeTable(sub, email), embed: async () => null }));

test("application details are kept for one person, in the export, and gone with the account's rows", async () => {
  assert.equal((await call("GET", "/api/apply")).apply, null);
  const saved = await call("POST", "/api/apply", { firstName: "Ada", lastName: "Example", email: "ada@example.com", phone: "+44 20 7946 0000", linkedin: "linkedin.com/in/ada-example", answers: [{ q: "Why us?", a: "I like maps." }] });
  assert.equal(saved.status, 200, saved.text);
  assert.equal(saved.apply.linkedin, "https://linkedin.com/in/ada-example");
  assert.equal((await call("POST", "/api/apply", { phone: "" })).apply.phone, "");
  assert.equal((await call("GET", "/api/apply")).apply.answers[0].a, "I like maps.");
  assert.equal((await call("GET", "/api/apply", undefined, bob)).apply, null);
  assert.equal((await call("GET", "/api/export")).apply.firstName, "Ada");
  assert.equal(rowsOf(ADA, "APPLY").length, 1);
});

test("what nobody has to answer is refused, and so is what is no address or number", async () => {
  for (const q of ["What is your gender?", "Are you Hispanic or Latino?", "Do you have a disability?", "Are you a protected veteran?", "Have you been convicted of a crime?", "Passport number", "Date of birth", "Aadhaar number"])
    assert.equal((await call("POST", "/api/apply", { answers: [{ q, a: "x" }] })).status, 422, q);
  for (const q of ["Why do you want to work here?", "Do you manage a team?", "Are you authorised to work in India?", "What languages do you use?"]) assert.ok(!SENSITIVE.test(q), q);
  for (const bad of [{ email: "nope" }, { phone: "call me" }, { website: "not a site" }, { answers: [{ q: "Only this", a: "" }] }, { answers: "x" }]) assert.equal((await call("POST", "/api/apply", bad)).status, 422, JSON.stringify(bad));
  assert.equal((await call("POST", "/api/apply", { gender: "x" })).status, 400);
});

test("a tool that signed in can not read them", async () => {
  await call("POST", "/api/apply", { payWanted: "a private sum of 12345" });
  const { narrowed } = await import("../src/mcp/gate.mjs");
  const { get } = await import("../src/store.mjs");
  assert.equal(await get(narrowed(fakeTable(ADA), { areas: { log: true, projects: true, learning: true, jobs: true, resumes: true }, private: true }), ADA, "APPLY"), undefined);
  void connected;
});

test("a job remembers the resume that was sent and the day it was", async () => {
  const resume = (await call("POST", "/api/resume-doc", { doc: { name: "One" } })).resume;
  const { job } = await call("POST", "/api/job", { title: "Engineer", resumeId: resume.id });
  assert.equal(job.resumeId, resume.id); assert.equal(job.appliedAt, "");
  const sent = (await call("POST", "/api/job", { id: job.id, status: "applied", appliedAt: "1999-01-01" })).job;
  assert.match(sent.appliedAt, /^20[2-9]\d-/);
  assert.equal((await call("POST", "/api/job", { id: job.id, status: "interview" })).job.appliedAt, sent.appliedAt);
  assert.equal((await call("POST", "/api/job", { id: job.id, status: "applied" })).job.appliedAt, sent.appliedAt);
  assert.equal((await call("POST", "/api/job", { id: job.id, status: "saved", resumeId: "" })).job.appliedAt, "");
  assert.equal((await call("POST", "/api/job", { id: job.id, resumeId: "20200101T000000000Z-000000000000" })).status, 422);
});
