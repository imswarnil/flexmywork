// How a page looks, on the server: only names we know are kept, a section the design hides is not in the public
// copy at all, and a page saved before any of this comes out exactly as it did.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { makeFiles } from "../src/bucket.mjs";
import { makeMedia } from "../src/sitemedia.mjs";
import { mediaFolder } from "../src/scope.mjs";
import { rowsOf, fakeTable, fakePublic, jwks, ADA, caller } from "./fake.mjs";

console.log = () => {};
process.env.SITE_MEDIA_BUCKET = "media-test";
const store = new Map(), chunk = (type, body) => { const h = Buffer.alloc(8); h.writeUInt32BE(body.length); h.write(type, 4, "latin1"); return Buffer.concat([h, body, Buffer.alloc(4)]); };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", Buffer.alloc(13, 1)), chunk("tEXt", Buffer.from("Author\0somebody")), chunk("IDAT", Buffer.from("pixels")), chunk("IEND", Buffer.alloc(0))]);
const send = async (url, { method, body }) => {
  const u = new URL(url), at = `${u.host.split(".")[0]}/${decodeURIComponent(u.pathname.slice(1))}`;
  if (method === "PUT") store.set(at, body); else if (method === "DELETE") store.delete(at);
  const o = store.get(at);
  return method !== "GET" && method !== "HEAD" ? { status: 200, headers: new Headers() } : o ? { status: 200, headers: new Headers({ "content-length": String(o.length) }), arrayBuffer: async () => o } : { status: 403, headers: new Headers() };
};
const credentials = { accessKeyId: "test-key-id", secretAccessKey: "not-a-real-secret", sessionToken: "t" };
const call = caller(makeHandler({ jwks, embed: async () => null, publicTable: fakePublic, tableFor: async (sub) => fakeTable(sub), filesFor: async (sub) => makeFiles({ sub, bucket: "files-test", credentials, send }), mediaFor: async (sub) => makeMedia({ sub, bucket: "media-test", credentials, send }) }));
const save = (body) => call("POST", "/api/site", body), page = async () => (await call("GET", "/api/public", null, null, { handle: "ada-look" })).page;
const out = () => [...store.keys()].filter((k) => k.startsWith("media-test/"));
async function add(kind) {
  const s = await call("POST", "/api/file-start", { kind, name: "x", type: "image/png", size: PNG.length });
  assert.equal(s.status, 200, kind);
  store.set(`files-test${new URL(s.upload.url).pathname}`, PNG);
  return (await call("POST", "/api/file-done", { id: s.file.id })).file.id;
}

test("a page from before has no design in it, and its public copy has no new part", async () => {
  await call("POST", "/api/me", { name: "Ada Example", about: "I build things." });
  await call("POST", "/api/skill", { name: "Go", level: "advanced" });
  await save({ handle: "ada-look", theme: "ink", sections: { skills: { show: true, items: "all" } } });
  await call("POST", "/api/site-publish", { published: true });
  const p = await page();
  for (const k of ["design", "top", "topAlt", "photoAlt"]) assert.equal(k in p, false, k);
  assert.deepEqual((await call("GET", "/api/site")).site.design, {});
});

test("a design is kept, handed out, and refused whole when one word of it is not known", async () => {
  const design = { variation: "mint", colours: { accent: "#0a7d55" }, top: { layout: "cover" }, sections: { skills: { columns: 3 } } };
  const got = await save({ theme: "brutal", design });
  assert.equal(got.status, 200);
  assert.deepEqual(got.site.design, design);
  assert.deepEqual([(await page()).theme, (await page()).design], ["brutal", design]);
  for (const bad of [{ ...design, css: "body{}" }, { colours: { accent: "url(//example.com)" } }, { colours: { accent: "red;}" } }, { variation: "noir" }, JSON.parse('{"__proto__":{"x":"y"}}'), "mint", [design], { sections: { log: { columns: 9 } } }]) {
    const no = await save({ theme: "brutal", design: bad });
    assert.equal(no.status, 422, JSON.stringify(bad));
  }
  assert.deepEqual((await page()).design, design, "what was refused changed nothing");
  assert.equal((await save({ theme: "neon" })).status, 422);
});

test("a variation goes with its theme, and a row with something odd in it hands out only what we know", async () => {
  await save({ theme: "swiss" });
  assert.equal("variation" in (await call("GET", "/api/site")).site.design, false);
  const row = rowsOf(ADA, "SITE")[0];
  const was = row.design;
  row.design = { css: "body{}" };
  assert.deepEqual((await call("GET", "/api/site")).site.design, {});
  row.design = was;
});

test("a section the design hides is not in the public copy, and a design cannot show what is switched off", async () => {
  await save({ theme: "paper", design: { sections: { skills: { show: false } } } });
  const p = await page();
  assert.deepEqual(p.skills ?? [], []);
  assert.equal(JSON.stringify(p).includes("\"Go\""), false);
  await save({ design: {}, sections: { skills: { show: false, items: [] } } });
  await save({ design: { sections: { skills: { columns: 2 } } } });
  assert.equal(JSON.stringify(await page()).includes("\"Go\""), false);
  await save({ design: {}, sections: { skills: { show: true, items: "all" } } });
  assert.equal((await page()).skills[0].name, "Go", "and it comes back");
});

test("a picture for the top goes out as a cleaned copy, with its words, and leaves when it is removed", async () => {
  const cover = await add("page-cover"), shot = await add("project-image"), mine = await add("avatar");
  await call("POST", "/api/me", { avatar: mine });
  await call("POST", "/api/project", { name: "Bird cam", about: "A camera.", images: [{ fileId: shot, caption: "The box" }] });
  assert.equal((await save({ sections: { cover: { show: true, fileId: shot } } })).status, 422, "only a picture that was added as one for the top");
  const saved = await save({ sections: { photo: { show: true, alt: "Ada at a desk" }, cover: { show: true, fileId: cover, alt: "Hills\nat dawn" }, projects: { show: true, items: "all" }, pictures: { show: true, items: [shot], alts: { [shot]: "A box on a pole", [cover]: "not one of these" } } } });
  assert.equal(saved.status, 200);
  assert.deepEqual(Object.keys(saved.site.sections.pictures.alts), [shot]);
  const p = await page(), ours = new RegExp(`^/${mediaFolder(ADA)}/[0-9a-f]{24}\\.png$`);
  assert.match(p.top, ours); assert.match(p.photo, ours);
  assert.deepEqual([p.topAlt, p.photoAlt, p.projects[0].images[0].alt, p.projects[0].images[0].caption], ["Hills at dawn", "Ada at a desk", "A box on a pole", "The box"]);
  for (const leak of [cover, shot, mine, "files-test", "X-Amz"]) assert.equal(JSON.stringify(p).includes(leak), false, leak);
  assert.equal(out().length, 3);
  for (const k of out()) assert.equal(store.get(k).toString("latin1").includes("somebody"), false, "what was tucked beside the picture is gone");
  assert.equal((await save({ sections: { cover: { show: true, fileId: cover, alt: "x".repeat(300) } } })).status, 422);
  await call("POST", "/api/file-remove", { id: cover });
  assert.equal("top" in (await page()), false);
  assert.equal(out().length, 2);
});
