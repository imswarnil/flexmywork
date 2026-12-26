// Pictures of a public page: only what was picked is copied to the public place, cleaned on the way, and it
// goes when the page no longer shows it. The person's own files stay where they are.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { makeFiles } from "../src/bucket.mjs";
import { makeMedia } from "../src/sitemedia.mjs";
import { forPublic } from "../src/sitepicture.mjs";
import { mediaFolder } from "../src/scope.mjs";
import { fakeTable, fakePublic, jwks, ADA, BOB, rowsOf, caller, logged } from "./fake.mjs";

console.log = () => {};
process.env.SITE_MEDIA_BUCKET = "media-test";
const seg = (mark, body) => { const h = Buffer.from([0xff, mark, 0, 0]); h.writeUInt16BE(body.length + 2, 2); return Buffer.concat([h, body]); };
const EXIF = Buffer.concat([Buffer.from("Exif\0\0"), Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]), Buffer.from("GPS 41.15 N somewhere private")]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe1, EXIF), seg(0xfe, Buffer.from("made by somebody")), seg(0xdb, Buffer.alloc(65, 1)), Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]), Buffer.from("hidden after the end")]);
const chunk = (type, body) => { const h = Buffer.alloc(8); h.writeUInt32BE(body.length); h.write(type, 4, "latin1"); return Buffer.concat([h, body, Buffer.alloc(4)]); };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", Buffer.alloc(13, 1)), chunk("tEXt", Buffer.from("Author\0somebody")), chunk("IDAT", Buffer.from("pixels")), chunk("IEND", Buffer.alloc(0))]);
const PDF = Buffer.from("%PDF-1.7 a resume");

// Storage as AWS keeps it: a person's sign-in reads its private folder, and writes only its public one.
const store = new Map(), calls = [];
let broken = "";
const storage = (sub) => async (url, { method, body, headers }) => {
  const u = new URL(url), at = `${u.host.split(".")[0]}/${decodeURIComponent(u.pathname.slice(1))}`;
  calls.push({ sub, method, at });
  if (!at.startsWith(`files-test/users/${sub}/`) && !at.startsWith(`media-test/${mediaFolder(sub)}/`)) return { status: 403, headers: new Headers() };
  if (broken && method === broken) return { status: 500, headers: new Headers() };
  if (method === "PUT") { store.set(at, { body, headers }); return { status: 200, headers: new Headers() }; }
  if (method === "DELETE") { store.delete(at); return { status: 204, headers: new Headers() }; }
  const o = store.get(at);
  return o ? { status: 200, headers: new Headers({ "content-length": String(o.body.length) }), arrayBuffer: async () => o.body } : { status: 403, headers: new Headers() };
};
const signIn = (sub) => ({ accessKeyId: "test-key-id", secretAccessKey: "not-a-real-secret", sessionToken: `token-${sub}` });
const build = (more = {}) => caller(makeHandler({ jwks, embed: async () => null, publicTable: fakePublic, tableFor: async (sub) => fakeTable(sub), filesFor: async (sub) => makeFiles({ sub, bucket: "files-test", credentials: signIn(sub), send: storage(sub) }),
  mediaFor: async (sub) => makeMedia({ sub, bucket: "media-test", credentials: signIn(sub), send: storage(sub) }), ...more }));
const call = build(), page = () => call("GET", "/api/public", null, null, { handle: "ada-pics" });
const out = () => [...store.keys()].filter((k) => k.startsWith("media-test/"));
async function add(kind, type, bytes) {
  const s = await call("POST", "/api/file-start", { kind, name: "x", type, size: bytes.length });
  store.set(`files-test${new URL(s.upload.url).pathname}`, { body: bytes });
  return (await call("POST", "/api/file-done", { id: s.file.id })).file.id;
}

test("a picture is really a picture, and what a camera tucked beside it is taken off", () => {
  const clean = forPublic(JPEG, "image/jpeg").toString("latin1");
  for (const leak of ["GPS", "somebody", "hidden after"]) assert.ok(!clean.includes(leak), leak);
  assert.ok(clean.includes("Exif") && clean.startsWith("\xff\xd8") && clean.endsWith("\xff\xd9"), "which way up it is stays");
  const png = forPublic(PNG, "image/png").toString("latin1");
  assert.ok(png.includes("pixels") && !png.includes("Author"));
  for (const [b, t] of [[Buffer.from("<html><script>"), "image/png"], [PNG, "image/jpeg"], [Buffer.from("<svg onload=x>"), "image/svg+xml"], [Buffer.alloc(0), "image/gif"], [PNG, "application/pdf"], [PNG, "constructor"]]) assert.equal(forPublic(b, t), null);
});

let photo, one, two, resume, project;
test("only what was picked is copied, under a name that says nothing", async () => {
  photo = await add("avatar", "image/jpeg", JPEG); one = await add("project-image", "image/png", PNG); two = await add("project-image", "image/png", PNG); resume = await add("document", "application/pdf", PDF);
  await call("POST", "/api/me", { name: "Ada Example", avatar: photo });
  project = (await call("POST", "/api/project", { name: "Bird cam", about: "A camera.", outcome: "People liked it.", role: "Maker", images: [{ fileId: one, caption: "The box" }, { fileId: two, caption: "Not picked" }] })).project;
  const secret = (await call("POST", "/api/company", { name: "Acme Freight", confidential: true })).company;
  const hush = await add("project-image", "image/png", PNG);
  await call("POST", "/api/project", { name: "Vault", companyId: secret.id, images: [{ fileId: hush, caption: "Acme screen" }] });
  const saved = await call("POST", "/api/site", { handle: "ada-pics", sections: { photo: { show: true }, pictures: { show: true, items: [one, hush] }, resume: { show: true, fileId: resume } } });
  assert.equal(saved.status, 200);
  assert.equal(out().length, 0, "nothing is copied before it is published");
  assert.match(saved.preview.photo, /^https:\/\/files-test\.s3\./, "the preview shows the person their own private file, by a short-lived address");
  const p = (await call("POST", "/api/site-publish", { published: true })).preview;
  assert.equal(out().length, 3, "the photo, one picture and the resume");
  const shown = (await page()).page;
  assert.deepEqual(shown, p);
  const inFolder = new RegExp(`^/${mediaFolder(ADA)}/[0-9a-f]{24}\\.`);
  for (const at of [shown.photo, shown.projects[0].cover, shown.projects[0].images[0].src, shown.resume]) assert.match(at, inFolder);
  assert.deepEqual([shown.projects[0].slug, shown.projects[0].images.map((i) => i.caption), shown.projects[0].outcome], ["bird-cam", ["The box"], "People liked it."]);
  const text = JSON.stringify(shown);
  for (const leak of [photo, one, two, hush, ADA, "Not picked", "Acme", "Vault", "files-test", "X-Amz"]) assert.ok(!text.includes(leak), leak);
  for (const k of out()) assert.ok(!store.get(k).body.toString("latin1").includes("GPS"));
  assert.match(store.get(out().find((k) => k.endsWith(".pdf"))).headers["content-disposition"], /^attachment/);
  assert.ok(calls.every((c) => c.sub === ADA));
  assert.ok(calls.filter((c) => c.at.startsWith("files-test") && c.method !== "HEAD").every((c) => c.method === "GET"), "the private files were only read");
});

test("saving again copies nothing twice, and a picture that is no longer shown goes", async () => {
  const before = out();
  await call("POST", "/api/site", { theme: "ink" });
  assert.deepEqual(out(), before);
  await call("POST", "/api/site", { sections: { photo: { show: false } } });
  assert.equal(out().length, 2);
  assert.equal((await page()).page.photo, undefined);
  await call("POST", "/api/project", { id: project.id, images: [] });
  assert.equal(out().length, 1, "taken off the project, taken off the page");
});

test("a copy that fails is left off the page, and is never lost track of", async () => {
  broken = "PUT";
  const errors = await logged(async () => { assert.equal((await call("POST", "/api/site", { sections: { photo: { show: true } } })).status, 200); });
  broken = "";
  assert.deepEqual(errors, ["site media error MediaError"]);
  assert.equal((await page()).page.photo, undefined);
  await call("POST", "/api/site", { theme: "paper" });
  assert.match((await page()).page.photo, /\.jpg$/, "the next save tries again");
  broken = "DELETE";
  await logged(() => call("POST", "/api/site-publish", { published: false }));
  broken = "";
  assert.equal((await page()).status, 400, "the page is down");
  assert.ok(out().length > 0 && Object.keys(rowsOf(ADA, "SITE")[0].media).length === out().length, "what could not be removed is still written down");
  await call("POST", "/api/site-publish", { published: false });
  assert.equal(out().length, 0, "and goes the next time");
});

test("something that is not a picture never gets out", async () => {
  const bad = await add("avatar", "image/png", Buffer.from("<html><script>alert(1)</script>"));
  await call("POST", "/api/me", { avatar: bad });
  await logged(() => call("POST", "/api/site-publish", { published: true }));
  assert.ok(out().every((k) => k.endsWith(".pdf")));
  assert.equal((await page()).page.photo, undefined);
});

test("a person's sign-in cannot touch another's public folder", async () => {
  const mine = makeMedia({ sub: BOB, bucket: "media-test", credentials: signIn(BOB), send: async (url, o) => storage(ADA)(url, o) });
  await assert.rejects(mine.put(`${"a".repeat(24)}.png`, PNG, "image/png"), { name: "MediaDenied" });
  assert.throws(() => mine.address("../../x.png"));
});

test("removing the account takes the pictures down too", async () => {
  await call("POST", "/api/me", { avatar: photo });
  await call("POST", "/api/site", { theme: "ink" });
  assert.ok(out().length > 0);
  broken = "DELETE";
  let first;
  await logged(async () => { first = await call("POST", "/api/account-remove", { confirm: "delete my account" }); });
  broken = "";
  assert.notEqual(first.done, true, "not done while something public is left");
  for (let i = 0; i < 5; i++) if ((await call("POST", "/api/account-remove", { confirm: "delete my account" })).done) break;
  assert.equal(out().length, 0);
  assert.equal(rowsOf(ADA, "").length, 0);
});

test("while the public bucket is not there, a page has no pictures and everything else works", async () => {
  const name = process.env.SITE_MEDIA_BUCKET;
  delete process.env.SITE_MEDIA_BUCKET;
  const plain = build({ mediaFor: undefined });
  try {
    const pic = await add("avatar", "image/jpeg", JPEG);
    await plain("POST", "/api/me", { name: "Ada Example", avatar: pic });
    const s = await plain("POST", "/api/site", { handle: "ada-pics", sections: { photo: { show: true } } });
    assert.deepEqual([s.can.pictures, s.preview.photo], [false, undefined]);
    assert.equal((await plain("POST", "/api/site-publish", { published: true })).status, 200);
    assert.equal((await page()).page.photo, undefined);
    assert.equal(out().length, 0);
  } finally { process.env.SITE_MEDIA_BUCKET = name; }
});
