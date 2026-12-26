// Files: a person's own folder. Asking to upload, confirming, reading, removing; the limits; one person
// kept from another; what points at a file; the export and removing the account.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { rows, objects, fetched, fakeTable, fakeFiles, upload, jwks, ADA, BOB, bob, AWS_KEY, rowsOf, caller, logged, measured } from "./fake.mjs";

console.log = () => {};
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), filesFor: async (sub) => fakeFiles(sub) });
const call = caller(handler);
const off = caller(makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), filesFor: async () => null }));
const PNG = { kind: "project-image", name: " Home  screen.png ", type: "image/png", size: 2048 };
/** Ask, PUT, confirm: a ready file. */
async function add(body, t) {
  const started = await call("POST", "/api/file-start", body, t);
  assert.equal(started.status, 200, started.error);
  upload(started.upload.url, body.size);
  return (await call("POST", "/api/file-done", { id: started.file.id }, t)).file;
}

test("files are off until the bucket is there, and say so", async () => {
  assert.deepEqual([(await off("POST", "/api/file-start", PNG)).status, (await off("POST", "/api/file-start", PNG)).error], [422, "Files are not switched on yet."]);
  const list = await off("GET", "/api/files");
  assert.deepEqual([list.status, list.on, list.files], [200, false, []]);
  assert.equal((await off("GET", "/api/me")).avatarUrl, "", "the profile still reads");
  assert.equal(rowsOf(ADA, "FILE#").length, 0);
});

let first;
test("an upload is asked for, sent straight to storage, confirmed, and only then ready", async () => {
  const started = await call("POST", "/api/file-start", { ...PNG, pk: `USER#${BOB}`, key: `users/${BOB}/x.png`, id: "mine" });
  assert.equal(started.status, 200);
  assert.deepEqual([started.file.kind, started.file.name, started.file.type, started.file.size, started.file.status], ["project-image", "Home screen.png", "image/png", 2048, "pending"]);
  assert.match(started.file.id, /^\d{8}T\d{9}Z-[0-9a-f]{12}$/);
  const u = new URL(started.upload.url);
  assert.equal(u.pathname, `/users/${ADA}/project-image/${started.file.id}.png`, "in the folder of the token's person, under an id made here");
  assert.deepEqual([started.upload.method, started.upload.headers, started.upload.expiresIn], ["PUT", { "content-type": "image/png" }, 300]);
  assert.equal(u.searchParams.get("X-Amz-SignedHeaders"), "content-length;content-type;host", "the type and the exact length are signed");
  assert.ok(!started.text.includes(BOB));

  assert.equal((await call("GET", "/api/file", null, undefined, { id: started.file.id })).status, 400, "not readable before it is ready");
  const early = await call("POST", "/api/file-done", { id: started.file.id });
  assert.deepEqual([early.status, early.error], [422, "That upload did not arrive. Try again."]);

  upload(started.upload.url, 2048);
  const lines = await measured(async () => { first = (await call("POST", "/api/file-done", { id: started.file.id })).file; });
  assert.equal(first.status, "ready");
  assert.deepEqual(lines.filter((l) => l.FilesReady || l.FileBytes).map((l) => [l.Kind, l.FilesReady, l.FileBytes]), [["project-image", 1, undefined], ["project-image", undefined, 2048]]);
  assert.ok(!JSON.stringify(lines).includes(first.id) && !JSON.stringify(lines).includes("Home"), "no id and no name in a metric");
  assert.equal((await call("POST", "/api/file-done", { id: first.id })).file.status, "ready", "saying it twice is fine");

  const read = await call("GET", "/api/file", null, undefined, { id: first.id });
  assert.deepEqual([read.status, read.expiresIn, new URL(read.url).pathname], [200, 300, `/users/${ADA}/project-image/${first.id}.png`]);
  assert.match(new URL(read.url).searchParams.get("response-content-disposition"), /^inline; filename\*=UTF-8''Home%20screen\.png$/);
  const list = await call("GET", "/api/files");
  assert.deepEqual([list.on, list.files.map((f) => f.id), list.used, list.max.count], [true, [first.id], { count: 1, bytes: 2048 }, LIMITS.files]);
  assert.deepEqual((await call("GET", "/api/files", null, undefined, { kind: "avatar" })).files, []);
  assert.equal((await call("GET", "/api/files", null, undefined, { kind: "everything" })).status, 400);
});

test("an upload of the wrong size is not kept", async () => {
  const started = await call("POST", "/api/file-start", PNG);
  upload(started.upload.url, 9999);
  const done = await call("POST", "/api/file-done", { id: started.file.id });
  assert.deepEqual([done.status, done.error], [422, "That upload is not the file that was asked for. Try again."]);
  assert.equal(objects.has(new URL(started.upload.url).pathname.slice(1)), false);
  assert.equal(rowsOf(ADA, "FILE#").length, 1, "its row went with it");
});

test("only the kinds, types and sizes we name; a key in a name is refused", async () => {
  const bad = [{ ...PNG, kind: "video" }, { ...PNG, type: "image/svg+xml" }, { ...PNG, type: "text/html" }, { ...PNG, type: "application/pdf" }, { ...PNG, kind: "avatar", type: "application/pdf" },
    { ...PNG, kind: "document", type: "image/gif" }, { ...PNG, type: "constructor" }, { ...PNG, size: 0 }, { ...PNG, size: 1.5 }, { ...PNG, size: "2048" }, { ...PNG, size: LIMITS.fileBytesFor["project-image"] + 1 },
    { ...PNG, kind: "avatar", size: LIMITS.fileBytesFor.avatar + 1 }, { ...PNG, kind: "document", type: "application/pdf", size: LIMITS.fileBytesFor.document + 1 }, { ...PNG, name: "n".repeat(LIMITS.fileName + 1) }, { ...PNG, name: `${AWS_KEY}.png` }];
  for (const b of bad) assert.equal((await call("POST", "/api/file-start", b)).status, 422, JSON.stringify(b).slice(0, 80));
  for (const [type, end] of [["application/pdf", "pdf"], ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"], ["image/jpeg", "jpg"]]) {
    const ok = await call("POST", "/api/file-start", { kind: "document", name: "", type, size: 10 });
    assert.equal(new URL(ok.upload.url).pathname.endsWith(`.${end}`), true);
    assert.equal(ok.file.name, `file.${end}`, "a file with no name gets a plain one");
    await call("POST", "/api/file-remove", { id: ok.file.id });
  }
  assert.equal(rowsOf(ADA, "FILE#").length, 1);
});

test("one person cannot read, confirm or remove another's file, even with its id", async () => {
  for (const [method, path, body, query] of [["GET", "/api/file", null, { id: first.id }], ["POST", "/api/file-done", { id: first.id }]]) assert.equal((await call(method, path, body, bob, query)).status, 400);
  assert.equal((await call("POST", "/api/file-remove", { id: first.id }, bob)).status, 200, "removing what is not yours removes nothing");
  assert.equal(objects.size, 1);
  assert.deepEqual((await call("GET", "/api/files", null, bob)).files, []);
  assert.ok(fetched.every((f) => f.key.startsWith(`users/${f.sub}/`)), "every call to storage named the caller's own folder");
  // and storage itself refuses a sign-in that is not the folder's: Bob's bucket asked about Ada's object
  assert.equal(await fakeFiles(ADA).size({ kind: "project-image", id: first.id, ext: "png" }), 2048);
  assert.throws(() => fakeFiles(BOB).getUrl({ kind: "project-image", id: "../../" + ADA, ext: "png", type: "image/png" }));
  for (const id of ["PROFILE", "", 7, `../${first.id}`]) assert.equal((await call("POST", "/api/file-done", { id })).status, 400);
});

test("a project shows its pictures; removing a file takes it off what pointed at it", async () => {
  const second = await add({ ...PNG, name: "two.png" }), avatar = await add({ kind: "avatar", name: "me.jpg", type: "image/jpeg", size: 500 });
  const theirs = await add({ ...PNG, name: "bob.png" }, bob);
  const made = await call("POST", "/api/project", { name: "Atlas", images: [{ fileId: first.id, caption: " The  home screen " }, { fileId: second.id }, { fileId: first.id }], cover: second.id });
  assert.deepEqual([made.status, made.project.images, made.project.cover], [200, [{ fileId: first.id, caption: "The home screen" }, { fileId: second.id, caption: "" }], second.id]);
  for (const images of [[{ fileId: theirs.id }], [{ fileId: avatar.id }], [{ fileId: "x" }], "all", Array.from({ length: LIMITS.projectImages + 1 }, () => ({ fileId: first.id }))]) {
    assert.equal((await call("POST", "/api/project", { id: made.project.id, images })).status, 422, "another person's file, the wrong kind, no file, too many");
  }
  assert.equal((await call("POST", "/api/project", { id: made.project.id, cover: avatar.id })).status, 422, "the cover is one of the pictures");

  const one = await call("GET", "/api/project", null, undefined, { id: made.project.id });
  assert.deepEqual(one.project.images.map((i) => [i.fileId, i.caption, i.name, new URL(i.url).pathname]), [[first.id, "The home screen", "Home screen.png", `/users/${ADA}/project-image/${first.id}.png`], [second.id, "", "two.png", `/users/${ADA}/project-image/${second.id}.png`]]);
  assert.equal(one.project.coverUrl, one.project.images[1].url);
  assert.equal(new URL((await call("GET", "/api/projects")).projects.find((p) => p.id === made.project.id).coverUrl).pathname, `/users/${ADA}/project-image/${second.id}.png`);

  // the profile picture
  assert.equal((await call("POST", "/api/me", { avatar: first.id })).status, 422, "a project picture is not an avatar");
  const me = await call("POST", "/api/me", { avatar: avatar.id });
  assert.deepEqual([me.avatar, new URL(me.avatarUrl).pathname], [avatar.id, `/users/${ADA}/avatar/${avatar.id}.jpg`]);
  assert.equal((await call("GET", "/api/me")).avatarUrl.includes(avatar.id), true);
  const next = await add({ kind: "avatar", name: "new.png", type: "image/png", size: 600 });
  await call("POST", "/api/me", { avatar: next.id });
  assert.equal(rows.has(`USER#${ADA}|FILE#${avatar.id}`), false, "the picture it replaced is removed");

  // a document holds a file, and takes it along when removed
  const pdf = await add({ kind: "document", name: "Offer.pdf", type: "application/pdf", size: 4000 });
  assert.equal((await call("POST", "/api/doc", { name: "Offer", fileId: first.id })).status, 422);
  const doc = (await call("POST", "/api/doc", { name: "Offer", fileId: pdf.id })).doc;
  assert.equal(doc.fileId, pdf.id);
  assert.match(new URL((await call("GET", "/api/file", null, undefined, { id: pdf.id })).url).searchParams.get("response-content-disposition"), /^attachment;/);

  // removing the cover picture, then the avatar, then a document's file
  assert.equal((await call("POST", "/api/file-remove", { id: second.id })).status, 200);
  const after = (await call("GET", "/api/project", null, undefined, { id: made.project.id })).project;
  assert.deepEqual([after.images.map((i) => i.fileId), after.cover, after.coverUrl], [[first.id], "", ""]);
  await call("POST", "/api/file-remove", { id: next.id });
  assert.deepEqual([(await call("GET", "/api/me")).avatar, (await call("GET", "/api/me")).avatarUrl], ["", ""]);
  const again = (await call("POST", "/api/doc", { name: "Letter", fileId: pdf.id })).doc;
  await call("POST", "/api/file-remove", { id: pdf.id });
  assert.deepEqual((await call("GET", "/api/docs")).docs.map((d) => d.fileId), [undefined, undefined]);
  const pdf2 = await add({ kind: "document", name: "Two.pdf", type: "application/pdf", size: 10 });
  await call("POST", "/api/doc", { id: again.id, fileId: pdf2.id });
  await call("POST", "/api/doc-remove", { id: again.id });
  assert.equal(rows.has(`USER#${ADA}|FILE#${pdf2.id}`), false, "the document's file went with it");
  assert.equal((await call("POST", "/api/file-remove", { id: pdf2.id })).status, 200, "removing twice is fine");
  assert.equal([...objects.keys()].filter((k) => k.startsWith(`users/${ADA}/`)).length, 1);
});

test("the count, the total size and the day's uploads are capped; a stale upload is cleared", async () => {
  const counter = () => rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`);   // read each time: a write replaces the row
  // a pending upload from two hours ago, with its bytes
  const old = new Date(Date.now() - 2 * LIMITS.filePendingMs).toISOString(), oldId = `${old.replace(/[-:.]/g, "")}-aaaaaaaaaaaa`;
  rows.set(`USER#${ADA}|FILE#${oldId}`, { pk: `USER#${ADA}`, sk: `FILE#${oldId}`, id: oldId, kind: "avatar", ext: "png", type: "image/png", name: "old.png", size: 77, status: "pending", createdAt: old });
  objects.set(`users/${ADA}/avatar/${oldId}.png`, 77);
  assert.ok(!(await call("GET", "/api/files")).files.some((f) => f.id === oldId));
  assert.deepEqual([rows.has(`USER#${ADA}|FILE#${oldId}`), objects.has(`users/${ADA}/avatar/${oldId}.png`)], [false, false]);

  const big = { pk: `USER#${ADA}`, sk: "FILE#20200101T000000000Z-bbbbbbbbbbbb", id: "20200101T000000000Z-bbbbbbbbbbbb", kind: "document", ext: "pdf", type: "application/pdf", name: "big.pdf", size: LIMITS.fileBytes - 3000, status: "ready", createdAt: "2020-01-01T00:00:00.000Z" };
  rows.set(`${big.pk}|${big.sk}`, big);
  const full = await call("POST", "/api/file-start", PNG);
  assert.deepEqual([full.status, /MB of files/.test(full.error)], [422, true]);
  assert.equal((await call("POST", "/api/file-start", { ...PNG, size: 100 })).status, 200, "what still fits is taken");
  rows.delete(`${big.pk}|${big.sk}`);

  counter().files = LIMITS.fileStartsPerDay;
  assert.equal((await call("POST", "/api/file-start", PNG)).status, 429);
  counter().files = 0;
  const before = rowsOf(ADA, "FILE#").length;
  for (let i = before; i < LIMITS.files; i += 1) { const id = `20210101T000000000Z-${String(i).padStart(12, "0")}`; rows.set(`USER#${ADA}|FILE#${id}`, { pk: `USER#${ADA}`, sk: `FILE#${id}`, id, kind: "avatar", ext: "png", type: "image/png", name: "x", size: 1, status: "ready", createdAt: "2021-01-01T00:00:00.000Z" }); }
  assert.deepEqual([(await call("POST", "/api/file-start", PNG)).status, rowsOf(ADA, "FILE#").length], [422, LIMITS.files]);
  for (const r of rowsOf(ADA, "FILE#").filter((x) => x.createdAt.startsWith("2021"))) rows.delete(`${r.pk}|${r.sk}`);
});

test("the export lists files without their bytes, and removing the account removes them", async () => {
  const out = await call("GET", "/api/export");
  assert.equal(out.files.length, rowsOf(ADA, "FILE#").length);
  assert.deepEqual(Object.keys(out.files[0]).sort(), ["createdAt", "id", "kind", "name", "size", "status", "type"]);
  assert.ok(!out.text.includes("X-Amz-") && !out.text.includes("users/"), "no address and no object name in the export");

  // storage that cannot be reached: nothing is lost track of, and the call is to be made again
  const down = caller(makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), filesFor: async () => ({ remove: async () => { throw Object.assign(new Error("x"), { name: "FilesError" }); } }) }));
  const n = rowsOf(ADA, "").length;
  const lines = await logged(async () => assert.deepEqual([(await down("POST", "/api/account-remove", { confirm: "delete my account" })).done, rowsOf(ADA, "").length], [false, n]));
  assert.ok(lines.length && lines.every((l) => /^file error \w+$/.test(l)), "the log holds the error's name and nothing else");

  const gone = await call("POST", "/api/account-remove", { confirm: "delete my account" });
  assert.deepEqual([gone.done, rowsOf(ADA, "").length, [...objects.keys()].filter((k) => k.startsWith(`users/${ADA}/`))], [true, 0, []]);
  assert.equal([...objects.keys()].filter((k) => k.startsWith(`users/${BOB}/`)).length, 1, "another person's files are untouched");
});
