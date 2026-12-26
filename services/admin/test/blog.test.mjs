// Blog posts from the console, checked without AWS or GitHub.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";

const rows = new Map();
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name, v = i.ExpressionAttributeValues || {}, key = i.Key?.email;
  if (name === "ScanCommand") return { Items: [...rows.values()].filter((r) => r.email.startsWith(v[":p"])) };
  if (name === "GetCommand") return { Item: rows.has(key) ? { ...rows.get(key) } : undefined };
  if (name === "DeleteCommand") { rows.delete(key); return {}; }
  if (name === "UpdateCommand") {
    const item = { ...(rows.get(key) || { email: key }) };
    for (const part of i.UpdateExpression.replace(/^SET /, "").split(/,(?![^(]*\))/)) {
      const [left, right] = part.trim().split(/\s*=\s*/), field = (i.ExpressionAttributeNames || {})[left] || left;
      if (right.startsWith("if_not_exists")) { if (item[field] === undefined) item[field] = v[right.match(/(:\w+)\)/)[1]]; } else item[field] = v[right];
    }
    rows.set(key, item);
    return { Attributes: item };
  }
  throw new Error("unexpected " + name);
});
const asked = [];
let github = 204;
let siteAnswer = null, siteAsked = 0;   // what the live site's list of posts answers; null means it cannot be reached
mock.method(globalThis, "fetch", async (url, init) => {
  if (String(url) === "https://flexmywork.com/blog/posts.json") { siteAsked += 1; if (!siteAnswer) throw new Error("down"); return { ok: true, status: 200, json: async () => siteAnswer }; }
  if (pics.has(String(url))) { fetched.push(String(url)); const [type, bytes] = pics.get(String(url)); return { ok: true, status: 200, headers: { get: () => type }, arrayBuffer: async () => Buffer.alloc(bytes, 1) }; }
  if (String(url).startsWith("https://flexmywork.com/")) { fetched.push(String(url)); return { ok: false, status: 404, headers: { get: () => "text/html" } }; }
  asked.push({ url, init }); return { status: github };
});
const pics = new Map(), fetched = [], kept = [];   // pictures the live site has, what was asked of it, what went into the library
mock.method(S3Client.prototype, "send", async (cmd) => { kept.push(cmd.input); return {}; });

const blog = await import("../src/blog.mjs");
const { makeHandler } = await import("../src/handler.mjs");
const read = (res) => ({ status: res.statusCode, ...JSON.parse(res.body) });
const post = (extra = {}) => ({ title: "How a work log helps", description: "A short note on why writing down what you did each day pays back later, when you need it.", tag: "Notes", date: "2027-01-05", cover: "", coverAlt: "", body: "## Why\n\nBecause memory fades.\n\n![a desk](https://flexmywork.com/media/2027/01/desk-ab12cd.png)", status: "draft", ...extra });
const write = async (extra) => read(await blog.postWrite(post(extra)));

test("the blog routes need a token like every other", async () => {
  const handler = makeHandler({ jwks: [] });
  for (const [method, path] of [["GET", "/api/posts"], ["POST", "/api/post"], ["POST", "/api/post-read"], ["POST", "/api/post-remove"], ["POST", "/api/site-rebuild"]])
    assert.equal((await handler({ requestContext: { http: { method } }, headers: {}, rawPath: path, body: "{}" })).statusCode, 401);
});

test("a post is checked before it is kept", async () => {
  assert.equal((await write({ title: "Hi" })).status, 400);
  assert.equal((await write({ title: "x".repeat(91) })).status, 400);
  assert.match((await write({ description: "Too short." })).error, /80 to 165/);
  assert.match((await write({ title: "A".repeat(58), status: "published" })).error, /7 to 57/, "a longer title would stop the site build");
  assert.equal((await write({ date: "5 January" })).status, 400);
  assert.equal((await write({ status: "live" })).status, 400);
  assert.equal((await write({ slug: "Not A Slug" })).status, 400);
  assert.equal((await write({ slug: "index" })).status, 400, "the list page's address");
  assert.equal((await write({ cover: "https://example.com/a.png", coverAlt: "A picture" })).status, 400);
  assert.equal((await write({ cover: "https://flexmywork.com/media/../index.html", coverAlt: "A picture" })).status, 400);
  assert.match((await write({ cover: "https://flexmywork.com/media/2027/01/a.png" })).error, /Describe/);
  assert.match((await write({ body: "![x](https://example.com/x.png)" })).error, /Pictures/);
  assert.match((await write({ body: "[x](javascript:alert(1))" })).error, /Links/);
  assert.match((await write({ body: "[x]: javascript:alert(1)\n\n[x]" })).error, /Write links/);
  assert.match((await write({ body: "Hello <script>alert(1)</script>" })).error, /HTML/);
  assert.equal((await write({ body: "x".repeat(61 * 1024) })).status, 400);
  assert.equal((await write({ status: "published", body: "" })).status, 400);
  assert.equal(rows.size, 0, "nothing was kept");
});

test("a draft is kept, listed and read, and stays out of the published list", async () => {
  const made = await write({ body: "Use `<b>` and [the site](/blog).\n\n```html\n<p>fine in code</p>\n```" });
  assert.deepEqual([made.status, made.post.slug, made.post.status], [200, "how-a-work-log-helps", "draft"]);
  assert.match((await write()).error, /already has that address/, "the same title again does not overwrite");
  const list = read(await blog.postList());
  assert.deepEqual([list.posts.length, list.posts[0].slug, list.posts[0].body, list.rebuild.ready, list.rebuild.lastAt], [1, "how-a-work-log-helps", undefined, false, null]);
  assert.equal(read(await blog.postRead({ slug: "how-a-work-log-helps" })).post.body.includes("fine in code"), true);
  assert.equal(read(await blog.postRead({ slug: "nope" })).status, 400);
  assert.equal(rows.get("#posts"), undefined, "a draft does not move the version");
});

test("publishing moves the version; a published address cannot change", async () => {
  const moved = await write({ slug: "work-log-helps", from: "how-a-work-log-helps", title: "A new title" });
  assert.deepEqual([moved.status, moved.post.slug, rows.has("#post#how-a-work-log-helps")], [200, "work-log-helps", false]);
  const out = await write({ slug: "work-log-helps", status: "published", cover: "https://flexmywork.com/media/2027/01/desk-ab12cd.png", coverAlt: "A desk with a notebook" });
  assert.deepEqual([out.status, out.post.status, rows.get("#posts").slugs], [200, "published", ["work-log-helps"]]);
  const v1 = rows.get("#posts").version;
  assert.match((await write({ slug: "another-address", from: "work-log-helps" })).error, /cannot change/);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await write({ slug: "work-log-helps", status: "draft" })).status, 200);
  assert.deepEqual(rows.get("#posts").slugs, []);
  assert.notEqual(rows.get("#posts").version, v1, "unpublishing moves it too");
  await write({ slug: "work-log-helps", status: "published" });
  assert.equal(read(await blog.postRemove({ slug: "work-log-helps" })).status, 200);
  assert.deepEqual([rows.has("#post#work-log-helps"), rows.get("#posts").slugs], [false, []]);
  assert.equal(read(await blog.postRemove({ slug: "work-log-helps" })).status, 400);
});

test("the preview escapes everything and carries no script", async () => {
  const p = read(await blog.postPreview({ title: "<img src=x onerror=1>", cover: "https://evil.example/x.png", coverAlt: "x", body: "## Head <script>alert(1)</script>\n\n**bold** and [a link](javascript:alert(1)) and ![pic](https://evil.example/p.png)\n\n![ours](https://flexmywork.com/media/2027/01/a.png)\n\n- one\n- two\n\n```\n<b>code</b>\n```\n\n> quoted \" onload=\"x" }));
  assert.equal(p.status, 200);
  assert.ok(!/<script|javascript:|evil\.example|<img src=x|<b>code/.test(p.html));
  assert.ok(p.html.includes("&lt;script&gt;") && p.html.includes("<strong>bold</strong>") && p.html.includes('<a href="#"') && p.html.includes("<li>one</li>") && p.html.includes("&lt;b&gt;code&lt;/b&gt;") && p.html.includes("<blockquote>"));
  assert.ok(p.html.includes('<img src="https://flexmywork.com/media/2027/01/a.png" alt="ours"'));
  assert.ok(p.html.includes("default-src 'none'"));
});

test("a rebuild needs the token, asks GitHub once and never shows the token", async () => {
  const none = read(await blog.siteRebuild());
  assert.deepEqual([none.status, none.asked, none.rebuild.ready, none.rebuild.auto], [200, false, false, true], "publishing works without the token");
  assert.match(none.rebuild.note, /by themselves/);
  assert.ok(none.rebuild.nextAt > new Date().toISOString() && none.rebuild.expectedBy > none.rebuild.nextAt);
  assert.equal(asked.length, 0);
  process.env.GITHUB_DISPATCH_TOKEN = "secret-token-value";
  github = 401;
  const refused = await blog.siteRebuild();
  assert.equal(refused.statusCode, 400);
  github = 204;
  const ok = await blog.siteRebuild();
  assert.equal(ok.statusCode, 200);
  assert.ok(!refused.body.includes("secret-token-value") && !ok.body.includes("secret-token-value"));
  const { url, init } = asked.at(-1);
  assert.equal(url, "https://api.github.com/repos/imswarnil/flexmywork/actions/workflows/deploy-web.yml/dispatches");
  assert.deepEqual([init.headers.authorization, JSON.parse(init.body)], ["Bearer secret-token-value", { ref: "main", inputs: { environment: "production" } }]);
  const list = read(await blog.postList());
  assert.equal(list.rebuild.ready, true);
  assert.ok(list.rebuild.lastAt);
  assert.equal((await blog.siteRebuild()).statusCode, 400, "not twice in a minute");
  assert.equal(asked.length, 2);
  delete process.env.GITHUB_DISPATCH_TOKEN;
});

test("posts that are files in the repository are listed without their text, and read only to copy in", async () => {
  blog.forgetSite(); siteAsked = 0; siteAnswer = null;
  let list = read(await blog.postList({ site: true }));
  assert.equal(list.status, 200);
  assert.equal(list.sitePosts, null);                                   // the site is down: our own posts still come
  assert.ok(Array.isArray(list.posts));
  assert.equal(read(await blog.postRead({ slug: "from-a-file", file: true })).status, 400);
  assert.equal("sitePosts" in read(await blog.postList()), false);      // not asked for, not fetched
  const before = siteAsked;

  siteAnswer = { ok: true, posts: [
    { slug: "from-a-file", title: "From a file", description: "Kept with the code.", tag: "Notes", date: "2026-12-25", cover: "/blog/cover.png", coverAlt: "A cover", from: "file", body: "First line.\n\n## Then" },
    { slug: "from-the-console", title: "From the console", description: "d", tag: "Notes", date: "2026-12-20", cover: "javascript:alert(1)", from: "console", body: "must not come back" },
    { slug: "../../etc", title: "Bad address", from: "file", body: "x" },
    { slug: "odd-shape", title: 7, date: "tomorrow", from: "elsewhere", cover: "//evil.example/x.png" },
  ] };
  list = read(await blog.postList({ site: true }));
  assert.deepEqual(list.sitePosts.map((p) => p.slug), ["from-a-file", "from-the-console", "odd-shape"]);
  assert.ok(list.sitePosts.every((p) => !("body" in p)));
  assert.deepEqual(list.sitePosts.map((p) => p.from), ["file", "console", "console"]);
  assert.deepEqual(list.sitePosts.map((p) => p.cover), ["/blog/cover.png", "", ""]);
  assert.equal(list.sitePosts[2].date, "");

  const got = read(await blog.postRead({ slug: "from-a-file", file: true }));
  assert.equal(got.status, 200);
  assert.equal(got.post.body, "First line.\n\n## Then");
  assert.equal(got.post.status, "draft");                               // a copy starts as a draft
  assert.equal(read(await blog.postRead({ slug: "from-the-console", file: true })).status, 400);   // only files are read this way
  assert.equal(read(await blog.postRead({ slug: "nothing-here", file: true })).status, 400);
  assert.equal(siteAsked, before + 1);                                   // kept: the site is asked once, not for every read
  blog.forgetSite(); siteAnswer = null;
});

test("a picture alone on a line becomes a figure, with the line under it as its caption", async () => {
  const pic = "![The log on a phone](https://flexmywork.com/media/2027/01/a.png)";
  const html = blog.mdPage(`Before.\n\n${pic}\n*The log, <b>on</b> a phone*\n\nAfter ${pic} in a line.`);
  assert.ok(html.includes("<figure>") && html.includes("<figcaption>The log, &lt;b&gt;on&lt;/b&gt; a phone</figcaption>"));
  assert.equal(html.match(/<figure>/g).length, 1);                       // the one inside a sentence stays in its paragraph
  assert.ok(!html.includes("<b>on</b>"));
  assert.ok(blog.mdPage(pic).includes("<figure>") && !blog.mdPage(pic).includes("<figcaption>"));
});

test("a file post moves into the console with its words, its pictures and its address", async () => {
  const file = { slug: "a-week-of-entries", title: "What a week of entries looks like", description: "Seven days, seven short lines. Here is a real week from the work log, and what it became.", tag: "Notes", date: "2026-12-18", cover: "/blog/week-cover.png", coverAlt: "Seven short entries in a list", from: "file",
    body: "A week.\n\n![Seven entries](/blog/week.png)\n*One line a day*\n\n![Same again](/blog/week.png)\n\n![In the library](https://flexmywork.com/media/2026/12/kept-ab12cd.png)\n\n```md\n![not a picture](/blog/in-code.png)\n```\n\n![Elsewhere](https://evil.example/x.png)\n\n![Gone](/blog/gone.png)" };
  blog.forgetSite(); siteAnswer = { ok: true, posts: [file, { ...file, slug: "written-here", from: "console" }] };
  pics.set("https://flexmywork.com/blog/week.png", ["image/png", 400]); pics.set("https://flexmywork.com/blog/week-cover.png", ["image/png; charset=binary", 400]);
  fetched.length = 0; kept.length = 0;
  for (const slug of ["written-here", "nope", "../x", "new"]) assert.equal(read(await blog.postImport({ slug })).status, 400, slug);
  assert.equal(kept.length, 0, "nothing is copied for a post that cannot be moved");
  const out = read(await blog.postImport({ slug: file.slug }));
  assert.equal(out.status, 200);
  assert.deepEqual([out.post.slug, out.post.title, out.post.tag, out.post.date, out.post.coverAlt, out.file], [file.slug, file.title, "Notes", "2026-12-18", file.coverAlt, "apps/web/src/content/blog/a-week-of-entries.md"]);
  assert.equal(out.copied, 2, "one picture used twice is copied once, and the cover");
  assert.equal(kept.length, 2);
  assert.ok(kept.every((k) => /^media\/\d{4}\/\d{2}\/week(-cover)?-[a-f0-9]{6}\.png$/.test(k.Key) && k.ContentType === "image/png"));
  assert.ok(fetched.every((u) => u.startsWith("https://flexmywork.com/")) && !fetched.some((u) => u.includes("evil") || u.includes("in-code") || u.includes("/media/")), "only our own site is read, and never for what is already in the library");
  const body = out.post.body, lib = "https://flexmywork.com/media/";
  assert.equal(body.match(/!\[Seven entries\]\(https:\/\/flexmywork\.com\/media\/[^)]+\)\n\*One line a day\*/g).length, 1, "the link is rewritten and the caption stays");
  assert.ok(body.includes("![In the library](" + lib + "2026/12/kept-ab12cd.png)") && body.includes("![not a picture](/blog/in-code.png)"), "what is in the library, and what is in code, is left alone");
  assert.ok(body.includes("[Elsewhere](https://evil.example/x.png)") && !body.includes("![Elsewhere]") && !body.includes("gone.png"), "a picture that cannot be copied becomes its words");
  assert.match(out.post.cover, /^https:\/\/flexmywork\.com\/media\/.*week-cover-[a-f0-9]{6}\.png$/);
  assert.deepEqual([out.post.status, out.notes.length], ["draft", 1], "something needs a look, so it waits as a draft");
  assert.match(out.notes[0], /^2 pictures could not be copied/);
  assert.equal(read(await blog.postImport({ slug: file.slug })).status, 400, "it cannot be moved twice");
});

test("a clean file post is published from the console at once, so nothing changes for readers", async () => {
  const file = { slug: "clean-post", title: "A clean post with nothing to fix", description: "Seven days, seven short lines. Here is a real week from the work log, and what it became.", tag: "", date: "2026-12-19", cover: "", coverAlt: "", from: "file", body: "## One\n\nWords, and [a link](https://flexmywork.com/blog)." };
  blog.forgetSite(); siteAnswer = { ok: true, posts: [file] }; kept.length = 0;
  const out = read(await blog.postImport({ slug: file.slug }));
  assert.deepEqual([out.status, out.post.status, out.copied, out.notes, out.post.tag, kept.length], [200, "published", 0, [], "Notes", 0]);
  assert.ok(rows.get("#posts").slugs.includes("clean-post"), "the site's list of console posts has it");
  const short = { ...file, slug: "short-one", description: "Too short." };
  blog.forgetSite(); siteAnswer = { ok: true, posts: [short] };
  const two = read(await blog.postImport({ slug: short.slug }));
  assert.deepEqual([two.post.status, /description needs 80 to 165/.test(two.notes[0])], ["draft", true], "what a save would refuse is said, and it waits as a draft");
});

test("a list line that goes on in the next line stays one line of one list", () => {
  assert.equal(blog.mdPage("1. **One** goes\n   on here $& so.\n2. Two\n\nAfter."), "<ol>\n<li><strong>One</strong> goes on here $&amp; so.</li>\n<li>Two</li>\n</ol>\n<p>After.</p>");
  assert.match(blog.mdPage("- a\nnot set in"), /<\/ul>\n<p>not set in<\/p>/);
});
test("after the import tests the site is forgotten again", () => { blog.forgetSite(); siteAnswer = null; });
