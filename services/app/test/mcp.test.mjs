// The Claude connector: who may call it, the protocol, and each tool. Every tool runs as the signed-in
// person through the same code as the app, and what the assistant gets back is filtered first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ISSUER, APP_CLIENT } from "../../api/src/token.mjs";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { rows, asked, fakeTable, jwks, token, ADA, BOB, ada, AWS_KEY, rowsOf, caller, measured } from "./fake.mjs";

const CONNECTOR = "connectorclientid0000000000";
process.env.CONNECTOR_CLIENT = CONNECTOR;
const access = (claims = {}) => token({ token_use: "access", aud: undefined, client_id: CONNECTOR, scope: "openid", ...claims });
const adaKey = access(), bobKey = access({ sub: BOB });

const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub) });
const app = caller(handler);
let nextId = 1;
/** One JSON-RPC message to /api/mcp. */
async function rpc(method, params, key = adaKey, more = {}) {
  const res = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/mcp", headers: key ? { authorization: `Bearer ${key}`, "content-type": "application/json" } : {},
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params, ...more }) });
  return { status: res.statusCode, headers: res.headers, raw: res.body, ...(res.body ? JSON.parse(res.body) : {}) };
}
const tool = async (name, args, key) => { const out = await rpc("tools/call", { name, arguments: args }, key); return { ...out, said: out.result?.content?.[0]?.text, isError: out.result?.isError }; };
console.log = () => {};

test("the connector opens only to a token made for the connector, and says where to sign in", async () => {
  const none = await rpc("tools/list", {}, null);
  assert.equal(none.status, 401);
  assert.equal(none.headers["www-authenticate"], 'Bearer resource_metadata="https://app.flexmywork.com/.well-known/oauth-protected-resource/api/mcp"');
  for (const [why, key] of [["the app's own token", ada], ["an access token for the app's client", access({ client_id: APP_CLIENT })], ["an ID token for another client", token({ aud: "someoneelse" })],
    ["expired", access({ exp: 1 })], ["another issuer", access({ iss: "https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_other" })], ["no kind", access({ token_use: undefined })],
    ["an id that could not be a key", access({ sub: "x#y" })], ["a changed signature", adaKey.slice(0, -4) + "AAAA"], ["not a token", "hello"]]) {
    assert.equal((await rpc("tools/call", { name: "add_entry", arguments: { text: "Hello" } }, key)).status, 401, why);
  }
  const basic = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/mcp", headers: { authorization: `AWS4-HMAC-SHA256 Credential=x, Signature=${adaKey}`, "x-fmw-token": adaKey }, body: "{}" });
  assert.equal(basic.statusCode, 401, "what CloudFront's own signature looks like is not a sign-in, and x-fmw-token is not read here");
  assert.equal((await rpc("tools/list", {}, token({ aud: CONNECTOR }))).status, 200, "an ID token made for the connector is accepted too");
  assert.equal((await app("GET", "/api/me", null, adaKey)).status, 401, "and a connector token does not open the app's routes");

  delete process.env.CONNECTOR_CLIENT;
  assert.equal((await rpc("tools/list", {})).status, 401, "with no connector client set, nothing is accepted");
  process.env.CONNECTOR_CLIENT = CONNECTOR;
  assert.equal(rows.size, 0, "nothing was written");
});

test("the metadata names the user pool as the place to sign in", async () => {
  for (const path of ["/.well-known/oauth-protected-resource/api/mcp", "/.well-known/oauth-protected-resource", "/api/.well-known/oauth-protected-resource"]) {
    const res = await handler({ requestContext: { http: { method: "GET" } }, rawPath: path, headers: {} });
    assert.equal(res.statusCode, 200, path);
    assert.deepEqual(JSON.parse(res.body), { resource: "https://app.flexmywork.com/api/mcp", authorization_servers: [ISSUER], bearer_methods_supported: ["header"], scopes_supported: ["openid"], resource_name: "Flexmywork" });
  }
});

test("it speaks the protocol: initialize, ping, tools/list, and plain refusals", async () => {
  const hello = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-ai", version: "1" } });
  assert.deepEqual([hello.status, hello.jsonrpc, hello.result.protocolVersion, hello.result.capabilities, hello.result.serverInfo.name], [200, "2.0", "2025-06-18", { tools: {} }, "flexmywork"]);
  assert.equal(hello.headers["content-type"], "application/json");
  assert.equal((await rpc("initialize", { protocolVersion: "2099-01-01" })).result.protocolVersion, "2025-11-25", "an unknown version is answered with the newest we speak");
  assert.equal((await rpc("initialize", { protocolVersion: "2024-11-05" })).result.protocolVersion, "2024-11-05");
  const sameId = await rpc("ping", {}, adaKey, { id: "abc" });
  assert.deepEqual([sameId.id, sameId.result], ["abc", {}]);

  const note = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/mcp", headers: { authorization: `Bearer ${adaKey}` }, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) });
  assert.deepEqual([note.statusCode, note.body], [202, ""]);
  const list = await rpc("tools/list", {});
  assert.deepEqual(list.result.tools.map((t) => t.name), ["add_entry", "search_log", "list_entries", "get_profile"]);
  for (const t of list.result.tools) assert.ok(t.description.length > 20 && t.inputSchema.type === "object" && !("run" in t), t.name);
  assert.deepEqual(list.result.tools.map((t) => t.annotations.readOnlyHint), [false, true, true, true]);

  assert.equal((await rpc("resources/list", {})).error.code, -32601);
  assert.equal((await rpc("tools/call", { name: "delete_everything", arguments: {} })).error.code, -32602);
  const get = await handler({ requestContext: { http: { method: "GET" } }, rawPath: "/api/mcp", headers: { authorization: `Bearer ${adaKey}` } });
  assert.deepEqual([get.statusCode, get.headers.allow], [405, "POST"], "no event stream");
  for (const body of ["not json", "[]", JSON.stringify([{ jsonrpc: "2.0", id: 1, method: "ping" }]), JSON.stringify({ id: 1, method: "ping" }), "x".repeat(LIMITS.bodyBytes + 1)]) {
    const res = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/mcp", headers: { authorization: `Bearer ${adaKey}` }, body });
    assert.deepEqual([res.statusCode, typeof JSON.parse(res.body).error.code], [400, "number"], body.slice(0, 20));
  }
});

let hub;
test("add_entry writes through the same checks and limits as the app", async () => {
  const acme = (await app("POST", "/api/company", { name: "Acme Freight", role: "Engineer", start: "2022-03", confidential: true, alias: "a global freight firm" })).company;
  hub = (await app("POST", "/api/project", { name: "Dashboard Hub", companyId: acme.id, about: "Reports for Acme Freight carriers." })).project;
  await app("POST", "/api/project", { name: "Bird feeder cam", about: "A camera in the garden." });

  const lines = await measured(async () => {
    const made = await tool("add_entry", { text: "  Shipped the bird   counter. ", kind: "learned", tags: ["#Birds"], project: "bird feeder CAM", date: "2026-12-20", private: true, source: "app", id: "x", userId: BOB });
    assert.deepEqual([made.status, made.isError], [200, false]);
    assert.match(made.said, /^Added to the log\.\n- 2026-12-20 \[learned\] Shipped the bird counter\. \(#birds; project: Bird feeder cam; id: \d{8}T\d{9}Z-[0-9a-f]{12}\)$/);
  });
  assert.deepEqual(lines.map((l) => l.Route || "ActivePeople"), ["mcp add_entry"], "counted as its own feature (Ada was already seen today, through the app)");
  const [row] = rowsOf(ADA, "ENTRY#");
  assert.deepEqual([row.text, row.kind, row.tags, row.source, row.private, row.date, row.project, row.pk], ["Shipped the bird counter.", "learned", ["birds"], "claude", false, "2026-12-20", undefined, `USER#${ADA}`]);
  assert.equal(row.projectId, rowsOf(ADA, "PROJECT#").find((p) => p.name === "Bird feeder cam").id, "a project named as the person names it is linked");
  await tool("add_entry", { text: "Tidied the shed.", project: "Shed" });
  assert.equal(rowsOf(ADA, "ENTRY#").find((r) => r.text === "Tidied the shed.").project, "Shed", "an unknown project is kept as free text");

  for (const [args, re] of [[{}, /Write something first/], [{ text: 5 }, /Write something first/], [{ text: "x".repeat(LIMITS.entryText + 1) }, /too long/], [{ text: "ok", kind: "boasted" }, /Unknown kind/],
    [{ text: "ok", date: "yesterday" }, /date/], [{ text: `the key is ${AWS_KEY}` }, /key or a password/], [{ text: "ok", tags: ["has space"] }, /tag/]]) {
    const out = await tool("add_entry", args);
    assert.deepEqual([out.status, out.isError, re.test(out.said)], [200, true, true], JSON.stringify(args).slice(0, 40));
  }
  assert.equal(rowsOf(ADA, "ENTRY#").length, 2, "none of those was stored");
  rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`).n = LIMITS.entriesPerDay;
  const over = await tool("add_entry", { text: "One too many" });
  assert.deepEqual([over.isError, /100 entries today/.test(over.said)], [true, true], "the same daily limit as the app");
  rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`).n = 2;
  assert.equal((await tool("add_entry", { text: "Bob's own" }, bobKey)).isError, false);
  assert.equal(rowsOf(BOB, "ENTRY#").length, 1);
});

test("what the assistant reads leaves out private entries and replaces confidential names", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 5000 });
  for (const body of [{ text: "Fixed the carrier report for Acme Freight in Dashboard Hub.", projectId: hub.id, tags: ["reports"] }, { text: "Salary talk went badly. Private words.", private: true, tags: ["reports"] },
    { text: "Wrote the ACME FREIGHT onboarding notes.", project: "Dashboard Hub" }]) { t.mock.timers.tick(1000); assert.equal((await app("POST", "/api/entry", body)).status, 200); }

  const list = await tool("list_entries", {});
  assert.equal(list.isError, false);
  const shown = list.said.split("\n");
  assert.deepEqual(shown.slice(0, 2), [
    shown[0].match(/^- \d{4}-\d\d-\d\d \[shipped\] Wrote the a global freight firm onboarding notes\. \(project: a project at a global freight firm; id: .+\)$/)?.[0],
    shown[1].match(/^- \d{4}-\d\d-\d\d \[shipped\] Fixed the carrier report for a global freight firm in a project at a global freight firm\. \(#reports; project: a project at a global freight firm; id: .+\)$/)?.[0],
  ]);
  assert.equal(shown.length, 5, "four entries and the closing line; the private one is not among them");
  assert.equal(shown.at(-1), "That is the end of the log.");

  const found = await tool("search_log", { q: "salary private words report" });
  assert.ok(found.said.includes("carrier report") && /matched by words/.test(found.said));
  const profile = await tool("get_profile", {});
  for (const said of [list.said, found.said, profile.said, (await tool("search_log", { tag: "reports" })).said, (await tool("search_log", { project: "Dashboard Hub" })).said]) {
    for (const leak of ["Acme", "ACME", "Dashboard Hub", "Salary", "Private words", "carriers.", "vec", ADA, "USER#"]) assert.ok(!said.includes(leak), `${leak} in: ${said.slice(0, 80)}`);
  }
  assert.equal((await tool("search_log", { q: "salary" })).said, "Nothing in the log matches.", "a private entry cannot be found by its words either");
  assert.match((await tool("search_log", { project: "dashboard hub" })).said, /^1 entry/);
  assert.match((await tool("search_log", { project: "Shed" })).said, /Tidied the shed/);
  assert.match((await tool("search_log", { tag: "reports" })).said, /^1 entry, best match first \(matched by words\)\.\n- /);

  await app("POST", "/api/me", { name: "Ada L.", headline: "Engineer at Acme Freight", targetRole: "Staff Engineer" });
  await app("POST", "/api/skill", { name: "Go", level: "advanced" });
  await app("POST", "/api/skill", { name: "Rust", wantToLearn: true });
  const me = (await tool("get_profile", {})).said;
  assert.equal(me, ["Name: Ada L.", "Headline: Engineer at a global freight firm", "Wants to be: Staff Engineer", "Entries in the log: 5", "Companies:\n- Engineer at a global freight firm (2022-03 to now)",
    "Projects:\n- Bird feeder cam: A camera in the garden.\n- a project at a global freight firm", "Skills: Go (advanced), Rust (wants to learn)"].join("\n"));
});

test("list_entries pages, and every tool is one person's own", async () => {
  const one = await tool("list_entries", { limit: 3 });
  const next = one.said.match(/before="([^"]+)"/)?.[1];
  assert.ok(next && one.said.split("\n").length === 3, "three were read, the private one left out: two entries and where to go on");
  const two = await tool("list_entries", { limit: 50, before: next });
  assert.ok(two.said.endsWith("That is the end of the log.") && !two.said.includes(next));
  for (const args of [{ limit: 0 }, { limit: 51 }, { limit: "all" }, { before: "PROFILE" }]) assert.equal((await tool("list_entries", args)).isError, true, JSON.stringify(args));
  for (const args of [{ q: 5 }, { limit: 500 }, { from: "last week" }, { q: `find ${AWS_KEY}` }]) assert.equal((await tool("search_log", args)).isError, true, JSON.stringify(args));

  const bobs = (await tool("list_entries", {}, bobKey)).said;
  assert.ok(bobs.includes("Bob's own") && !bobs.includes("bird") && !bobs.includes("freight"));
  assert.equal((await tool("search_log", { q: "bird counter carrier report" }, bobKey)).said, "Nothing in the log matches.");
  assert.equal((await tool("list_entries", { before: next }, bobKey)).said.includes("freight"), false, "Ada's id as a cursor shows nothing of hers");
  assert.match((await tool("get_profile", {}, bobKey)).said, /^Name: \(not set\)\nEntries in the log: 1$/);
  assert.ok(asked.every((a) => a.pk === `USER#${a.sub}`), "no request ever named a partition that was not its own");

  rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`).searches = LIMITS.searchesPerDay;
  const over = await tool("search_log", { q: "anything" });
  assert.deepEqual([over.isError, /searches today/.test(over.said)], [true, true]);
});

test("the connector's own way in serves the connector only, and only through CloudFront", async () => {
  process.env.CONNECTOR_ONLY = "1"; process.env.EDGE_SECRET = "edge-secret-for-tests";
  try {
    const call = (path, method, headers, body) => handler({ requestContext: { http: { method } }, rawPath: path, headers, body });
    const edge = { "x-fmw-edge": "edge-secret-for-tests" };
    assert.equal((await call("/api/mcp", "POST", { authorization: `Bearer ${adaKey}` }, JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }))).statusCode, 401, "straight to the function, without CloudFront's header");
    assert.equal((await call("/api/mcp", "POST", { authorization: `Bearer ${adaKey}`, "x-fmw-edge": "guess" }, "{}")).statusCode, 401);
    assert.equal((await call("/.well-known/oauth-protected-resource/api/mcp", "GET", {})).statusCode, 401);
    assert.equal((await call("/api/mcp", "POST", { ...edge, authorization: `Bearer ${adaKey}` }, JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }))).statusCode, 200);
    assert.equal((await call("/.well-known/oauth-protected-resource/api/mcp", "GET", edge)).statusCode, 200);
    assert.equal((await call("/api/me", "GET", { ...edge, "x-fmw-token": ada })).statusCode, 400, "the app's routes are not served there, even with the app's token");
    assert.equal((await call("/api/entry", "POST", { ...edge, "x-fmw-token": ada }, JSON.stringify({ text: "x" }))).statusCode, 400);
  } finally { delete process.env.CONNECTOR_ONLY; delete process.env.EDGE_SECRET; }
});
