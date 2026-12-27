// The page fetcher: the one place the function talks to an address a stranger chose. No network here:
// the name lookup and the connection are fakes, and every test checks what was (and was not) connected to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { publicAddress, checkUrl, makeFetchPage, USER_AGENT } from "../src/fetch.mjs";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { rows, fakeTable, jwks, ADA, bob, caller, logged } from "./fake.mjs";

console.log = () => {};
const PUBLIC = "93.184.216.34";
const refused = (re) => (err) => err.name === "Refused" && re.test(err.message);

test("only addresses on the public internet pass", () => {
  for (const a of ["127.0.0.1", "127.255.255.254", "10.0.0.1", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "169.254.0.1", "100.64.0.1", "100.127.255.255", "0.0.0.0", "0.1.2.3",
    "224.0.0.1", "239.255.255.250", "240.0.0.1", "255.255.255.255", "192.0.0.8", "192.0.2.1", "198.18.0.1", "198.51.100.7", "203.0.113.9",
    "::", "::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:169.254.169.254", "::ffff:10.0.0.1", "0:0:0:0:0:ffff:c0a8:0101", "::127.0.0.1", "64:ff9b::7f00:1", "64:ff9b::a00:1",
    "fc00::1", "fd00:ec2::254", "fe80::1", "fe80::1%eth0", "fec0::1", "ff02::1", "2001:db8::1", "2002:7f00:1::", "2001:0:4136:e378:8000:63bf:3fff:fdd2", "100::1",
    "", "localhost", "not an address", "1.2.3", "999.1.1.1", null, undefined, 2130706433]) {
    assert.equal(publicAddress(a), false, String(a));
  }
  for (const a of [PUBLIC, "8.8.8.8", "1.1.1.1", "172.32.0.1", "100.128.0.1", "192.167.1.1", "2606:4700:4700::1111", "2a00:1450:4001:81b::200e", "::ffff:8.8.8.8", "64:ff9b::808:808"]) assert.equal(publicAddress(a), true, a);
});

test("only a plain https address with a real host name passes", () => {
  for (const bad of ["http://example.com/", "ftp://example.com/", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,x", "https://example.com:8443/", "https://example.com:80/", "https://user:pw@example.com/", "https://user@example.com/",
    "https://127.0.0.1/", "https://2130706433/", "https://0x7f.0.0.1/", "https://0177.0.0.1/", "https://127.1/", "https://[::1]/", "https://[::ffff:127.0.0.1]/", "https://[fd00:ec2::254]/", "https://169.254.169.254/latest/meta-data/",
    "https://8.8.8.8/", "https://localhost/", "https://localhost./", "https://intranet/", "https://db.internal/", "https://printer.local/", "https://x.localhost/", "//example.com", "example.com", "", " ", null, 7, {}, `https://example.com/${"a".repeat(2100)}`]) {
    assert.throws(() => checkUrl(bad), { name: "Refused" }, String(bad).slice(0, 50));
  }
  assert.equal(new URL("https://2130706433/").hostname, "127.0.0.1", "the parser turns a number into the address it means, and that is what we test");
  assert.equal(checkUrl("  https://Example.COM:443/jobs/42?x=1#apply ").href, "https://example.com/jobs/42?x=1", "the default port and the fragment drop away");
});

/** A fake internet: `names` says what each host resolves to, `pages` what each address answers. */
function net(names, pages) {
  const looked = [], opened = [];
  const fetchPage = makeFetchPage({
    resolve: async (host) => { looked.push(host); const a = names[host]; if (!a) throw Object.assign(new Error("no such host"), { code: "ENOTFOUND" }); return a.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })); },
    open: async (u, pick) => {
      opened.push({ url: u.href, to: pick.address });
      const page = pages[u.href];
      if (!page) return { status: 500, headers: {}, body: [], close() {} };
      const chunks = page.chunks || [Buffer.from(page.body ?? "<p>ok</p>")];
      return { status: page.status || 200, headers: { "content-type": "text/html; charset=utf-8", ...page.headers }, body: (async function* () { for (const c of chunks) yield c; })(), close() { page.closed = true; } };
    },
  });
  return { fetchPage, looked, opened };
}

test("a page is fetched from the address that was checked", async () => {
  const { fetchPage, opened } = net({ "example.com": ["2606:2800:220:1:248:1893:25c8:1946", PUBLIC] }, { "https://example.com/jobs/42": { body: "<h1>Hello</h1>" } });
  assert.deepEqual(await fetchPage("https://example.com/jobs/42#top"), { url: "https://example.com/jobs/42", html: "<h1>Hello</h1>" });
  assert.deepEqual(opened, [{ url: "https://example.com/jobs/42", to: PUBLIC }]);
  assert.ok(/Flexmywork/.test(USER_AGENT) && /flexmywork\.com/.test(USER_AGENT) && !/@/.test(USER_AGENT), "an honest user agent with nothing personal in it");
});

test("a host that resolves to anything private is refused, and never connected to", async () => {
  for (const answers of [["10.0.0.5"], ["127.0.0.1"], ["169.254.169.254"], ["::1"], ["::ffff:127.0.0.1"], ["fd00:ec2::254"], [PUBLIC, "192.168.0.10"], ["192.168.0.10", PUBLIC], ["100.64.1.1"], []]) {
    const { fetchPage, opened } = net({ "rebind.example": answers }, { "https://rebind.example/": {} });
    await assert.rejects(fetchPage("https://rebind.example/"), refused(/public https pages/), answers.join(","));
    assert.equal(opened.length, 0, "no connection was made");
  }
  const { fetchPage, opened } = net({}, {});
  let seen;
  const lines = await logged(async () => { seen = await fetchPage("https://nowhere.example/secret-path").catch((e) => e); });
  assert.ok(refused(/did not answer/)(seen));
  assert.deepEqual([opened.length, lines], [0, ["link error ENOTFOUND"]], "the log has the kind of failure, never the address");
});

test("a redirect is checked like the first address, and followed three times at most", async () => {
  const hop = (to) => ({ status: 302, headers: { location: to } });
  const good = net({ "a.example": [PUBLIC], "b.example": ["8.8.4.4"] }, { "https://a.example/": hop("https://b.example/next"), "https://b.example/next": hop("/final"), "https://b.example/final": { body: "<p>There</p>" } });
  assert.deepEqual(await good.fetchPage("https://a.example/"), { url: "https://b.example/final", html: "<p>There</p>" });
  assert.deepEqual(good.opened.map((o) => o.to), [PUBLIC, "8.8.4.4", "8.8.4.4"]);
  assert.deepEqual(good.looked, ["a.example", "b.example", "b.example"], "each hop is looked up and checked afresh");

  for (const to of ["https://inside.example/", "http://a.example/plain", "https://127.0.0.1/", "https://169.254.169.254/latest/meta-data/", "https://[::ffff:7f00:1]/", "https://2130706433/", "https://a.example:8443/", "https://user:pw@a.example/", "file:///etc/passwd", "//localhost/"]) {
    const bad = net({ "a.example": [PUBLIC], "inside.example": ["10.1.2.3"] }, { "https://a.example/": hop(to) });
    await assert.rejects(bad.fetchPage("https://a.example/"), refused(/public https pages/), to);
    assert.deepEqual(bad.opened.map((o) => o.to), [PUBLIC], `nothing was opened after the redirect to ${to}`);
  }
  const loop = net({ "a.example": [PUBLIC] }, { "https://a.example/": hop("/1"), "https://a.example/1": hop("/2"), "https://a.example/2": hop("/3"), "https://a.example/3": hop("/4"), "https://a.example/4": {} });
  await assert.rejects(loop.fetchPage("https://a.example/"), refused(/did not answer/));
  assert.equal(loop.opened.length, LIMITS.redirects + 1, "the first request and three redirects, then no more");
  await assert.rejects(net({ "a.example": [PUBLIC] }, { "https://a.example/": { status: 302, headers: {} } }).fetchPage("https://a.example/"), refused(/did not answer/));
});

test("only web pages of a sane size are read", async () => {
  const one = (page) => net({ "a.example": [PUBLIC] }, { "https://a.example/": page });
  for (const type of ["application/pdf", "application/json", "image/png", "text/plain", "application/octet-stream", "text/htmlx", ""]) {
    await assert.rejects(one({ headers: { "content-type": type } }).fetchPage("https://a.example/"), refused(/not a web page/), type);
  }
  assert.equal((await one({ headers: { "content-type": "application/xhtml+xml" } }).fetchPage("https://a.example/")).html, "<p>ok</p>");
  assert.equal((await one({ headers: { "content-type": "Text/HTML" } }).fetchPage("https://a.example/")).html, "<p>ok</p>");

  await assert.rejects(one({ headers: { "content-length": String(LIMITS.fetchBytes + 1) } }).fetchPage("https://a.example/"), refused(/too large/), "it says so itself");
  const big = { chunks: Array.from({ length: 30 }, () => Buffer.alloc(64 * 1024, "a")) };
  await assert.rejects(one(big).fetchPage("https://a.example/"), refused(/too large/), "it does not say, and keeps sending");
  assert.equal(big.closed, true, "and the connection is dropped");
  const bomb = { chunks: [gzipSync(Buffer.alloc(8 * 1024 * 1024, "a"))], headers: { "content-encoding": "gzip" } };
  assert.ok(bomb.chunks[0].length < 20000, "a few kilobytes on the wire");
  await assert.rejects(one(bomb).fetchPage("https://a.example/"), refused(/too large/), "eight megabytes once unpacked");
  assert.equal((await one({ chunks: [gzipSync("<p>packed</p>")], headers: { "content-encoding": "gzip" } }).fetchPage("https://a.example/")).html, "<p>packed</p>");
  await assert.rejects(one({ headers: { "content-encoding": "zstd" } }).fetchPage("https://a.example/"), refused(/not a web page/));
  let broken;
  await logged(async () => { broken = await one({ chunks: [Buffer.from("not gzip at all")], headers: { "content-encoding": "gzip" } }).fetchPage("https://a.example/").catch((e) => e); });
  assert.ok(refused(/did not answer/)(broken), "packing that is not what it says");

  for (const status of [401, 404, 418, 500]) await assert.rejects(one({ status }).fetchPage("https://a.example/"), refused(/answered with an error/), String(status));
  assert.equal((await one({ chunks: [Buffer.from("<p>caf\xe9</p>", "latin1")], headers: { "content-type": "text/html; charset=ISO-8859-1" } }).fetchPage("https://a.example/")).html, "<p>café</p>");
  assert.equal((await one({ chunks: [Buffer.from('<meta charset="windows-1252"><p>caf\xe9</p>', "latin1")], headers: { "content-type": "text/html" } }).fetchPage("https://a.example/")).html.endsWith("<p>café</p>"), true);
});

test("a page that does not answer in time is given up on", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let closed = false;
  const fetchPage = makeFetchPage({ resolve: async () => [{ address: PUBLIC, family: 4 }],
    open: async () => ({ status: 200, headers: { "content-type": "text/html" }, body: (async function* () { yield Buffer.from("<p>slow"); await new Promise(() => {}); })(), close() { closed = true; } }) });
  const pending = fetchPage("https://slow.example/").catch((e) => e);
  await new Promise((r) => setImmediate(r));
  t.mock.timers.tick(LIMITS.fetchMs);
  assert.ok(refused(/did not answer/)(await pending));
  assert.equal(closed, true);
});

test("the link route gives back the parts that matter, per person, capped per day", async () => {
  const fetched = [];
  const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub),
    fetchPage: async (url) => { fetched.push(url); return { url, html: `<title>Data Analyst at Lumen</title><main><h1>Data Analyst</h1><h2>Requirements</h2><ul><li>SQL</li></ul><script>LEAK</script></main>` }; } });
  const call = caller(handler);
  const out = await call("POST", "/api/link", { url: "https://jobs.example.com/1" });
  assert.equal(out.status, 200);
  assert.deepEqual([out.page.url, out.page.title, out.page.text, out.page.job.company, out.page.job.requirements], ["https://jobs.example.com/1", "Data Analyst at Lumen", "# Data Analyst\n\n## Requirements\n\n- SQL", "Lumen", ["SQL"]]);
  assert.deepEqual([...rows.keys()].map((k) => k.split("|")[1].split("#")[0]), ["COUNT", "COUNT"], "nothing of the page is stored: only how many, today and this month");
  for (const url of ["http://jobs.example.com/1", "https://10.0.0.1/", "https://2130706433/", "https://localhost/", undefined, 5]) assert.equal((await call("POST", "/api/link", { url })).status, 422, String(url));
  const key = `USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`;
  assert.deepEqual([rows.get(key).links, fetched.length], [1, 1], "a refused address is neither fetched nor counted");
  rows.get(key).links = LIMITS.linksPerDay;
  const over = await call("POST", "/api/link", { url: "https://jobs.example.com/2" });
  assert.deepEqual([over.status, /20 links today/.test(over.error), fetched.length], [429, true, 1]);
  assert.equal((await call("POST", "/api/link", { url: "https://jobs.example.com/3" }, bob)).status, 200, "Bob has his own count");
  assert.equal((await call("POST", "/api/link", { url: "https://jobs.example.com/1" }, null)).status, 401);
});
