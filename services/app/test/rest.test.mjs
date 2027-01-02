// /api/v1: the same tools, gate, settings and limits as the connector, under plain addresses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { rows, fakeTable, jwks, ADA, BOB, ada, rowsOf, caller, connected, measured } from "./fake.mjs";

const log = console.log;
console.log = () => {};
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub) });
const app = caller(handler);
const save = async (path, body) => { const out = await app("POST", `/api/${path}`, body); assert.equal(out.status, 200, out.error); return out; };
const key = connected(ADA, { kind: "app" }), reader = connected(ADA, { write: false, kind: "app" });
async function v1(method, path, { body, token = key, query } = {}) {
  const res = await handler({ requestContext: { http: { method } }, rawPath: `/api/v1/${path}`, headers: token ? { authorization: `Bearer ${token}` } : {}, queryStringParameters: query, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  return { status: res.statusCode, headers: res.headers, raw: res.body, ...JSON.parse(res.body) };
}
const at = {};

test("reading and writing go through the gate: private entries stay out, hidden names stay hidden", async () => {
  at.company = (await save("company", { name: "Acme Freight", confidential: true })).company;
  at.project = (await save("project", { name: "Dashboard Hub", companyId: at.company.id })).project;
  await save("entry", { text: "PRIVATE-NOTE about pay", private: true });
  await save("entry", { text: "Shipped the report for Acme Freight", projectId: at.project.id });
  await save("skill", { name: "Go", level: "advanced" }); await save("skill", { name: "Rust", wantToLearn: true });
  await save("goal", { title: "Learn Rust", steps: [{ text: "Read the book" }] });
  at.job = (await save("job", { title: "Engineer", company: "Openco", text: "Ask Acme Freight" })).job;
  at.resume = (await save("resume-doc", { name: "One", doc: { id: "r", header: { name: "Ada", title: "At Acme Freight" }, sections: [] } })).resume;

  const all = {};
  for (const path of ["me", "overview", "entries", "projects", `projects/${at.project.id}`, "skills", "goals", "jobs", `jobs/${at.job.id}`, "resumes", `resumes/${at.resume.id}`]) { all[path] = await v1("GET", path); assert.equal(all[path].status, 200, `${path}: ${all[path].raw}`); }
  for (const [path, out] of Object.entries(all)) for (const leak of ["Acme", "Dashboard Hub", "PRIVATE-NOTE", "USER#", ADA]) assert.ok(!out.raw.includes(leak), `${path} gives away ${leak}`);
  assert.deepEqual([all.entries.entries.length, all.entries.entries[0].text, all.entries.entries[0].project], [1, "Shipped the report for Company A", "Project A1"], "data, not text");
  assert.deepEqual([all.skills.skills, all.skills.learning, "goals" in all.skills], [[{ name: "Go", level: "advanced" }], [{ name: "Rust" }], false]);
  assert.deepEqual([all.goals.goals[0].title, "skills" in all.goals, all.me.canWrite, "log" in all.me], ["Learn Rust", false, "yes", false]);
  assert.equal((await v1("GET", "entries", { query: { q: "report", limit: "5" } })).matchedBy !== undefined, true, "a filter searches");
  assert.equal((await v1("GET", "entries", { query: { limit: "1" } })).entries.length, 1);

  const made = await v1("POST", "entries", { body: { text: "Met Company A about Project A1", kind: "helped" } });
  assert.equal(made.status, 201);
  const row = rowsOf(ADA, "ENTRY#").find((r) => r.id === made.added.id);
  assert.deepEqual([row.text, row.source], ["Met Acme Freight about Dashboard Hub", "api"]);
  const { id } = made.added;
  assert.equal((await v1("PATCH", `entries/${id}`, { body: { text: "Changed" } })).changed.text, "Changed");
  assert.deepEqual([(await v1("DELETE", `entries/${id}`)).removed, rowsOf(ADA, "ENTRY#").some((r) => r.id === id)], [id, false]);
  const theirs = rowsOf(ADA, "ENTRY#")[0];
  assert.equal((await v1("DELETE", `entries/${theirs.id}`)).status, 422, "one written in the app is removed in the app");
});

test("scopes, settings and bad requests, each with a line and never a 403 or 404", async () => {
  const no = await v1("POST", "entries", { token: reader, body: { text: "x" } });
  assert.deepEqual([no.status, no.error], [422, "insufficient_scope"]);
  assert.equal((await v1("GET", "me", { token: reader })).status, 200);
  await save("claude-settings", { areas: { jobs: false } });
  assert.deepEqual([(await v1("GET", "jobs")).status, (await v1("GET", "jobs")).error], [422, "switched_off"]);
  await save("claude-settings", { areas: { jobs: true } });
  for (const [why, status, method, path, opts] of [["no token", 401, "GET", "me", { token: null }], ["the app's token", 401, "GET", "me", { token: ada }], ["nothing there", 400, "GET", "files"], ["too deep", 400, "GET", "entries/a/b"], ["not a way in", 405, "DELETE", "projects"], ["one entry cannot be read by id", 405, "GET", "entries/x"],
    ["no body", 400, "POST", "entries"], ["a list", 400, "POST", "entries", { body: [] }], ["too large", 400, "POST", "entries", { body: `{"text":"${"x".repeat(20000)}"}` }], ["two ids", 400, "PATCH", "entries/x", { body: { id: "y" } }], ["an id for a new one", 400, "POST", "entries", { body: { id: "y", text: "x" } }],
    ["a field we do not know", 422, "POST", "entries", { body: { text: "x", source: "app" } }], ["a word in the query we do not know", 422, "GET", "projects", { query: { secret: "1" } }], ["a query where none is taken", 400, "GET", "skills", { query: { page: "2" } }], ["not a number", 422, "GET", "projects", { query: { page: "two" } }], ["someone's id", 400, "GET", `jobs/${at.job.id}`, { token: connected(BOB) }]]) {
    const out = await v1(method, path, opts);
    assert.equal(out.status, status, `${why}: ${out.raw}`);
    assert.ok(typeof out.error === "string" && typeof out.message === "string", why);
  }
  assert.ok(!Object.keys((await v1("GET", "me")).headers).some((h) => /access-control/i.test(h)), "no page in a browser can read it");
});

test("counted like the connector, by name only", async () => {
  const today = rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`), before = today.claude;
  assert.deepEqual((await measured(() => v1("GET", "projects"))).map((l) => l.Route), ["v1 list_projects"]);
  assert.equal(rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`).claude, before + 1);
  rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`).claude = 2000;
  assert.deepEqual([(await v1("GET", "projects")).status, (await v1("GET", "projects")).error], [429, "too_many_requests"]);
});

test("the description other programs read is public and matches", async () => {
  const doc = await v1("GET", "openapi.json", { token: null });
  assert.deepEqual([doc.status, doc.openapi, Object.keys(doc.paths).length], [200, "3.1.0", 14]);
  assert.deepEqual(doc.paths["/entries"].post.requestBody.content["application/json"].schema.required, ["text"]);
  assert.ok(doc.paths["/entries"].get.parameters.some((p) => p.name === "q") && doc.paths["/entries/{id}"].patch.parameters[0].in === "path");
  assert.deepEqual(doc.paths["/evidence"].get.parameters.map((p) => p.name), ["jobId", "perPoint"]);
  assert.ok(doc.paths["/resumes/{id}"].post.requestBody.content["application/json"].schema.properties.add);
  console.log = log;
});
