import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { files, GET, POST, quiet, reset } from "./fake.mjs";
beforeEach(reset);
const mp4 = (n = 200) => { const b = Buffer.alloc(n); b.write("ftypisom", 4, "latin1"); return b.toString("base64"); }, png = Buffer.alloc(200).toString("base64"), VIDEO = "https://youtu.be/aqz-KE-bpKQ";
test("pictures and short films go in, sorted from the start; anything else does not", async () => {
  const a = await POST("upload", { name: "Desk.png", type: "image/png", data: png, folder: "Launch", tags: ["hero", "hero"] }), f = await POST("upload", { name: "demo.mp4", type: "video/mp4", data: mp4() });
  assert.equal(a.status, 200, a.text); assert.match(f.url, /\.mp4$/);
  assert.equal((await POST("upload", { name: "gif", type: "image/gif", data: png })).status, 200);
  const d = await GET("media"), pic = d.files.find((x) => x.url === a.url); assert.deepEqual([pic.kind, pic.folder, pic.tags, d.files.find((x) => x.url === f.url).kind, d.folders, d.tags, d.limits.bytes], ["picture", "Launch", ["hero"], "film", ["Launch"], ["hero"], 4194304]);
  for (const b of [{ type: "image/svg+xml", data: png }, { type: "video/mp4", data: png }, { type: "video/mp4", data: mp4(4 * 1024 * 1024 + 1) }, { type: "text/html", data: png }]) assert.equal((await POST("upload", { name: "x", ...b })).status, 400);
  assert.equal((await POST("upload", { name: "big", type: "image/png", data: Buffer.alloc(4 * 1024 * 1024).toString("base64") })).status, 200, "4 MB fits"); assert.equal(files.size, 4);
});
test("a file changes folder and tags, keeps its address, and is forgotten when deleted", async () => {
  const { url } = await POST("upload", { name: "a.png", type: "image/png", data: png }); await POST("media-alt", { url, alt: "A desk" });
  assert.deepEqual((await POST("media-set", { url, folder: "Blog" })).folder, "Blog"); assert.deepEqual((await POST("media-set", { url, tags: ["x"] })).folder, "Blog");
  const f = (await GET("media")).files[0]; assert.deepEqual([f.url, f.alt, f.folder, f.tags], [url, "A desk", "Blog", ["x"]]);
  assert.equal((await POST("media-set", { url: "https://bad.example/a.png", folder: "x" })).status, 400);
  assert.equal((await POST("media-remove", { url })).status, 200); assert.deepEqual((await GET("media")).folders, []);
});
test("a YouTube address is kept once, and shows where it is used", async () => {
  const v = (await POST("media-video", { url: VIDEO, title: "How it looks", folder: "Launch" })).video; assert.deepEqual([v.id, v.embed], ["aqz-KE-bpKQ", "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ"]);
  await POST("media-video", { url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ", tags: ["demo"] });
  await POST("template-save", { name: "With film", kind: "newsletter", subject: "x", body: `:::video\n${VIDEO}\n:::` });
  const d = await GET("media"); assert.deepEqual([d.videos.length, d.videos[0].title, d.videos[0].tags, d.videos[0].usedIn.map((u) => u.kind)], [1, "How it looks", ["demo"], ["template"]]);
  for (const url of ["https://vimeo.com/1", "", "https://youtube.com.bad.example/watch?v=aqz-KE-bpKQ"]) assert.equal((await POST("media-video", { url })).status, 400);
  assert.equal((await POST("media-video-remove", { id: v.id })).status, 200); assert.equal((await POST("media-video-remove", { id: v.id })).status, 400);
});
test("nothing private was logged and nothing failed quietly", quiet(assert));
