// Blog posts written in the admin console. The token and group are checked in handler.mjs before any
// of these run. One row per post, `#post#<slug>`, in the table the rest of the console uses, plus one
// row, `#posts`: the addresses of the published posts (the public API reads these, it cannot list the
// table), a `version` that changes whenever what is published changes, and when a rebuild was last asked for.
// The site is static: a published post appears when the site is next built (.github/workflows/deploy-web.yml).
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand, GetCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { esc } from "../../api/src/emails/layout.mjs";

const TABLE = process.env.TABLE_NAME || "flexmywork-newsletter";
const REPO = "imswarnil/flexmywork", WORKFLOW = "deploy-web.yml";
const MAX_POST = 60 * 1024;
const SLUG_RE = /^[a-z0-9-]{3,80}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MEDIA_RE = /^https:\/\/flexmywork\.com\/media\/[A-Za-z0-9][A-Za-z0-9/_.-]*$/;
const RESERVED = ["index"];   // /blog/index is the list of posts
const NO_TOKEN = "Published posts appear on the site by themselves within half an hour.";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
const bad = (error) => json(400, { ok: false, error });
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const media = (url) => MEDIA_RE.test(url) && !url.includes("..");
const key = (slug) => `#post#${slug}`;
const row = async (k) => (await db.send(new GetCommand({ TableName: TABLE, Key: { email: k } }))).Item;
const slugFrom = (title) => title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
const shape = (p) => ({ slug: p.email.slice(6), title: p.title, description: p.description, tag: p.tag, status: p.status, date: p.date, cover: p.cover || "", coverAlt: p.coverAlt || "", body: p.body || "" });

async function rows() {
  const items = [];
  let start;
  do {
    const page = await db.send(new ScanCommand({ TableName: TABLE, FilterExpression: "begins_with(email, :p)", ExpressionAttributeValues: { ":p": "#post#" }, ProjectionExpression: "email, title, description, tag, #s, #d, updatedAt, cover", ExpressionAttributeNames: { "#s": "status", "#d": "date" }, ExclusiveStartKey: start }));
    items.push(...(page.Items || []));
    start = page.LastEvaluatedKey;
  } while (start);
  return items;
}
// what is published changed: note which posts are out, and move the version so the site gets rebuilt
async function published() {
  const slugs = (await rows()).filter((p) => p.status === "published").map((p) => p.email.slice(6)).sort();
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#posts" }, UpdateExpression: "SET slugs = :s, version = :v", ExpressionAttributeValues: { ":s": slugs, ":v": Date.now().toString(36) } }));
}

// Friendly checks on what was typed, code left aside. Pictures must be ours; a link must be a web address,
// an email or a place on the site; no HTML, so the preview and the site show the same thing.
// The site's build renders the Markdown as it does a file post: these checks are what keeps markup out.
function bodyProblem(body) {
  const text = body.replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1[^\n]*$/gm, "").replace(/`[^`\n]+`/g, "");
  for (const m of text.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]*)/g)) if (!media(m[1])) return "Pictures in a post must be uploaded here first (flexmywork.com/media/).";
  for (const m of text.matchAll(/\]\(\s*<?([^)\s>]*)/g)) if (!/^(https:\/\/|mailto:|\/(?!\/)|#)/i.test(m[1])) return "Links must start with https://, mailto:, / or #.";
  if (/^ {0,3}\[[^\]]+\]:/m.test(text)) return "Write links as [words](address).";
  if (/<[a-zA-Z\/!?]/.test(text)) return "Write the post in Markdown, without HTML tags. Put code between backticks.";
  return "";
}

export const postRows = async () => (await rows()).map((p) => ({ slug: p.email.slice(6), title: p.title, description: p.description, tag: p.tag, status: p.status, date: p.date, updatedAt: p.updatedAt, cover: p.cover || "" }))
  .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.updatedAt).localeCompare(String(a.updatedAt)));

// ---- Posts that are files in the repository ----
// The site lists every post it was built with at one fixed address. It is read from here, not from the
// page, because the site sends no header that lets another address read it. Kept for five minutes.
// `null` means the site could not be read; the console then shows its own posts alone.
const SITE_POSTS = "https://flexmywork.com/blog/posts.json", SITE_KEEP_MS = 5 * 60000, MAX_SITE_POSTS = 300;
let site = { at: 0, posts: null };
export const forgetSite = () => { site = { at: 0, posts: null }; };   // for tests
async function sitePosts() {
  if (site.posts && Date.now() - site.at < SITE_KEEP_MS) return site.posts;
  try {
    const res = await fetch(SITE_POSTS, { signal: AbortSignal.timeout(4000), headers: { accept: "application/json", "user-agent": "flexmywork-admin" } });
    const data = res.ok ? await res.json() : null;
    if (data?.ok !== true || !Array.isArray(data.posts)) throw new Error("not a list");
    const posts = data.posts.filter((p) => SLUG_RE.test(p?.slug || "")).slice(0, MAX_SITE_POSTS).map((p) => ({
      slug: p.slug, title: clean(p.title, 200), description: clean(p.description, 400), tag: clean(p.tag, 30), date: DATE_RE.test(p.date || "") ? p.date : "",
      cover: typeof p.cover === "string" && /^(\/(?!\/)|https:\/\/)[^\s"<>]*$/.test(p.cover) ? p.cover.slice(0, 300) : "", coverAlt: clean(p.coverAlt, 160),
      from: p.from === "file" ? "file" : "console", body: p.from === "file" ? String(p.body ?? "").slice(0, MAX_POST) : "",
    }));
    site = { at: Date.now(), posts };
    return posts;
  } catch (err) { console.error("site posts error", err?.name || "error"); return null; }
}

/** `site: true` adds the posts the live site shows (`sitePosts`), without their text. */
export async function postList({ site: withSite = false } = {}) {
  const [posts, meta, live] = await Promise.all([postRows(), row("#posts"), withSite ? sitePosts() : undefined]);
  return json(200, { ok: true, posts, rebuild: { ready: !!process.env.GITHUB_DISPATCH_TOKEN, lastAt: meta?.rebuildAt || null },
    ...(withSite ? { sitePosts: live && live.map(({ body, ...p }) => p) } : {}) });
}

// `file: true` reads a post that is a file in the repository, as the live site shows it, to copy it in.
export async function postRead(body) {
  if (!SLUG_RE.test(body.slug || "")) return bad("Unknown post.");
  if (body.file === true) {
    const hit = ((await sitePosts()) || []).find((p) => p.slug === body.slug && p.from === "file");
    return hit ? json(200, { ok: true, post: { ...hit, status: "draft" } }) : bad("Unknown post.");
  }
  const have = await row(key(body.slug));
  if (!have) return bad("Unknown post.");
  return json(200, { ok: true, post: shape(have) });
}

// `slug` names the post: one that exists is changed, a new one is made. Without it the address comes
// from the title. `from` (optional) is the address a draft had before, to give it a new one.
export async function postWrite(body) {
  const title = clean(body.title, 200), description = clean(body.description, 400), tag = clean(body.tag, 30) || "Notes";
  if (title.length < 3 || title.length > 90) return bad("The title needs 3 to 90 characters.");
  if (description.length < 60 || description.length > 165) return bad(`The description needs 60 to 165 characters. It has ${description.length}.`);
  const date = body.date ? String(body.date) : new Date().toISOString().slice(0, 10);
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) return bad("The date must look like 2027-01-31.");
  if (!["draft", "published"].includes(body.status)) return bad("A post is a draft or published.");
  const cover = String(body.cover || "").trim(), coverAlt = cover ? clean(body.coverAlt, 160) : "";
  if (cover && !media(cover)) return bad("The cover must be a picture uploaded here (flexmywork.com/media/).");
  if (cover && coverAlt.length < 5) return bad("Describe the cover picture in a few words, for people who cannot see it.");
  const text = String(body.body ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
  if (Buffer.byteLength(text) > MAX_POST) return bad("The post is too long (60 KB at most).");
  if (body.status === "published" && text.length < 20) return bad("Write the post before publishing it.");
  const problem = bodyProblem(text);
  if (problem) return bad(problem);

  const given = body.slug !== undefined && body.slug !== "";
  const slug = given ? String(body.slug) : slugFrom(title);
  if (!SLUG_RE.test(slug) || RESERVED.includes(slug)) return bad(given ? "The address may use a to z, 0 to 9 and dashes, 3 to 80 characters." : "Give the post an address: the title has no letters to make one from.");
  const from = body.from && body.from !== slug ? String(body.from) : "";
  const [have, old] = await Promise.all([row(key(slug)), from && SLUG_RE.test(from) ? row(key(from)) : undefined]);
  if (from && !old) return bad("Unknown post.");
  if (old?.status === "published") return bad("The address of a published post cannot change.");
  if (have && (from || !given)) return bad("Another post already has that address.");

  const now = new Date().toISOString();
  const out = await db.send(new UpdateCommand({
    TableName: TABLE, Key: { email: key(slug) }, ReturnValues: "ALL_NEW",
    UpdateExpression: "SET title = :ti, description = :de, tag = :ta, #d = :da, #s = :st, cover = :co, coverAlt = :ca, body = :bo, updatedAt = :t, createdAt = if_not_exists(createdAt, :c)",
    ExpressionAttributeNames: { "#d": "date", "#s": "status" },
    ExpressionAttributeValues: { ":ti": title, ":de": description, ":ta": tag, ":da": date, ":st": body.status, ":co": cover, ":ca": coverAlt, ":bo": text, ":t": now, ":c": old?.createdAt || now },
  }));
  if (old) await db.send(new DeleteCommand({ TableName: TABLE, Key: { email: key(from) } }));
  if (body.status === "published" || have?.status === "published") await published();
  return json(200, { ok: true, post: shape(out.Attributes) });
}

export async function postRemove(body) {
  const have = SLUG_RE.test(body.slug || "") && await row(key(body.slug));
  if (!have) return bad("Unknown post.");
  await db.send(new DeleteCommand({ TableName: TABLE, Key: { email: key(body.slug) } }));
  if (have.status === "published") await published();
  return json(200, { ok: true });
}

// ---- Preview ----
// A page for a locked frame in the console. Everything typed is escaped before any markup is added, the
// page allows no scripts, and only our own pictures load. The site's own Markdown reader is fuller
// (tables, footnotes); this shows the shape of the post, not every detail.
const inline = (s) => {
  const code = [];
  return esc(s).replace(/`([^`]+)`/g, (_, c) => `\u0000${code.push(c) - 1}\u0000`)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => media(src) ? `<img src="${src}" alt="${alt}" loading="lazy" />` : alt)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, words, url) => `<a href="${/^(https:\/\/|mailto:)/i.test(url) ? url : "#"}" target="_blank" rel="noopener noreferrer">${words}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${code[i]}</code>`);
};
export function mdPage(text) {
  const out = [];
  let list = "", para = [], quote = [], fence = null;
  const flush = () => {
    // a picture alone in its paragraph, with an optional line in *italics* under it as the caption
    const pic = para.length && para.length < 3 && para[0].trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/), cap = para.length === 2 ? para[1].trim().match(/^\*([^*]+)\*$/) : null;
    if (pic && media(pic[2]) && (para.length === 1 || cap)) { out.push(`<figure><img src="${pic[2]}" alt="${esc(pic[1])}" loading="lazy" />${cap ? `<figcaption>${esc(cap[1])}</figcaption>` : ""}</figure>`); para = []; }
    if (para.length) { out.push(`<p>${para.map(inline).join(" ")}</p>`); para = []; }
    if (quote.length) { out.push(`<blockquote><p>${quote.map(inline).join(" ")}</p></blockquote>`); quote = []; }
    if (list) { out.push(`</${list}>`); list = ""; }
  };
  for (const raw of String(text ?? "").replace(/\u0000/g, "").split("\n")) {
    const line = raw.trimEnd();
    let m;
    if (fence) { if (/^\s*```/.test(line)) { out.push(`<pre><code>${esc(fence.join("\n"))}</code></pre>`); fence = null; } else fence.push(raw); }
    else if (/^\s*```/.test(line)) { flush(); fence = []; }
    else if (!line.trim()) flush();
    else if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { flush(); const h = Math.max(2, m[1].length); out.push(`<h${h}>${inline(m[2])}</h${h}>`); }
    else if (/^(-{3,}|\*{3,})$/.test(line.trim())) { flush(); out.push("<hr />"); }
    else if ((m = line.match(/^>\s?(.*)$/))) { if (para.length || list) flush(); quote.push(m[1]); }
    else if ((m = line.match(/^\s*(\d+\.|[-*])\s+(.*)$/))) {
      const kind = /\d/.test(m[1]) ? "ol" : "ul";
      if (para.length || quote.length || (list && list !== kind)) flush();
      if (!list) { list = kind; out.push(`<${kind}>`); }
      out.push(`<li>${inline(m[2])}</li>`);
    } else { if (list || quote.length) flush(); para.push(line); }
  }
  if (fence) out.push(`<pre><code>${esc(fence.join("\n"))}</code></pre>`);
  flush();
  return out.join("\n");
}
const CSS = "body{margin:0;background:#f6f4ee;color:#4a4e57;font:17px/1.65 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}main{max-width:42rem;margin:0 auto;padding:2rem 1.25rem 4rem}h1,h2,h3,h4,strong{color:#14161a}h1{font-size:2.2rem;line-height:1.08;letter-spacing:-.03em;margin:0 0 1.2rem}h2{font-size:1.5rem;line-height:1.2;margin:2.2rem 0 0}h3,h4{font-size:1.15rem;margin:1.6rem 0 0}p,ul,ol,blockquote,pre{margin:1rem 0 0}img{display:block;max-width:100%;height:auto;border-radius:14px;margin:.5rem 0}.cover{width:100%;aspect-ratio:16/9;object-fit:cover;margin:0 0 1.5rem}a{color:#14161a;font-weight:600}blockquote{border-left:3px solid #ff5a1f;padding-left:1rem}blockquote p{margin:0}code{font:.9em ui-monospace,Menlo,Consolas,monospace;background:#fff;border:1px solid #dedad0;border-radius:6px;padding:.1em .35em}pre{background:#14161a;color:#f6f4ee;border-radius:14px;padding:1rem;overflow:auto}pre code{background:none;border:0;padding:0;color:inherit}hr{border:0;border-top:1px solid #dedad0;margin:2rem 0}figure{margin:1.5rem 0 0}figcaption{margin-top:.4rem;font-size:.9rem;color:#6b6f78;text-align:center}";
export async function postPreview(body) {
  const text = String(body.body ?? "");
  if (Buffer.byteLength(text) > MAX_POST) return bad("The post is too long (60 KB at most).");
  const cover = String(body.cover || "").trim();
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https://flexmywork.com; style-src 'unsafe-inline'" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Preview</title><style>${CSS}</style></head><body><main>`
    + (media(cover) ? `<img class="cover" src="${cover}" alt="${esc(clean(body.coverAlt, 160))}" />` : "")
    + `<h1>${esc(clean(body.title, 90)) || "Untitled"}</h1>\n${mdPage(text)}</main></body></html>`;
  return json(200, { ok: true, html });
}

// ---- Rebuild the site now ----
// Asks GitHub to run the site's deploy workflow, when a token for that is kept in this function's
// settings (scripts/set-github-token.sh). Without one the workflow's own half-hourly check does it.
// The token is never logged or returned.
export async function siteRebuild() {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return json(422, { ok: false, error: NO_TOKEN });
  const meta = await row("#posts");
  if (meta?.rebuildAt && Date.now() - new Date(meta.rebuildAt).getTime() < 60000) return bad("A rebuild was asked for a moment ago. It takes a few minutes.");
  let status = 0;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
      method: "POST", signal: AbortSignal.timeout(10000),
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "flexmywork-admin", "content-type": "application/json" },
      body: JSON.stringify({ ref: "main", inputs: { environment: "production" } }),
    });
    status = res.status;
  } catch (err) { console.error("rebuild error", err?.name || "error"); }
  if (status < 200 || status > 299) {
    console.error("rebuild refused", status);
    return bad(status === 401 || status === 403 || status === 404 ? "GitHub refused the token. Save a new one with scripts/set-github-token.sh." : "GitHub did not answer. Try again in a minute.");
  }
  const at = new Date().toISOString();
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#posts" }, UpdateExpression: "SET rebuildAt = :t", ExpressionAttributeValues: { ":t": at } }));
  return json(200, { ok: true, rebuild: { ready: true, lastAt: at } });
}
