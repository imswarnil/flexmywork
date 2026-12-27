// A company's icon, read from its own site. No network: the name lookup and the connection are fakes, as in
// fetch.test.mjs, and every hostile answer must end in no icon, with the company saved all the same.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { makeFetchHead, makeFetchIcon } from "../src/fetch.mjs";
import { faviconFor, pictureType, cleanIcon, iconLinks } from "../src/favicon.mjs";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { rows, fakeTable, jwks, ADA, bob, caller } from "./fake.mjs";

console.log = () => {};
const PUBLIC = "93.184.216.34";
const png = (w = 64, h = 64, size = 60) => { const b = Buffer.alloc(size); b.write("\x89PNG\r\n\x1a\n", 0, "latin1"); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "latin1"); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
const ico = () => { const b = Buffer.alloc(40); b.writeUInt16LE(1, 2); b.writeUInt16LE(1, 4); return b; };
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const HTML = Buffer.from("<!doctype html><html><body>Not found, but we said 200.</body></html>");

/** A fake internet: hosts and what they resolve to, addresses and what they answer. */
function net(pages, names = {}) {
  const opened = [];
  const own = {
    resolve: async (host) => (names[host] || [PUBLIC]).map((address) => ({ address, family: 4 })),
    open: async (u) => {
      opened.push(u.href);
      const page = pages[u.href];
      if (!page) return { status: 404, headers: {}, body: [], close() {} };
      const type = page.type ?? (Buffer.isBuffer(page.body) ? "image/png" : "text/html");
      return { status: page.status || 200, headers: { "content-type": type, ...page.headers }, body: (async function* () { yield* page.chunks || [Buffer.from(page.body ?? "")]; })(), close() {} };
    },
  };
  return { deps: { fetchHead: makeFetchHead(own), fetchIcon: makeFetchIcon(own) }, opened };
}
const quiet = async (fn) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };
const icon = (pages, names, url = "https://acme.example/") => quiet(async () => { const n = net(pages, names); return { icon: await faviconFor(n.deps, url), opened: n.opened }; });

test("the icon a page names is read and kept as a picture in text", async () => {
  const out = await icon({ "https://acme.example/": { body: '<head><link rel="shortcut icon" href="/s.ico"><link rel="apple-touch-icon" sizes="180x180" href="/big.png"><link rel=icon type="image/svg+xml" href="/logo.svg"><link rel="icon" sizes="64x64" href="/img/64.png"></head>' }, "https://acme.example/img/64.png": { body: png() } });
  assert.equal(out.icon, `data:image/png;base64,${png().toString("base64")}`);
  assert.deepEqual(out.opened, ["https://acme.example/", "https://acme.example/img/64.png"], "the best size first, and nothing more");
  assert.equal(cleanIcon(out.icon), out.icon);
});

test("with no link, or no page at all, /favicon.ico is tried, whatever its header says", async () => {
  for (const page of [{ body: "<p>Hello</p>" }, undefined, { status: 403 }]) {
    for (const type of ["image/x-icon", "image/vnd.microsoft.icon", "application/octet-stream", "text/plain", ""]) {
      const out = await icon({ "https://acme.example/": page, "https://acme.example/favicon.ico": { body: ico(), type } });
      assert.match(out.icon, /^data:image\/x-icon;base64,/, type);
    }
  }
  assert.equal((await icon({})).icon, "");
  assert.match((await icon({ "https://acme.example/favicon.ico": { body: ico() } }, {}, "http://acme.example")).icon, /x-icon/, "an http address is asked over https");
});

test("a private address is never asked, not at first, not after a redirect, not for the icon", async () => {
  for (const url of ["https://127.0.0.1/", "https://169.254.169.254/latest/meta-data/", "https://localhost/", "https://db.internal/", "file:///etc/passwd", "javascript:alert(1)", "", null, "https://user:pw@acme.example/"]) {
    const out = await icon({}, {}, url);
    assert.deepEqual([out.icon, out.opened], ["", []], String(url));
  }
  const inside = await icon({ "https://inside.example/": { body: "<p>x</p>" }, "https://inside.example/favicon.ico": { body: ico() } }, { "inside.example": ["10.0.0.5"] }, "https://inside.example/");
  assert.deepEqual([inside.icon, inside.opened], ["", []], "a public name with a private address");
  const names = { "inside.example": ["192.168.1.9"] };
  for (const to of ["https://inside.example/i.png", "http://acme.example/i.png", "https://169.254.169.254/i.png", "https://[::1]/i.png"]) {
    const moved = await icon({ "https://acme.example/": { body: '<link rel="icon" href="/i.png">' }, "https://acme.example/i.png": { status: 302, headers: { location: to } }, "https://inside.example/i.png": { body: png() } }, names);
    assert.equal(moved.icon, "", to);
    assert.ok(moved.opened.every((u) => u.startsWith("https://acme.example/")), `nothing was opened after the redirect to ${to}`);
    const named = await icon({ "https://acme.example/": { body: `<link rel="icon" href="${to}">` }, "https://inside.example/i.png": { body: png() } }, names);
    assert.equal(named.icon, "");
    assert.ok(named.opened.every((u) => u.startsWith("https://acme.example/")));
  }
});

test("only real small pictures pass: no SVG, no page called .ico, nothing large", async () => {
  const at = (body, more) => icon({ "https://acme.example/favicon.ico": { body, type: "image/x-icon", ...more } });
  assert.equal((await at(SVG)).icon, "", "SVG behind an icon's header");
  assert.equal((await at(SVG, { type: "image/svg+xml" })).icon, "");
  assert.equal((await at(HTML)).icon, "", "a page called .ico");
  assert.equal((await at(HTML, { type: "text/html" })).icon, "");
  assert.equal((await at(png(64, 64, LIMITS.iconBytes + 1))).icon, "", "over the cap");
  assert.equal((await at(png(), { headers: { "content-length": String(LIMITS.iconBytes + 1) } })).icon, "", "it says so itself");
  assert.equal((await at(png(), { chunks: Array.from({ length: 200 }, () => Buffer.alloc(1024, 1)) })).icon, "", "it does not say, and keeps sending");
  assert.equal((await at(png(), { chunks: [gzipSync(Buffer.alloc(4 * 1024 * 1024))], headers: { "content-encoding": "gzip" } })).icon, "", "small on the wire, huge unpacked");
  assert.equal((await at(png(40000, 40000))).icon, "", "a few bytes that draw a huge picture");
  assert.match((await at(png(64, 64, LIMITS.iconBytes))).icon, /png/);
});

test("a very long page is read from the top only, packed or not", async () => {
  const head = Buffer.from('<head><link rel="icon" href="/i.png"></head><body>'), fill = Buffer.alloc(64 * 1024, "a");
  const chunks = [head, ...Array.from({ length: 40 }, () => fill)];
  assert.match((await icon({ "https://acme.example/": { chunks }, "https://acme.example/i.png": { body: png() } })).icon, /png/);
  const noise = Buffer.concat([head, Buffer.from(Array.from({ length: 900000 }, (_, i) => 97 + ((i * i) % 23)))]);
  assert.match((await icon({ "https://acme.example/": { chunks: [gzipSync(noise)], headers: { "content-encoding": "gzip" } }, "https://acme.example/i.png": { body: png() } })).icon, /png/);
});

test("the bytes say what a picture is, and what is read back is checked again", () => {
  const webp = Buffer.alloc(40); webp.write("RIFF", 0); webp.write("WEBPVP8 ", 8);
  const gif = Buffer.alloc(40); gif.write("GIF89a", 0); gif.writeUInt16LE(16, 6); gif.writeUInt16LE(16, 8);
  const jpeg = Buffer.alloc(40); jpeg.writeUInt32BE(0xffd8ffe0, 0);
  assert.deepEqual([png(), ico(), webp, gif, jpeg, SVG, HTML, Buffer.alloc(0), Buffer.alloc(100), "text", null].map(pictureType), ["png", "x-icon", "webp", "gif", "jpeg", "", "", "", "", "", ""]);
  for (const bad of ["data:image/svg+xml;base64,PHN2Zz4=", "https://evil.example/x.png", "data:text/html;base64,PGI+", "data:image/png;base64,AAAA\"onerror=", "javascript:alert(1)", `data:image/png;base64,${"A".repeat(40000)}`, 5, null, {}]) assert.equal(cleanIcon(bad), "");
  assert.deepEqual(iconLinks('<base href="https://cdn.example/a/"><link rel="icon" href="i.png"><link rel="mask-icon" href="m.png"><link rel="stylesheet" href="x.css"><body><link rel="icon" href="late.png">', "https://acme.example/"), ["https://cdn.example/a/i.png"]);
});

test("a company keeps its website, and only our server puts an icon on it", async () => {
  let asked = 0, works = true;
  const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), fetchHead: async (url) => { asked += 1; if (!works) throw new Error("down"); return { url, text: "" }; }, fetchIcon: async (url) => { if (!works) throw new Error("down"); return { url, bytes: ico() }; } });
  const call = caller(handler), ours = `data:image/x-icon;base64,${ico().toString("base64")}`, theirs = "data:image/png;base64,AAAA";
  const plain = (await call("POST", "/api/company", { name: "Plain Co", icon: theirs })).company;
  assert.deepEqual([plain.icon, plain.website, asked], ["", "", 0], "an icon in the request is not read, and no website means nobody is asked");
  const made = (await call("POST", "/api/company", { name: "Acme", website: "acme.example" })).company;
  assert.deepEqual([made.website, made.icon, asked], ["https://acme.example", ours, 1]);
  assert.equal((await call("POST", "/api/company", { id: made.id, role: "Engineer", website: "https://acme.example", icon: theirs })).company.icon, ours, "the same address is not asked again");
  assert.equal(asked, 1);
  assert.equal((await call("POST", "/api/company-icon", { id: made.id, remove: true, icon: theirs })).company.icon, "");
  assert.equal((await call("POST", "/api/company-icon", { id: made.id })).company.icon, ours, "and read again when asked");
  assert.equal((await call("GET", "/api/companies")).companies.find((c) => c.id === made.id).icon, ours);
  assert.ok(!(await call("GET", "/api/export")).text.includes("data:image"), "a copy of everything holds what they wrote, not a picture of a site");
  works = false;
  const moved = await call("POST", "/api/company", { id: made.id, website: "https://other.example/about" });
  assert.deepEqual([moved.status, moved.company.website, moved.company.icon], [200, "https://other.example/about", ""], "the site is down: saved all the same, and the old icon goes");
  assert.equal((await call("POST", "/api/company-icon", { id: made.id })).status, 422);
  assert.equal((await call("POST", "/api/company-icon", { id: plain.id })).status, 422, "no website yet");
  assert.equal((await call("POST", "/api/company-icon", { id: made.id }, bob)).status, 400, "to Bob it is not there");
  for (const website of ["javascript:alert(1)", "ftp://acme.example", "not a site", "https://user:pw@acme.example", 5]) assert.equal((await call("POST", "/api/company", { name: "X", website })).status, 422, String(website));
  works = true;
  const count = rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`), before = asked;
  count.icons = LIMITS.iconsPerDay;
  assert.deepEqual([(await call("POST", "/api/company", { name: "Late Co", website: "late.example" })).company.icon, asked], ["", before], "past the day's allowance it is saved without one");
  assert.equal(count.links, undefined, "and none of it counts as a page read");
});
