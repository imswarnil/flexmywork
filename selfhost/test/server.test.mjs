// The whole server, started for real on a free port, with the real app API behind it. No network beyond this computer.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CLIENT, prepare, settings } from "../src/settings.mjs";

prepare();
const { makeServer } = await import("../src/app.mjs");
const log = console.log;
console.log = (...a) => { if (!String(a[0]).startsWith('{"_aws"')) log(...a); };

const root = mkdtempSync(join(tmpdir(), "fmw-self-")), web = join(root, "web"), data = join(root, "data");
mkdirSync(join(web, "_expo", "static"), { recursive: true });
mkdirSync(join(web, "p"));
writeFileSync(join(web, "index.html"), "<!doctype html><script>let a = 1</script><script src='/_expo/static/a.js'></script><p>Home</p>");
writeFileSync(join(web, "log.html"), "<!doctype html><p>Log</p>");
writeFileSync(join(web, "+not-found.html"), "<!doctype html><p>Nothing here</p>");
writeFileSync(join(web, "_expo", "static", "a.js"), "1");
writeFileSync(join(web, "p", "p.js"), "1");
writeFileSync(join(root, "secret.txt"), "outside");

const free = () => new Promise((done) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => done(port)); }); });
const port = await free(), at = `http://localhost:${port}`, home = `${at}/`;
let live;
async function start() {
  live = makeServer({ ...settings({ FMW_PORT: String(port), FMW_DATA: data }), web });
  await new Promise((done) => live.server.listen(port, "127.0.0.1", done));
}
// the wait lets fetch see that its kept connections are gone: the next server has the same port, and one sent down an old line is lost
const stop = () => new Promise((done) => { live.server.close(() => setTimeout(done, 60)); live.server.closeAllConnections(); });
await start();
after(async () => { await stop(); rmSync(root, { recursive: true, force: true }); });

const ADA = "ada@example.com", BOB = "bob@example.com", WORDS = "correct horse battery";
await live.accounts.add(ADA, WORDS);
await live.accounts.add(BOB, `${WORDS} too`);

const ask = (path, how = {}) => fetch(at + path, { redirect: "manual", ...how });
/** A request exactly as written: fetch would tidy the path and set the host itself. */
const raw = (path, { method = "GET", headers = {}, body } = {}) => new Promise((done, no) => {
  const r = request({ host: "127.0.0.1", port, path, method, headers: { host: `localhost:${port}`, ...headers } }, (res) => { let text = ""; res.on("data", (d) => { text += d; }).on("end", () => done({ status: res.statusCode, headers: res.headers, text })); });
  r.on("error", no).end(body);
});
function question(more = {}) {
  const verifier = randomBytes(32).toString("base64url"), state = randomBytes(16).toString("base64url");
  return { verifier, state, q: new URLSearchParams({ response_type: "code", client_id: CLIENT, redirect_uri: home, scope: "openid email", state, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", ...more }) };
}
const send = (q, email, password, headers = {}) => ask("/oauth2/authorize", { method: "POST", headers: { origin: at, ...headers }, body: new URLSearchParams([...q, ["email", email], ["password", password]]) });
const trade = (code, verifier, more = {}) => ask("/oauth2/token", { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", client_id: CLIENT, code, redirect_uri: home, code_verifier: verifier, ...more }) });
async function signIn(email, password) {
  const { q, verifier, state } = question(), res = await send(q, email, password);
  assert.equal(res.status, 303);
  const to = new URL(res.headers.get("location"));
  assert.equal(to.origin + to.pathname, home);
  assert.equal(to.searchParams.get("state"), state);
  const out = await (await trade(to.searchParams.get("code"), verifier)).json();
  return { token: out.id_token, cookie: res.headers.get("set-cookie").split(";")[0] };
}
const api = (token) => async (method, path, body) => {
  const res = await ask(`/api/${path}`, { method, headers: { "x-fmw-token": token, ...(body ? { "content-type": "application/json" } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, ...await res.json() };
};
const ada = await signIn(ADA, WORDS), bob = await signIn(BOB, `${WORDS} too`);
const asAda = api(ada.token), asBob = api(bob.token);

test("signing in gives a token the real API takes, and an entry is saved", async () => {
  const made = await asAda("POST", "entry", { text: "Made the export faster", tags: ["api"] });
  assert.equal(made.status, 200);
  const list = await asAda("GET", "entries");
  assert.deepEqual(list.entries.map((e) => e.text), ["Made the export faster"]);
  const both = await asAda("POST", "read", { get: ["/me", "/entries", "/projects"] });
  assert.deepEqual(both.answers.map((a) => a.status), [200, 200, 200]);
  assert.equal((await asAda("POST", "ask", { q: "what did I make faster" })).status, 200);
  assert.equal((await asAda("POST", "search", { q: "export" })).status, 200);
});

test("two people never see each other's things", async () => {
  const { entry } = await asAda("POST", "entry", { text: "Only for Ada" });
  assert.equal((await asBob("GET", "entries")).entries.length, 0);
  assert.equal((await asBob("POST", "entry", { id: entry.id, text: "Changed by Bob" })).status, 400);
  await asBob("POST", "entry-remove", { id: entry.id });
  assert.ok((await asAda("GET", "entries")).entries.some((e) => e.id === entry.id && e.text === "Only for Ada"));
});

test("a wrong password, a wrong email and a changed token open nothing", async () => {
  const { q } = question(), one = await send(q, ADA, "not the password"), two = await send(q, "nobody@example.com", WORDS);
  assert.deepEqual([one.status, two.status, one.headers.get("set-cookie")], [401, 401, null]);
  assert.match(await two.text(), /The email or the password is not right/);
  const [h, p, s] = ada.token.split("."), claims = JSON.parse(Buffer.from(p, "base64url")), other = Buffer.from(JSON.stringify({ ...claims, sub: "bbbbbbbb-2222" })).toString("base64url");
  for (const t of ["", "x", `${h}.${other}.${s}`, `${Buffer.from('{"alg":"none"}').toString("base64url")}.${p}.`]) assert.equal((await api(t)("GET", "me")).status, 401);
});

test("the way back must be ours, letter by letter, and a wrong one sends nobody anywhere", async () => {
  for (const more of [{ redirect_uri: "https://evil.example/" }, { redirect_uri: `${home}x` }, { redirect_uri: at }, { client_id: "other" }, { response_type: "token" }, { code_challenge_method: "plain" }, { code_challenge: "short" }, { state: "" }]) {
    const { q } = question(more);
    for (const res of [await ask(`/oauth2/authorize?${q}`), await send(q, ADA, WORDS)]) assert.deepEqual([res.status, res.headers.get("location")], [400, null], JSON.stringify(more));
  }
  const { q } = question();
  assert.equal((await send(q, ADA, WORDS, { origin: "https://evil.example" })).status, 400);
  assert.equal((await ask(`/logout?${new URLSearchParams({ client_id: CLIENT, logout_uri: "https://evil.example/" })}`)).status, 400);
});

test("a code works once, for the browser that asked", async () => {
  const get = async () => { const a = question(), res = await send(a.q, BOB, `${WORDS} too`); return { ...a, code: new URL(res.headers.get("location")).searchParams.get("code") }; };
  const a = await get();
  assert.equal((await trade(a.code, a.verifier)).status, 200);
  assert.equal((await trade(a.code, a.verifier)).status, 400);
  const b = await get();
  assert.equal((await trade(b.code, question().verifier)).status, 400);
  assert.equal((await trade(b.code, b.verifier)).status, 400);   // a wrong try uses it up
  const c = await get();
  assert.equal((await trade(c.code, c.verifier, { redirect_uri: "https://evil.example/" })).status, 400);
});

test("what comes back in the page is written as text", async () => {
  const { q } = question(), html = await (await send(q, '"><script>x</script>@example.com', "wrong password")).text();
  assert.ok(!html.includes("<script>"));
  const page = await ask(`/oauth2/authorize?${q}`);
  assert.match(page.headers.get("content-security-policy"), /default-src 'none'/);
  assert.ok(!/<script|\sstyle=/.test(await page.text()));
});

test("signing out ends the session and its tokens at once", async () => {
  const me = await signIn(BOB, `${WORDS} too`);
  const { q } = question(), again = await ask(`/oauth2/authorize?${q}`, { headers: { cookie: me.cookie } });
  assert.equal(again.status, 303);   // still signed in: no password asked
  const out = await ask(`/logout?${new URLSearchParams({ client_id: CLIENT, logout_uri: home })}`, { headers: { cookie: me.cookie } });
  assert.deepEqual([out.status, out.headers.get("location")], [303, home]);
  assert.equal((await api(me.token)("GET", "me")).status, 401);
  assert.equal((await ask(`/oauth2/authorize?${q}`, { headers: { cookie: me.cookie } })).status, 200);
  assert.equal((await asBob("GET", "me")).status, 200);   // another browser of the same person stays
});

test("too many wrong passwords and even the right one has to wait", async () => {
  await live.accounts.add("cara@example.com", WORDS);
  const { q } = question(), tries = await Promise.all(Array.from({ length: 5 }, () => send(q, "cara@example.com", "wrong password")));
  assert.deepEqual(tries.map((r) => r.status), [401, 401, 401, 401, 401]);
  assert.equal((await send(q, "cara@example.com", WORDS)).status, 429);
  assert.equal((await send(q, BOB, `${WORDS} too`)).status, 303);
});

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
test("a file goes up, comes back as it was, and only through its own address", async () => {
  const start = await asAda("POST", "file-start", { kind: "avatar", type: "image/png", size: PNG.length, name: "me.png" }), to = start.upload.url.slice(at.length);
  const put = (path, body = PNG, type = "image/png") => raw(path, { method: "PUT", headers: { "content-type": type, "content-length": body.length }, body });
  assert.equal((await put(to.replace("image%2Fpng", "text%2Fhtml"), PNG, "text/html")).status, 400);   // the type is sealed
  assert.equal((await put(to, PNG, "text/html")).status, 400);
  assert.equal((await put(to, Buffer.concat([PNG, PNG]))).status, 400);
  assert.equal((await put(to.replace("way=put", "way=get"))).status, 400);
  assert.equal((await put(to)).status, 200);
  assert.equal((await asAda("POST", "file-done", { id: start.file.id })).status, 200);
  const { url } = await asAda("GET", `file?id=${start.file.id}`), res = await fetch(url);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), PNG);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.match(res.headers.get("content-security-policy"), /sandbox/);
  assert.equal((await raw(url.slice(at.length).replace(/seal=.{4}/, "seal=AAAA"))).status, 404);
  assert.equal((await raw(url.slice(at.length).replace(/until=\d+/, "until=9999999999"))).status, 404);
  assert.equal((await raw(to)).status, 404);   // an address to send is not one to read
  assert.equal((await asBob("GET", `file?id=${start.file.id}`)).status, 400);
  const doc = await asAda("POST", "file-start", { kind: "document", type: "application/pdf", size: 4, name: 'a "b"\r\nx.pdf' });
  if (doc.upload) {
    await put(doc.upload.url.slice(at.length), Buffer.from("%PDF"), "application/pdf");
    await asAda("POST", "file-done", { id: doc.file.id });
    assert.match((await fetch((await asAda("GET", `file?id=${doc.file.id}`)).url)).headers.get("content-disposition"), /^attachment; filename\*=UTF-8''[\w%.-]+$/);
  }
  await asAda("POST", "file-remove", { id: start.file.id });
  assert.equal((await fetch(url)).status, 404);
});

test("no address reaches a file outside the app", async () => {
  for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/..%5csecret.txt", "/_expo/../../secret.txt", "/files/../secret.txt", "/files/users/%2e%2e/%2e%2e/keys.json", "/files/users/aaaaaaaa/avatar/../../../../keys.json", "//etc/passwd", "/%00", "/%"]) {
    const res = await raw(path);
    assert.ok([400, 404].includes(res.status), `${path} ${res.status}`);
    assert.ok(!res.text.includes("outside"), path);
  }
});

test("pages come with the right headers, and what is not in this edition is not there", async () => {
  const res = await ask("/"), policy = res.headers.get("content-security-policy");
  assert.equal(res.status, 200);
  assert.match(policy, /script-src 'self' 'sha256-/);
  assert.ok(!/https?:/.test(policy));
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal((await ask("/log")).status, 200);
  assert.equal((await ask("/nothing")).status, 404);
  assert.equal((await ask("/p/p.js")).status, 404);
  assert.equal((await ask("/website")).headers.get("location"), "/");
  assert.match((await ask("/_expo/static/a.js")).headers.get("cache-control"), /immutable/);
  for (const path of ["public?handle=ada", "site", "site-publish", "public-ask", "support", "mcp", "v1/me", "oauth/token", "signal", "forget-visitor", "key", "connections", "billing", ".well-known/oauth-authorization-server"]) assert.equal((await asAda(/^(site-p|public-|v1|oauth|sig|for|key)/.test(path) ? "POST" : "GET", path, /^(site-p|public-|v1|oauth|sig|for|key)/.test(path) ? {} : undefined)).status, 400, path);
});

test("another host name is not answered, so a page elsewhere cannot point its name here", async () => {
  assert.equal((await raw("/api/me", { headers: { host: "evil.example", "x-fmw-token": ada.token } })).status, 421);
  const res = await raw("//evil.example/log", { headers: { host: "evil.example" } });
  assert.ok(res.headers.location.startsWith(home));
  assert.equal((await raw("/healthz", { headers: { host: "anything" } })).status, 200);
});

test("a body that is too large is refused, and one without a sign-in is not read", async () => {
  assert.equal((await asAda("POST", "entry", { text: "x".repeat(3e6) }).catch(() => ({ status: 413 }))).status, 413);
  assert.equal((await ask("/api/entry", { method: "POST", body: "{}" })).status, 401);
});

test("a restart keeps the log, the account, the sign-in and the files' key", async () => {
  await stop();
  assert.equal(statSync(join(data, "keys.json")).mode & 0o777, 0o600);
  assert.equal(statSync(join(data, "flexmywork.db")).mode & 0o777, 0o600);
  assert.equal(statSync(data).mode & 0o777, 0o700);
  assert.ok(!readdirSync(data).some((f) => readFileSync(statSync(join(data, f)).isFile() ? join(data, f) : "/dev/null").includes(WORDS)), "a password is in the data folder");
  await start();
  assert.ok((await asAda("GET", "entries")).entries.length >= 2);
  assert.ok((await signIn(ADA, WORDS)).token);
});

test("a new password signs out everywhere, and a removed account is gone with its log and files", async () => {
  const user = (args, input) => spawnSync(process.execPath, [fileURLToPath(new URL("../user.mjs", import.meta.url)), ...args], { input, encoding: "utf8", env: { ...process.env, FMW_DATA: data } });
  assert.match(user(["add", "dan@example.com"], "short\n").stderr, /10 to 200/);
  assert.equal(user(["add", "Dan@Example.com"], `${WORDS}\n`).status, 0);
  assert.match(user(["add", "dan@example.com"], `${WORDS}\n`).stderr, /already/);
  const dan = await signIn("dan@example.com", WORDS), asDan = api(dan.token), id = live.accounts.find("dan@example.com").id;
  await asDan("POST", "entry", { text: "Something of Dan" });
  const f = await asDan("POST", "file-start", { kind: "avatar", type: "image/png", size: PNG.length, name: "me.png" });
  await fetch(f.upload.url, { method: "PUT", headers: { "content-type": "image/png" }, body: PNG });
  assert.equal(readdirSync(join(data, "files", "users")).includes(id), true);
  assert.equal(user(["password", "dan@example.com"], `${WORDS} new\n`).status, 0);
  assert.equal((await asDan("GET", "me")).status, 401);
  assert.equal(user(["remove", "dan@example.com"], "no\n").status, 1);
  assert.equal(user(["remove", "dan@example.com"], "dan@example.com\n").status, 0);
  assert.equal(live.store.db.prepare("SELECT count(*) n FROM rows WHERE pk = ?").get(`USER#${id}`).n, 0);
  assert.equal(readdirSync(join(data, "files", "users")).includes(id), false);
  assert.ok(!user(["list"]).stdout.includes("dan@"));
});

test("deleting the account in the app removes every row of it", async () => {
  const { id } = live.accounts.find(BOB), me = api((await signIn(BOB, `${WORDS} too`)).token);
  await me("POST", "entry", { text: "Soon gone" });
  const out = await me("POST", "account-remove", { confirm: "delete my account" });
  assert.deepEqual([out.status, out.done], [200, true]);
  assert.equal(live.store.db.prepare("SELECT count(*) n FROM rows WHERE pk = ?").get(`USER#${id}`).n, 0);
});

test("an open address without https is refused, unless it is said out loud", () => {
  assert.throws(() => settings({ FMW_HOST: "0.0.0.0", FMW_ORIGIN: "http://log.example.com" }), /https/);
  assert.throws(() => settings({ FMW_ORIGIN: "https://log.example.com/app" }), /nothing after it/);
  assert.equal(settings({ FMW_HOST: "0.0.0.0", FMW_ORIGIN: "https://log.example.com" }).secure, true);
  assert.equal(settings({ FMW_ORIGIN: "http://log.example.com", FMW_ALLOW_HTTP: "yes" }).secure, false);
  assert.equal(settings({}).host, "127.0.0.1");
});

test("the app makes no code out of text, which the policy on its pages forbids", () => {
  const src = fileURLToPath(new URL("../../apps/app/src", import.meta.url));
  const found = readdirSync(src, { recursive: true }).filter((f) => /\.tsx?$/.test(f) && /\bnew Function\(|\beval\(/.test(readFileSync(join(src, f), "utf8")));
  assert.deepEqual(found, []);
});
