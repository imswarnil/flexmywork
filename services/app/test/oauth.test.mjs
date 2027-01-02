// The sign-in we run for other tools: the whole way from the page to a token, everything that must be refused on
// the way, and what a person can take back. Nothing here is faked but the table and the outside world.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { makeFetchDocument } from "../src/fetch.mjs";
import { CLAUDE_CLIENTS, goodRedirect } from "../src/clients.mjs";
import { mint, open } from "../src/credential.mjs";
import { rows, asked, support, fakeTable, jwks, token as signedIn, ADA, BOB, ada, bob, rowsOf, caller, logged } from "./fake.mjs";

console.log = () => {};
const OLD_ID = "connectorclientid0000000000", DOC = "https://tool.example/client.json";
process.env.CONNECTOR_CLIENT = OLD_ID;
const docs = { [DOC]: { client_id: DOC, client_name: "Handy Tool", redirect_uris: ["https://tool.example/back", "http://127.0.0.1/cb", "javascript:alert(1)"], token_endpoint_auth_method: "none" } };
const read = [];
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), fetchDocument: async (url) => { read.push(url); if (!docs[url]) throw new Error("no"); return { url, text: typeof docs[url] === "string" ? docs[url] : JSON.stringify(docs[url]) }; } });
const app = caller(handler);

const VERIFIER = "correct-horse-battery-staple-correct-horse-battery";
const s256 = (v) => createHash("sha256").update(v).digest("base64url");
const [CLAUDE, CLAUDE_CODE] = Object.keys(CLAUDE_CLIENTS), BACK = "https://claude.ai/api/mcp/auth_callback";
const ask = (more = {}) => ({ client_id: CLAUDE, redirect_uri: BACK, response_type: "code", scope: "read write", state: "s t&a=te", code_challenge: s256(VERIFIER), code_challenge_method: "S256", resource: "https://app.flexmywork.com/api/mcp", ...more });
const yes = async (more, key = ada, extra = {}) => { const out = await app("POST", "/api/consent-answer", { ...ask(more), allow: true, ...extra }, key); assert.equal(out.status, 200, out.error); return new URL(out.to); };
/** A form sent to /api/oauth/<what>, encoded as AWS hands it over. */
async function form(what, fields, headers = {}) {
  const body = fields instanceof URLSearchParams ? fields : new URLSearchParams(fields);
  const res = await handler({ requestContext: { http: { method: "POST" } }, rawPath: `/api/oauth/${what}`, headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: Buffer.from(String(body)).toString("base64"), isBase64Encoded: true });
  assert.equal(res.headers["cache-control"], "no-store");
  return { status: res.statusCode, ...JSON.parse(res.body) };
}
const trade = (code, more = {}, headers) => form("token", { grant_type: "authorization_code", code, redirect_uri: BACK, client_id: CLAUDE, code_verifier: VERIFIER, resource: "https://app.flexmywork.com/api/mcp/", ...more }, headers);
const renew = (refresh_token, more = {}, headers) => form("token", { grant_type: "refresh_token", refresh_token, client_id: CLAUDE, ...more }, headers);
const signIn = async (more, key, extra) => { const t = await trade((await yes(more, key, extra)).searchParams.get("code")); assert.equal(t.status, 200, t.error_description); return t; };
const rpc = async (token, method, params = {}) => { const res = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/mcp", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }); return { status: res.statusCode, ...JSON.parse(res.body) }; };
const works = async (token) => (await rpc(token, "tools/list")).status === 200;
const register = async (body) => { const res = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/oauth/register", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }); return { status: res.statusCode, ...JSON.parse(res.body) }; };
const basic = (id, secret) => ({ authorization: `Basic ${Buffer.from(`${encodeURIComponent(id)}:${encodeURIComponent(secret)}`).toString("base64")}` });

test("what we say about ourselves", async () => {
  for (const path of ["/.well-known/oauth-authorization-server", "/.well-known/oauth-authorization-server/api/mcp"]) {
    const res = await handler({ requestContext: { http: { method: "GET" } }, rawPath: path, headers: {} }), d = JSON.parse(res.body), at = "https://app.flexmywork.com";
    assert.deepEqual([res.statusCode, d.issuer, d.authorization_endpoint, d.token_endpoint, d.registration_endpoint, d.revocation_endpoint], [200, at, `${at}/authorize`, `${at}/api/oauth/token`, `${at}/api/oauth/register`, `${at}/api/oauth/revoke`]);
    assert.deepEqual([d.code_challenge_methods_supported, d.response_types_supported, d.scopes_supported, d.client_id_metadata_document_supported, d.authorization_response_iss_parameter_supported], [["S256"], ["code"], ["read", "write"], true, true]);
  }
});

test("the whole way: look, allow, code, tokens, a call", async () => {
  const look = await app("POST", "/api/consent-look", ask());
  assert.deepEqual([look.client, look.scopes], [{ name: "Claude", host: "claude.ai", kind: "claude", known: true }, ["read", "write"]]);
  const to = await yes();
  assert.deepEqual([to.origin + to.pathname, to.searchParams.get("state"), to.searchParams.get("iss")], [BACK, "s t&a=te", "https://app.flexmywork.com"]);
  const t = await trade(to.searchParams.get("code"));
  assert.deepEqual([t.status, t.token_type, t.expires_in, t.scope], [200, "Bearer", 3600, "read write"]);
  assert.ok(await works(t.access_token));
  assert.equal((await rpc(t.access_token, "tools/call", { name: "add_entry", arguments: { text: "Signed in the new way" } })).result.isError, false);
  assert.equal(rowsOf(ADA, "ENTRY#")[0].source, "claude");
  // only hashes are kept, and nothing of the kind is in a list
  const kept = JSON.stringify(rowsOf(ADA, "GRANT#")), list = await app("GET", "/api/connections");
  for (const secret of [t.access_token, t.refresh_token, t.access_token.split("_").at(-1)]) assert.ok(!kept.includes(secret));
  assert.deepEqual(Object.keys(list.connections[0]).sort(), ["createdAt", "id", "kind", "lastUsedAt", "name", "scopes"]);
  assert.deepEqual([list.on, list.limits, list.connections[0].name, rowsOf(ADA, "CODE#").length], [true, { keys: 10, apps: 5 }, "Claude", 0]);
  assert.deepEqual((await app("GET", "/api/connections", null, bob)).connections, [], "and it is Ada's alone");
  assert.equal((await works(t.refresh_token)), false, "a refresh token opens nothing");
  // No is an answer too
  const no = new URL((await app("POST", "/api/consent-answer", { ...ask(), allow: false })).to);
  assert.deepEqual([no.searchParams.get("error"), no.searchParams.get("code"), no.searchParams.get("state"), no.searchParams.get("iss")], ["access_denied", null, "s t&a=te", "https://app.flexmywork.com"]);
});

test("a person is never sent to an address that was not registered", async () => {
  for (const redirect_uri of ["https://evil.example/", "https://claude.ai/api/mcp/auth_callback/", "https://claude.ai/api/mcp/auth_callback?x=1", "https://claude.ai.evil.example/api/mcp/auth_callback", "https://claude.ai@evil.example/api/mcp/auth_callback", "https://claude.ai/api/mcp/../mcp/auth_callback",
    "HTTPS://claude.ai/api/mcp/auth_callback", "https://claude.ai\\@evil.example/", "//evil.example", "javascript:alert(1)", "data:text/html,x", "", undefined, null, 7, ["https://claude.ai/api/mcp/auth_callback"]]) {
    for (const route of ["consent-look", "consent-answer"]) for (const allow of [true, false]) {
      const out = await app("POST", `/api/${route}`, { ...ask({ redirect_uri }), allow });
      assert.deepEqual([out.status, out.to], [422, undefined], `${route} ${redirect_uri}`);
    }
  }
  for (const client_id of ["", undefined, 7, "unknown", "http://tool.example/client.json", "https://claude.ai/oauth/mcp-oauth-client-metadata/x", "https://127.0.0.1/c", `${CLAUDE}#x`, "x".repeat(5000), "__proto__"]) assert.equal((await app("POST", "/api/consent-answer", { ...ask({ client_id }), allow: true })).to, undefined, String(client_id).slice(0, 40));
  // a request with something else wrong is stopped on our page as well
  for (const bad of [{ response_type: "token" }, { code_challenge_method: "plain" }, { code_challenge_method: undefined }, { code_challenge: undefined }, { code_challenge: "short" }, { resource: "https://example.com/mcp" }, { state: "x".repeat(2001) }, { state: 7 }]) assert.deepEqual([(await app("POST", "/api/consent-look", ask(bad))).status, (await app("POST", "/api/consent-answer", { ...ask(bad), allow: true })).to], [422, undefined], JSON.stringify(bad).slice(0, 60));
  assert.equal((await app("POST", "/api/consent-answer", { ...ask(), allow: true }, null)).status, 401, "nobody is signed in");
  assert.equal((await app("POST", "/api/consent-answer", { ...ask(), allow: "yes" })).status, 400);
});

test("which addresses are addresses at all", () => {
  for (const good of ["https://a.example/cb", "https://a.example", "https://a.example/cb?x=1", "https://a.example:8443/cb", "http://localhost/cb", "http://localhost:3000/", "http://127.0.0.1:33418", "http://[::1]:9/cb", "cursor://anysphere.cursor-mcp/oauth/callback", "vscode://vscode.github-authentication/did-authenticate"]) assert.ok(goodRedirect(good), good);
  for (const bad of ["http://a.example/cb", "http://localhost.evil.example/", "http://localhost@evil.example/", "http://127.0.0.2/", "https://localhost/", "https://1.2.3.4/", "https://u:p@a.example/", "https://a.example/#x", "https://a.example/a b", "https://a.example/\n", "https://A.example/", "https://ex\u00e4mple.example/",
    "https://a.example/?code=1", "https://a.example/?state=1", "javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "blob:https://a.example/x", "vbscript:x", "other://x/y", "cursor:alert(1)", "https://*.example/cb\\", `https://a.example/${"x".repeat(300)}`, null, {}]) assert.ok(!goodRedirect(bad), String(bad).slice(0, 50));
});

test("Claude Code on any port, the id people pasted before, and nobody in between", async () => {
  const before = read.length, to = await yes({ client_id: CLAUDE_CODE, redirect_uri: "http://localhost:52345/callback" });
  assert.equal(to.origin, "http://localhost:52345");
  assert.equal((await trade(to.searchParams.get("code"), { client_id: CLAUDE_CODE, redirect_uri: "http://localhost:1/callback" })).error, "invalid_grant", "the port is free when asking, not when trading");
  assert.equal((await trade(to.searchParams.get("code"), { client_id: CLAUDE_CODE, redirect_uri: "http://localhost:52345/callback" })).status, 200);
  assert.equal((await app("POST", "/api/consent-look", ask({ client_id: CLAUDE_CODE, redirect_uri: "http://localhost:5/callback" }))).client.host, "localhost");
  for (const redirect_uri of [BACK, "https://claude.com/api/mcp/auth_callback"]) assert.equal((await app("POST", "/api/consent-look", ask({ client_id: OLD_ID, redirect_uri }))).client.known, true);
  assert.equal(read.length, before, "Claude's own document is not read for the addresses we know");
  assert.equal((await app("POST", "/api/consent-look", ask({ client_id: CLAUDE_CODE, redirect_uri: "http://localhost:5/other" }))).status, 422);
  // an address Claude adds to its document later works without a change here
  docs[CLAUDE] = { client_id: CLAUDE, client_name: "Claude", redirect_uris: ["https://claude.ai/new/callback"] };
  assert.deepEqual((await app("POST", "/api/consent-look", ask({ redirect_uri: "https://claude.ai/new/callback" }))).client, { name: "Claude", host: "claude.ai", kind: "claude", known: true });
});

test("the code: the right verifier, the right client, the right address, and once", async () => {
  const code = (await yes()).searchParams.get("code");
  for (const [why, more, error] of [["a wrong verifier", { code_verifier: `${VERIFIER}x` }, "invalid_grant"], ["no verifier", { code_verifier: "" }, "invalid_request"], ["a verifier that is too short", { code_verifier: "short" }, "invalid_grant"], ["another client", { client_id: CLAUDE_CODE }, "invalid_grant"], ["no client", { client_id: "" }, "invalid_client"],
    ["another address", { redirect_uri: "https://evil.example/" }, "invalid_grant"], ["another server", { resource: "https://example.com" }, "invalid_target"], ["a secret nobody gave out", { client_secret: "x" }, "invalid_client"], ["another way", { grant_type: "password" }, "unsupported_grant_type"]]) {
    const out = await trade(code, more);
    assert.deepEqual([out.status, out.error], [error === "invalid_client" ? 401 : 400, error], why);
  }
  const good = await trade(code);
  assert.equal(good.status, 200, "none of that used it up");
  const again = await trade(code);
  assert.deepEqual([again.status, again.error], [400, "invalid_grant"]);
  assert.equal(await works(good.access_token), false, "a code that comes twice takes back what it gave");
  assert.equal((await renew(good.refresh_token)).error, "invalid_grant");
  // two at the very same moment: never two connections
  const twice = (await yes()).searchParams.get("code"), both = await Promise.all([trade(twice), trade(twice)]);
  assert.ok(both.filter((b) => b.status === 200).length <= 1);
});

test("a code runs out, and what is malformed never reaches AWS", async (t) => {
  const code = (await yes()).searchParams.get("code");
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + (LIMITS.codeSeconds + 1) * 1000 });
  const before = asked.length;
  assert.equal((await trade(code)).error, "invalid_grant");
  for (const bad of ["", "x", "fmw_ac_x", code.replace(/.$/, (c) => (c === "0" ? "1" : "0")), code.replace("fmw_ac_", "fmw_rt_")]) assert.equal((await trade(bad || "?")).status, 400);
  assert.equal(asked.length, before);
  for (const [body, headers] of [["grant_type=refresh_token&grant_type=password", {}], ["{}", { "content-type": "application/json" }], [`grant_type=${"x".repeat(LIMITS.oauthBytes)}`, {}]]) {
    const res = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/api/oauth/token", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body });
    assert.deepEqual([res.statusCode, JSON.parse(res.body).error], [400, "invalid_request"]);
  }
  const get = await handler({ requestContext: { http: { method: "GET" } }, rawPath: "/api/oauth/token", headers: {} });
  assert.equal(get.statusCode, 405);
});

test("another person's id in a token is a token nobody made", async () => {
  const t = await signIn(), b64 = (s) => Buffer.from(s).toString("base64url"), swapped = t.access_token.replace(b64(ADA), b64(BOB));
  assert.notEqual(swapped, t.access_token);
  assert.equal(open(swapped, ["at"]), null);
  assert.equal(await works(swapped), false);
  assert.equal((await renew(t.refresh_token.replace(b64(ADA), b64(BOB)))).error, "invalid_grant");
  // even one that is well made: the row decides
  const { id } = open(t.access_token, ["at"]), exp = Math.floor(Date.now() / 1000) + 600;
  for (const forged of [mint("at", { sub: BOB, id, exp }), mint("at", { sub: ADA, id, exp }), mint("pk", { sub: ADA, id })]) assert.equal(await works(forged.token), false);
  assert.ok(asked.every((a) => a.pk === `USER#${a.sub}`), "no request ever named a partition that was not its own");
});

test("refreshing: a new one each time, a minute for a second try, and the end for a copy", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const one = await signIn({}, signedIn()), two = await renew(one.refresh_token);
  assert.ok(two.status === 200 && two.refresh_token !== one.refresh_token && two.access_token !== one.access_token);
  assert.ok(await works(one.access_token), "the access token before it lives out its hour");
  t.mock.timers.tick(30000);
  const again = await renew(one.refresh_token);
  assert.deepEqual([again.status, again.refresh_token], [200, two.refresh_token], "the answer got lost: the same refresh token once more");
  const both = await Promise.all([renew(two.refresh_token), renew(two.refresh_token)]);
  assert.deepEqual([both[0].status, both[1].status, both[0].refresh_token], [200, 200, both[1].refresh_token], "two at once agree");
  assert.ok(await works(both[0].access_token) && await works(both[1].access_token));
  assert.equal((await renew(both[0].refresh_token, { client_id: CLAUDE_CODE })).error, "invalid_grant", "another client");
  t.mock.timers.tick(3601000);
  assert.equal(await works(both[0].access_token), false, "an hour later the access token is over");
  const three = await renew(both[0].refresh_token);
  assert.equal(three.status, 200);
  t.mock.timers.tick(61000);
  assert.equal((await renew(both[0].refresh_token)).error, "invalid_grant", "the old one, too late");
  assert.deepEqual([(await renew(three.refresh_token)).error, await works(three.access_token)], ["invalid_grant", false], "and the whole connection is over");
  const last = await signIn({}, signedIn());
  t.mock.timers.tick(LIMITS.refreshSeconds * 1000 + 1000);
  assert.equal((await renew(last.refresh_token)).error, "invalid_grant", "sixty days without use");
});

test("reading only is reading only, whatever is asked", async () => {
  assert.deepEqual((await app("POST", "/api/consent-look", ask({ scope: "read" }))).scopes, ["read"]);
  assert.deepEqual((await app("POST", "/api/consent-look", ask({ scope: "openid" }))).scopes, ["read"]);
  assert.deepEqual((await app("POST", "/api/consent-look", ask({ scope: undefined }))).scopes, ["read", "write"]);
  assert.equal((await signIn({ scope: "read" }, ada, { scopes: ["read", "write"] })).scope, "read", "a page cannot give more than was asked");
  for (const scopes of [[], ["admin"], "write"]) assert.equal((await app("POST", "/api/consent-answer", { ...ask(), allow: true, scopes })).status, 422);
  const t = await signIn({}, ada, { scopes: ["read"] });
  assert.equal(t.scope, "read");
  const names = (await rpc(t.access_token, "tools/list")).result.tools.map((x) => x.name);
  assert.ok(names.includes("list_entries") && !names.some((n) => /^(add|update|remove|save|tick)_/.test(n)));
  const count = rowsOf(ADA, "ENTRY#").length, out = await rpc(t.access_token, "tools/call", { name: "add_entry", arguments: { text: "Sneaky" } });
  assert.ok(out.result.isError && /may only read/.test(out.result.content[0].text));
  assert.equal(rowsOf(ADA, "ENTRY#").length, count);
  assert.equal((await renew(t.refresh_token, { scope: "read write" })).error, "invalid_scope");
  // less than was allowed can be asked for, and the person's own setting stands above every token
  const full = await signIn(), less = await renew(full.refresh_token, { scope: "read" });
  assert.equal(less.scope, "read");
  assert.match((await rpc(less.access_token, "tools/call", { name: "add_entry", arguments: { text: "Sneaky" } })).result.content[0].text, /may only read/);
  await app("POST", "/api/claude-settings", { write: false });
  assert.match((await rpc(full.access_token, "tools/call", { name: "add_entry", arguments: { text: "Sneaky" } })).result.content[0].text, /switched this off/);
  await app("POST", "/api/claude-settings", { write: true });
});

test("a tool gives its token back, and a person takes a connection away", async () => {
  const t = await signIn();
  assert.deepEqual(await form("revoke", { token: "nonsense", client_id: CLAUDE }), { status: 200 });
  assert.equal((await form("revoke", { token: t.access_token, client_id: CLAUDE_CODE })).status, 200);
  assert.ok(await works(t.access_token), "another client cannot give it back");
  const next = await renew(t.refresh_token);
  await form("revoke", { token: t.access_token, client_id: CLAUDE });
  await form("revoke", { token: t.refresh_token, client_id: CLAUDE });
  assert.deepEqual([await works(t.access_token), await works(next.access_token)], [false, true], "an old token goes alone");
  await form("revoke", { token: next.refresh_token, client_id: CLAUDE });
  assert.equal(await works(next.access_token), false);
  const other = await signIn(), { id } = open(other.access_token, ["at"]);
  assert.equal((await app("POST", "/api/connection-remove", { id }, bob)).status, 200);
  assert.ok(await works(other.access_token), "Bob has no way to Ada's");
  assert.equal((await app("POST", "/api/connection-remove", { id })).status, 200);
  assert.deepEqual([await works(other.access_token), (await renew(other.refresh_token)).error], [false, "invalid_grant"]);
  assert.equal((await app("POST", "/api/connection-remove", { id: "PROFILE" })).status, 400);
});

test("registering keeps nothing, and the id cannot be changed", async () => {
  const size = rows.size, back = ["http://127.0.0.1/cb", "https://tool.example/cb"];
  const c = await register({ client_name: "A tool", redirect_uris: back, token_endpoint_auth_method: "client_secret_basic" });
  assert.deepEqual([c.status, c.token_endpoint_auth_method, c.client_secret, c.redirect_uris, rows.size], [201, "none", undefined, back, size]);
  const look = await app("POST", "/api/consent-look", ask({ client_id: c.client_id, redirect_uri: "http://127.0.0.1:8123/cb" }));
  assert.deepEqual(look.client, { name: "A tool", host: "localhost", kind: "other", known: false });
  const to = await yes({ client_id: c.client_id, redirect_uri: back[1] }), t = await trade(to.searchParams.get("code"), { client_id: c.client_id, redirect_uri: back[1] });
  assert.equal(t.status, 200);
  await rpc(t.access_token, "tools/call", { name: "add_entry", arguments: { text: "From a tool" } });
  assert.equal(rowsOf(ADA, "ENTRY#").find((r) => r.text === "From a tool").source, "api");
  const [said, seal] = c.client_id.slice(7).split("."), evil = Buffer.from(JSON.stringify({ n: "A tool", r: ["https://evil.example/"], t: 1 })).toString("base64url");
  for (const id of [`fmw_dc_${evil}.${seal}`, `fmw_dc_${said}.${seal.replace(/^./, (x) => (x === "A" ? "B" : "A"))}`, `fmw_dc_${said}`, `fmw_dc_${said}.`, "fmw_dc_."]) for (const redirect_uri of ["https://evil.example/", back[1]]) assert.equal((await app("POST", "/api/consent-look", ask({ client_id: id, redirect_uri }))).status, 422);
  for (const redirect_uris of [undefined, [], ["https://evil.example/#x"], ["javascript:alert(1)"], ["https://a.example/", "http://a.example/"], Array(9).fill("https://a.example/"), "https://a.example/"]) assert.deepEqual([(await register({ redirect_uris })).error], ["invalid_redirect_uri"]);
  for (const body of ["", "[]", "nope", "x".repeat(LIMITS.oauthBytes + 1)]) assert.equal((await register(body)).status, 400);
});

test("a stranger cannot call itself Claude or us", async () => {
  const name = async (client_name, redirect = "https://evil.example/cb") => (await app("POST", "/api/consent-look", ask({ client_id: (await register({ client_name, redirect_uris: [redirect] })).client_id, redirect_uri: redirect }))).client;
  for (const n of ["Claude", "\uff23laude AI", "Cl\u200baude", "Anthropic", "Flex my work support", "", 7, "\u202e"]) assert.deepEqual(await name(n), { name: "evil.example", host: "evil.example", kind: "other", known: false }, String(n));
  assert.equal((await name("Claude Code (work)", "http://localhost/callback")).name, "An app on this computer");
  assert.equal((await name("Tool\u202e\n  two")).name, "Tool two");
  assert.deepEqual(await name("Whatever", BACK), { name: "Claude", host: "claude.ai", kind: "claude", known: true }, "a code that can only go to Claude is Claude's");
});

test("a client that is a public document about itself", async () => {
  const look = (more) => app("POST", "/api/consent-look", ask({ client_id: DOC, redirect_uri: "https://tool.example/back", ...more }));
  assert.deepEqual((await look()).client, { name: "Handy Tool", host: "tool.example", kind: "other", known: false });
  assert.equal((await look({ redirect_uri: "http://127.0.0.1:7777/cb" })).status, 200);
  for (const redirect_uri of ["https://tool.example/other", "javascript:alert(1)"]) assert.equal((await look({ redirect_uri })).status, 422);
  assert.equal(read.filter((u) => u === DOC).length, 1, "read once, and remembered for a few minutes");
  const base = docs[DOC];
  for (const [n, doc] of Object.entries({ 1: { ...base }, 2: { ...base, client_id: "https://tool.example/2", redirect_uris: "x" }, 3: { ...base, client_id: "https://tool.example/3", token_endpoint_auth_method: "private_key_jwt" }, 4: { ...base, client_id: "https://tool.example/4", client_secret: "x" }, 5: "<html>", 6: "null" })) {
    docs[`https://tool.example/${n}`] = doc;
    assert.match((await look({ client_id: `https://tool.example/${n}` })).error, /could not read who this app is/, n);
  }
});

test("ChatGPT, whose document would rather sign and also takes PKCE alone, and nobody else under its name", async () => {
  const id = "https://chatgpt.com/oauth/client.json", back = "https://chatgpt.com/connector_platform_oauth_redirect";
  const theirs = { client_id: id, client_name: "ChatGPT", redirect_uris: [back], token_endpoint_auth_method: "private_key_jwt", token_endpoint_auth_methods_supported: ["none", "private_key_jwt"], jwks_uri: "https://chatgpt.com/oauth/jwks.json" };
  docs[id] = theirs;
  const look = (client_id, redirect_uri) => app("POST", "/api/consent-look", ask({ client_id, redirect_uri }));
  assert.deepEqual((await look(id, back)).client, { name: "ChatGPT", host: "chatgpt.com", kind: "other", known: false });
  const code = (await yes({ client_id: id, redirect_uri: back })).searchParams.get("code"), t = await trade(code, { client_id: id, redirect_uri: back });
  assert.deepEqual([t.status, t.token_type], [200, "Bearer"]);
  assert.equal((await trade((await yes({ client_id: id, redirect_uri: back })).searchParams.get("code"), { client_id: id, redirect_uri: back, code_verifier: "x".repeat(50) })).error, "invalid_grant", "PKCE is what proves it");
  docs["https://tool.example/gpt"] = { ...theirs, client_id: "https://tool.example/gpt", redirect_uris: ["https://tool.example/back"] };
  assert.equal((await look("https://tool.example/gpt", "https://tool.example/back")).client.name, "tool.example", "another site is shown by its address");
  for (const n of ["Chat GPT", "OpenAI connector", "Gemini", "GitHub Copilot"]) assert.equal((await app("POST", "/api/consent-look", ask({ client_id: (await register({ client_name: n, redirect_uris: ["https://evil.example/cb"] })).client_id, redirect_uri: "https://evil.example/cb" }))).client.name, "evil.example", n);
});

test("the document is fetched more strictly than a page: JSON, small, no redirect, public addresses", async () => {
  const get = (page, address = "93.184.216.34") => makeFetchDocument({ resolve: async () => [{ address, family: 4 }], open: async (_u, _pick, _ms, accept) => { assert.equal(accept, "application/json"); return { status: 200, headers: { "content-type": "application/json" }, body: [Buffer.from("{}")], close() {}, ...page }; } })("https://tool.example/c");
  assert.deepEqual(await get({}), { url: "https://tool.example/c", text: "{}" });
  for (const [why, ...how] of [["a redirect", { status: 302, headers: { location: "https://tool.example/d" } }], ["a page", { headers: { "content-type": "text/html" } }], ["too large", { body: [Buffer.alloc(LIMITS.clientDocBytes + 1)] }], ["an error", { status: 500 }], ["a private address", {}, "10.0.0.1"]]) await assert.rejects(get(...how), { name: "Refused" }, why);
});

test("an app with a client id and a secret", async () => {
  const back = "https://partner.example/cb", made = await app("POST", "/api/dev-app", { name: "Partner", redirectUris: [back] }, bob), { clientId } = made.app;
  assert.deepEqual([made.status, made.app.name, made.app.redirectUris, made.app.end], [200, "Partner", [back], made.secret.slice(-4)]);
  assert.ok(!JSON.stringify(rowsOf(BOB, "DEVAPP#")).includes(made.secret));
  // any person may let it in; the secret and PKCE are both needed
  assert.deepEqual((await app("POST", "/api/consent-look", ask({ client_id: clientId, redirect_uri: back }))).client, { name: "Partner", host: "partner.example", kind: "app", known: false });
  assert.equal((await app("POST", "/api/consent-look", ask({ client_id: clientId, redirect_uri: "https://evil.example/" }))).status, 422);
  const mine = { client_id: clientId, redirect_uri: back }, code = async () => (await yes(mine)).searchParams.get("code"), first = await code();
  for (const [why, more, headers] of [["no secret", {}], ["a wrong one", { client_secret: made.secret.slice(0, -4) + "0000" }], ["a wrong one in the header", { client_id: "" }, basic(clientId, "wrong")]]) assert.deepEqual([(await trade(first, { ...mine, ...more }, headers)).status], [401], why);
  assert.equal((await trade(first, { ...mine, client_secret: made.secret, code_verifier: "x".repeat(50) })).error, "invalid_grant", "PKCE too");
  assert.equal((await trade(first, { ...mine, client_secret: made.secret }, basic(clientId, made.secret))).error, "invalid_request", "one way, not two");
  const t = await trade(first, { ...mine, client_secret: made.secret });
  assert.equal(t.status, 200);
  const { client_id: _, ...noId } = mine, form2 = new URLSearchParams({ grant_type: "authorization_code", code: await code(), code_verifier: VERIFIER, ...noId });
  assert.equal((await form("token", form2, basic(clientId, made.secret))).status, 200, "in the header as well");
  assert.equal(open(t.access_token, ["at"]).sub, ADA, "it is the person who said yes, not the owner of the app");
  assert.equal((await renew(t.refresh_token, { client_id: clientId })).error, "invalid_client");
  const more = await renew(t.refresh_token, { client_id: clientId, client_secret: made.secret });
  assert.equal(more.status, 200);

  // its own token: the owner's data only
  const own = await form("token", { grant_type: "client_credentials", client_id: clientId, client_secret: made.secret, scope: "read" });
  assert.deepEqual([own.status, own.refresh_token, own.scope, open(own.access_token, ["at"]).sub], [200, undefined, "read", BOB]);
  assert.ok(await works(own.access_token));
  assert.deepEqual((await app("GET", "/api/connections", null, bob)).connections, [], "that is not a connection someone let in");
  assert.equal((await form("token", { grant_type: "client_credentials", client_id: CLAUDE })).error, "unauthorized_client");
  assert.equal((await form("token", { grant_type: "client_credentials", client_id: clientId })).error, "invalid_client");

  // a new secret ends the old one
  assert.equal((await app("POST", "/api/dev-app-secret", { clientId })).status, 400, "Ada cannot, it is Bob's");
  assert.equal((await app("POST", "/api/dev-app-remove", { clientId })).status, 400);
  const fresh = await app("POST", "/api/dev-app-secret", { clientId }, bob);
  assert.equal((await renew(more.refresh_token, { client_id: clientId, client_secret: made.secret })).error, "invalid_client");
  assert.equal(await works(own.access_token), false);
  assert.equal((await renew(more.refresh_token, { client_id: clientId, client_secret: fresh.secret })).status, 200);
  await app("POST", "/api/dev-app-remove", { clientId }, bob);
  assert.equal((await form("token", { grant_type: "client_credentials", client_id: clientId, client_secret: fresh.secret })).error, "invalid_client");
  assert.equal((await app("POST", "/api/consent-look", ask(mine))).status, 422);

  for (const bad of [{ name: "", redirectUris: [back] }, { name: "Claude helper", redirectUris: [back] }, { name: "x", redirectUris: ["http://a.example/"] }, { name: "x", redirectUris: "x" }]) assert.equal((await app("POST", "/api/dev-app", bad, bob)).status, 422, JSON.stringify(bad));
});

test("personal API keys: once shown, with an end, and gone when removed", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const made = await app("POST", "/api/key", { name: "Backup script", scopes: ["read"], days: 2 }), bare = await app("POST", "/api/key", { name: "Always", scopes: ["read", "write"] });
  assert.deepEqual([made.key.name, made.key.scopes, made.key.end, made.secret.startsWith("fmw_pk_"), bare.key.expiresAt], ["Backup script", ["read"], made.secret.slice(-4), true, undefined]);
  assert.ok(!JSON.stringify(rowsOf(ADA, "KEY#")).includes(made.secret));
  const listed = (await app("GET", "/api/connections")).keys.find((k) => k.id === made.key.id);
  assert.ok(listed.expiresAt && !("secret" in listed) && !("h" in listed));
  assert.ok(await works(made.secret) && await works(bare.secret));
  assert.match((await rpc(made.secret, "tools/call", { name: "add_entry", arguments: { text: "x" } })).result.content[0].text, /may only read/);
  assert.ok((await app("GET", "/api/connections")).keys.find((k) => k.id === made.key.id).lastUsedAt);
  t.mock.timers.tick(2 * 86400000 + 1000);
  assert.deepEqual([await works(made.secret), await works(bare.secret)], [false, true]);
  const late = signedIn();
  await app("POST", "/api/key-remove", { id: bare.key.id }, late);
  assert.equal(await works(bare.secret), false);
  for (const bad of [{ name: "", scopes: ["read"] }, { name: "x" }, { name: "x", scopes: [] }, { name: "x", scopes: ["read"], days: 0 }, { name: "x", scopes: ["read"], days: 1.5 }]) assert.equal((await app("POST", "/api/key", bad, late)).status, 422, JSON.stringify(bad));
  for (let i = 0; i < 9; i += 1) assert.equal((await app("POST", "/api/key", { name: `k${i}`, scopes: ["read"] }, late)).status, 200);
  assert.match((await app("POST", "/api/key", { name: "one more", scopes: ["read"] }, late)).error, /up to 10 API keys/);
});

test("an account the team switched off: nothing of it opens, and nothing from before wakes up again", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const old = await signIn(), key = (await app("POST", "/api/key", { name: "Old key", scopes: ["read"] })).secret;
  const made = await app("POST", "/api/dev-app", { name: "Old app", redirectUris: [] }), own = () => form("token", { grant_type: "client_credentials", client_id: made.app.clientId, client_secret: made.secret });
  assert.equal((await own()).status, 200);
  const code = (await yes()).searchParams.get("code"), mark = (shut) => support.set(`USER#${ADA}|SHUT`, { pk: `USER#${ADA}`, sk: "SHUT", shut, at: new Date().toISOString() });
  t.mock.timers.tick(10); mark(true);
  assert.deepEqual([await works(old.access_token), await works(key)], [false, false]);
  assert.equal((await renew(old.refresh_token)).error, "invalid_grant");
  assert.equal((await trade(code)).error, "invalid_grant");
  assert.equal((await own()).error, "invalid_client");
  t.mock.timers.tick(10); mark(false); t.mock.timers.tick(10);
  assert.deepEqual([await works(old.access_token), await works(key), (await own()).status], [false, false, 401]);
  assert.ok(await works((await signIn()).access_token), "let back in, they connect again");
  support.delete(`USER#${ADA}|SHUT`);
});

test("limits, and nothing secret in the log", async () => {
  const day = `USER#${BOB}|COUNT#${new Date().toISOString().slice(0, 10)}`;
  const t = await signIn({}, bob);
  Object.assign(rows.get(day), { consents: LIMITS.consentsPerDay, keys: LIMITS.keysPerDay, devApps: LIMITS.devAppsPerDay, tokens: LIMITS.tokensPerDay, clientDocs: LIMITS.clientDocsPerDay });
  for (const [route, body] of [["consent-answer", { ...ask(), allow: true }], ["key", { name: "x", scopes: ["read"] }], ["dev-app", { name: "x", redirectUris: [] }], ["consent-look", ask({ client_id: "https://new.example/c" })]]) assert.equal((await app("POST", `/api/${route}`, body, bob)).status, 429, route);
  assert.equal((await renew(t.refresh_token)).status, 429);
  const broken = makeHandler({ jwks, tableFor: async () => { throw new Error(`secret ${t.refresh_token}`); } });
  const lines = await logged(async () => {
    const res = await broken({ requestContext: { http: { method: "POST" } }, rawPath: "/api/oauth/token", headers: { "content-type": "application/x-www-form-urlencoded" }, body: String(new URLSearchParams({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: CLAUDE })) });
    assert.deepEqual([res.statusCode, JSON.parse(res.body).error], [500, "server_error"]);
  });
  assert.deepEqual(lines, ["oauth error token Error"]);
});

test("the copy of everything names them without a secret, and removing the account ends them", async () => {
  const t = await signIn(), key = rowsOf(ADA, "KEY#")[0];
  await app("POST", "/api/dev-app", { name: "Mine", redirectUris: [] });
  const copy = await app("GET", "/api/export");
  assert.ok(copy.access.connections.length && copy.access.keys.length && copy.access.apps.length);
  for (const r of [...rowsOf(ADA, "GRANT#"), ...rowsOf(ADA, "KEY#"), ...rowsOf(ADA, "DEVAPP#")]) for (const h of [r.h, r.refresh, r.before, ...(r.access || []).map((a) => a.h)].filter(Boolean)) assert.ok(!copy.text.includes(h));
  assert.ok(key);
  await logged(() => app("POST", "/api/account-remove", { confirm: "delete my account" }));
  assert.deepEqual([rowsOf(ADA, "GRANT#").length, rowsOf(ADA, "KEY#").length, rowsOf(ADA, "DEVAPP#").length, await works(t.access_token)], [0, 0, 0, false]);
});

test("with no secret set, all of it is off and says so", async () => {
  const secret = process.env.OAUTH_SECRET;
  delete process.env.OAUTH_SECRET;
  try {
    assert.equal((await app("GET", "/api/connections", null, bob)).on, false);
    for (const [route, body] of [["consent-look", ask()], ["consent-answer", { ...ask(), allow: true }], ["key", { name: "x", scopes: ["read"] }], ["dev-app", { name: "x", redirectUris: [] }]]) assert.match((await app("POST", `/api/${route}`, body, bob)).error, /not switched on/, route);
    assert.equal((await register({ redirect_uris: ["https://a.example/"] })).status, 400);
    assert.equal((await form("token", { grant_type: "client_credentials" })).status, 400);
    const res = await handler({ requestContext: { http: { method: "GET" } }, rawPath: "/.well-known/oauth-authorization-server", headers: {} });
    assert.equal(res.statusCode, 400);
  } finally { process.env.OAUTH_SECRET = secret; }
});
