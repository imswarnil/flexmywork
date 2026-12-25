// Blog posts from the console, checked without AWS or GitHub.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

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
  asked.push({ url, init }); return { status: github };
});

const blog = await import("../src/blog.mjs");
const { makeHandler } = await import("../src/handler.mjs");
const read = (res) => ({ status: res.statusCode, ...JSON.parse(res.body) });
const post = (extra = {}) => ({ title: "How a work log helps", description: "A short note on why writing down what you did each day pays back later.", tag: "Notes", date: "2027-01-05", cover: "", coverAlt: "", body: "## Why\n\nBecause memory fades.\n\n![a desk](https://flexmywork.com/media/2027/01/desk-ab12cd.png)", status: "draft", ...extra });
const write = async (extra) => read(await blog.postWrite(post(extra)));

test("the blog routes need a token like every other", async () => {
  const handler = makeHandler({ jwks: [] });
  for (const [method, path] of [["GET", "/api/posts"], ["POST", "/api/post"], ["POST", "/api/post-read"], ["POST", "/api/post-remove"], ["POST", "/api/site-rebuild"]])
    assert.equal((await handler({ requestContext: { http: { method } }, headers: {}, rawPath: path, body: "{}" })).statusCode, 401);
});

test("a post is checked before it is kept", async () => {
  assert.equal((await write({ title: "Hi" })).status, 400);
  assert.equal((await write({ title: "x".repeat(91) })).status, 400);
  assert.match((await write({ description: "Too short." })).error, /60 to 165/);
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
  assert.deepEqual([none.status, none.error], [422, "Published posts appear on the site by themselves within half an hour."]);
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
