// Blog posts written in the admin console. The token and group are checked in handler.mjs before any
// of these run. One row per post, `#post#<slug>`, in the table the rest of the console uses, plus one
// row, `#posts`: the addresses of the published posts (the public API reads these, it cannot list the
// table), a `version` that changes whenever what is published changes, and when a rebuild was last asked for.
// The site is static: a published post appears when the site is next built (.github/workflows/deploy-web.yml).
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand, GetCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { esc } from "../../api/src/emails/layout.mjs";
import { fenced, videoOf, columnsOf, pick, LINE_LINK, COLOURS, ALIGNS, SPACES } from "../../api/src/emails/md.mjs";
import { storePicture, PICTURE_TYPES } from "./manage.mjs";

const TABLE = process.env.TABLE_NAME || "flexmywork-newsletter";
const REPO = "imswarnil/flexmywork", WORKFLOW = "deploy-web.yml";
const MAX_POST = 60 * 1024;
const SLUG_RE = /^[a-z0-9-]{3,80}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MEDIA_RE = /^https:\/\/flexmywork\.com\/media\/[A-Za-z0-9][A-Za-z0-9/_.-]*$/;
const RESERVED = ["index"];   // /blog/index is the list of posts
const NOTE = "Published posts appear on the site by themselves, usually within 40 minutes.";
// The site looks for changed posts by itself at these minutes of each hour (the schedule in deploy-web.yml),
// and a build takes a few minutes. GitHub may start a run late, so this is what we expect, not a promise.
const CHECK_MINUTES = [7, 37], BUILD_MINUTES = 8;
export function rebuildInfo(lastAt, now = Date.now()) {
  const hour = Math.floor(now / 3600000) * 3600000, next = [...CHECK_MINUTES, CHECK_MINUTES[0] + 60].map((m) => hour + m * 60000).find((t) => t > now);
  return { ready: !!process.env.GITHUB_DISPATCH_TOKEN, auto: true, everyMinutes: 30, nextAt: new Date(next).toISOString(), expectedBy: new Date(next + BUILD_MINUTES * 60000).toISOString(), lastAt: lastAt || null, note: NOTE };
}

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
const bad = (error) => json(400, { ok: false, error });
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const media = (url) => MEDIA_RE.test(url) && !url.includes("..");
const picture = (url) => media(String(url).replace(/#(wide|full)$/, ""));   // a picture in the text may ask to be shown wide, or across the page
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
  for (const m of text.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]*)/g)) if (!picture(m[1])) return "Pictures in a post must be uploaded here first (flexmywork.com/media/).";
  for (const m of text.matchAll(/\]\(\s*<?([^)\s>]*)/g)) if (!/^(https:\/\/|mailto:|\/(?!\/)|#)/i.test(m[1])) return "Links must start with https://, mailto:, / or #.";
  if (/^ {0,3}\[[^\]]+\]:/m.test(text)) return "Write links as [words](address).";
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) { const f = fenced(lines, i); if (!f) continue; if (f.name === "video" && !videoOf(f.lines)) return "A video needs a YouTube address on its first line."; i = f.next - 1; }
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

/** The posts the live site was built with, or null when it could not be read. For the overview's "the file still wins". */
export const siteRows = () => sitePosts();
// { slug } says whether the live site shows that post yet, read from the site's own list. `fresh: true`
// reads the site again now, for the button pressed after a rebuild. `known: false` means the site did not answer.
export async function postLive(body) {
  if (!SLUG_RE.test(body.slug || "")) return bad("Unknown post.");
  if (body.fresh === true) forgetSite();
  const posts = await sitePosts();
  if (!posts) return json(200, { ok: true, known: false, live: false, url: `${SITE}/blog/${body.slug}` });
  const hit = posts.find((p) => p.slug === body.slug);
  return json(200, { ok: true, known: true, live: !!hit, from: hit ? hit.from : null, title: hit ? hit.title : null, url: `${SITE}/blog/${body.slug}` });
}

/** `site: true` adds the posts the live site shows (`sitePosts`), without their text. */
export async function postList({ site: withSite = false } = {}) {
  const [posts, meta, live] = await Promise.all([postRows(), row("#posts"), withSite ? sitePosts() : undefined]);
  return json(200, { ok: true, posts, rebuild: rebuildInfo(meta?.rebuildAt),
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

// ---- Moving a file post into the console ----
// One action: the post that is a Markdown file in the repository becomes a row here, with the same address,
// title, description, tag, date, cover and words. Pictures in it that live on the site (not yet in the
// picture library) are copied into the library and their links rewritten. Nothing is read from anywhere
// but our own site. The file still wins when the site is built, until it is deleted from the repository.
const SITE = "https://flexmywork.com", MAX_COPIES = 24, MAX_PICTURE = 3 * 1024 * 1024;
export const fileOf = (slug) => `apps/web/src/content/blog/${slug}.md`;
const onSite = (src) => { try { const u = new URL(src, SITE + "/"); return u.origin === SITE && !/^\/\//.test(src) && !u.pathname.includes("..") ? u : null; } catch { return null; } };
async function copyPicture(src) {
  const u = onSite(src);
  if (!u) return null;
  if (media(SITE + u.pathname)) return SITE + u.pathname;   // already in the library
  try {
    const res = await fetch(SITE + u.pathname, { redirect: "error", signal: AbortSignal.timeout(8000), headers: { "user-agent": "flexmywork-admin" } });
    const type = String(res.headers?.get?.("content-type") || "").split(";")[0].trim();
    if (!res.ok || !PICTURE_TYPES[type]) return null;
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length < 50 || data.length > MAX_PICTURE) return null;
    return await storePicture({ name: u.pathname.split("/").pop(), type, data });
  } catch (err) { console.error("picture copy error", err?.name || "error"); return null; }
}
/** { slug } moves one file post in. Answers the post as kept, how many pictures were copied, and what still needs a look. */
export async function postImport(body) {
  if (!SLUG_RE.test(body.slug || "") || RESERVED.includes(body.slug)) return bad("Unknown post.");
  const hit = ((await sitePosts()) || []).find((p) => p.slug === body.slug && p.from === "file");
  if (!hit) return bad("That post is not a file on the live site. Refresh the page and try again.");
  if (await row(key(hit.slug))) return bad("The console already has a post with that address.");

  // every picture in the words, outside code: copied once each, then its link rewritten
  const copies = new Map(), notes = [];
  let text = String(hit.body ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
  const PICS = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
  const code = [], hide = (t) => t.replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1[^\n]*$/gm, (c) => `\u0000${code.push(c) - 1}\u0000`);
  text = hide(text);
  for (const m of text.matchAll(PICS)) if (!copies.has(m[2]) && copies.size < MAX_COPIES) copies.set(m[2], null);
  const coverSrc = hit.cover || "";
  if (coverSrc && !copies.has(coverSrc)) copies.set(coverSrc, null);
  await Promise.all([...copies.keys()].map(async (src) => copies.set(src, await copyPicture(src))));
  let copied = 0, lost = 0;
  for (const [src, url] of copies) if (url && url !== src) copied += 1;
  text = text.replace(PICS, (all, alt, src) => { const url = copies.get(src); if (url) return `![${alt}](${url})`; lost += 1; return /^https:\/\//.test(src) ? `[${alt || "picture"}](${src})` : alt; })
    .replace(/\u0000(\d+)\u0000/g, (_, i) => code[i]);
  if (lost) notes.push(lost === 1 ? "One picture could not be copied into the library. It is left as its words: add it again from Pictures." : `${lost} pictures could not be copied into the library. They are left as their words: add them again from Pictures.`);
  let cover = coverSrc ? copies.get(coverSrc) || "" : "", coverAlt = cover ? clean(hit.coverAlt, 160) : "";
  if (coverSrc && !cover) notes.push("The cover could not be copied into the library, so the post has none. Choose it again under Post details.");
  if (cover && coverAlt.length < 5) { cover = ""; coverAlt = ""; notes.push("The cover had no words that describe it, so it was left off. Choose it again under Post details."); }

  // what the console would refuse on a save is said now, and the post is kept as a draft until it is put right
  const title = clean(hit.title, 200), description = clean(hit.description, 400), tag = clean(hit.tag, 30) || "Notes";
  const date = DATE_RE.test(hit.date) ? hit.date : new Date().toISOString().slice(0, 10);
  const problem = title.length < 7 || title.length > 57 ? "The title needs 7 to 57 characters." : description.length < 80 || description.length > 165 ? `The description needs 80 to 165 characters. It has ${description.length}.`
    : Buffer.byteLength(text) > MAX_POST ? "The post is too long (60 KB at most)." : bodyProblem(text);
  if (problem) notes.push("Before it can be saved again: " + problem);
  const status = notes.length ? "draft" : "published", now = new Date().toISOString();
  const out = await db.send(new UpdateCommand({
    TableName: TABLE, Key: { email: key(hit.slug) }, ReturnValues: "ALL_NEW", ConditionExpression: "attribute_not_exists(email)",
    UpdateExpression: "SET title = :ti, description = :de, tag = :ta, #d = :da, #s = :st, cover = :co, coverAlt = :ca, body = :bo, updatedAt = :t, createdAt = :t, movedFrom = :f",
    ExpressionAttributeNames: { "#d": "date", "#s": "status" },
    ExpressionAttributeValues: { ":ti": title.slice(0, 200), ":de": description, ":ta": tag, ":da": date, ":st": status, ":co": cover, ":ca": coverAlt, ":bo": text.slice(0, MAX_POST), ":t": now, ":f": fileOf(hit.slug) },
  }));
  if (status === "published") await published();
  return json(200, { ok: true, post: shape(out.Attributes), copied, notes, file: fileOf(hit.slug) });
}

// `slug` names the post: one that exists is changed, a new one is made. Without it the address comes
// from the title. `from` (optional) is the address a draft had before, to give it a new one.
export async function postWrite(body) {
  const title = clean(body.title, 200), description = clean(body.description, 400), tag = clean(body.tag, 30) || "Notes";
  // scripts/check-site.mjs lets a page title be 20 to 70 characters, and the site adds " · Flexmywork"
  if (body.status === "published" && (title.length < 7 || title.length > 57)) return bad("The title needs 7 to 57 characters before it can be published.");
  if (title.length < 3 || title.length > 90) return bad("The title needs 3 to 90 characters.");
  if (description.length < 80 || description.length > 165) return bad(`The description needs 80 to 165 characters. It has ${description.length}.`);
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
  return json(200, { ok: true, post: shape(out.Attributes), rebuild: rebuildInfo((await row("#posts"))?.rebuildAt) });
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
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => picture(src) ? `<img src="${src.replace(/#(wide|full)$/, "")}" alt="${alt}" loading="lazy" />` : alt)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, words, url) => `<a href="${/^(https:\/\/|mailto:)/i.test(url) ? url : "#"}" target="_blank" rel="noopener noreferrer">${words}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${code[i]}</code>`);
};
// A paragraph that is a block of its own: a picture (with the line under it as its caption), a gallery of
// two or three, a button, a link as a card, or a table. Written by the console's writer (infra/admin/js/markdown.js).
const PIC = /^!\[([^\]]*)\]\(([^)\s]+)\)$/, LINKED = /^\[(!\[[^\]]*\]\([^)\s]+\))\]\((https:\/\/[^)\s"'<>]+|\/(?!\/)[^)\s"'<>]*)\)$/, CAPTION = /^\*([^*]+)\*$/;
const BUTTON = /^\[\*\*([^\]*]+)\*\*\]\(((?:https:\/\/|\/(?!\/))[^)\s"'<>]*)\)$/, CARD = /^\[([^\]]+)\]\((https:\/\/[^)\s"'<>]+)\)$/;
const TROW = /^\|.*\|$/, TSEP = /^\|(\s*:?-{1,}:?\s*\|)+$/;
const cells = (line) => line.replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
function special(t) {
  const last = t[t.length - 1], cap = t.length > 1 && !PIC.test(last) ? last.match(CAPTION) : null, main = cap ? t.slice(0, -1) : t;
  const link = main.length === 1 ? main[0].match(LINKED) : null;   // a picture that is a link
  const pics = (link ? [link[1]] : main).map((l) => l.match(PIC)), under = cap ? `<figcaption>${esc(cap[1])}</figcaption>` : "";
  const img = (m) => `<img src="${m[2].replace(/#(wide|full)$/, "")}" alt="${esc(m[1])}" loading="lazy" />`;
  const size = pics[0]?.[2].match(/#(wide|full)$/)?.[1], out = (html) => (link ? `<a href="${/^https:/.test(link[2]) ? esc(link[2]) : "#"}" target="_blank" rel="noopener noreferrer">${html}</a>` : html);
  if (pics.every((m) => m && picture(m[2])) && pics.length <= 3) return pics.length === 1 ? `<figure${size ? ` class="fig-${size}"` : ""}>${out(img(pics[0]))}${under}</figure>` : `<figure class="gallery n${pics.length}"><div>${pics.map(img).join("")}</div>${under}</figure>`;
  let m;
  if (t.length === 1 && (m = t[0].match(BUTTON))) return `<p class="cta"><a class="btn" href="${/^https:/.test(m[2]) ? esc(m[2]) : "#"}" target="_blank" rel="noopener noreferrer">${esc(m[1])}</a></p>`;
  if (main.length === 1 && (m = main[0].match(CARD))) return `<a class="linkcard" href="${esc(m[2])}" target="_blank" rel="noopener noreferrer"><b>${esc(m[1])}</b>${cap ? `<span>${esc(cap[1])}</span>` : ""}<small>${esc(m[2].replace(/^https:\/\//, "").split(/[/?#]/)[0])}</small></a>`;
  if (t.length >= 2 && t.every((l) => TROW.test(l)) && TSEP.test(t[1])) {
    const n = cells(t[0]).length, row = (l, tag) => `<tr>${Array.from({ length: n }, (_, i) => `<${tag}>${inline(cells(l)[i] ?? "")}</${tag}>`).join("")}</tr>`;
    return `<table><thead>${row(t[0], "th")}</thead><tbody>${t.slice(2).map((l) => row(l, "td")).join("")}</tbody></table>`;
  }
  return "";
}
// The blocks with a start and an end (md.mjs reads them for emails). Colours and align are class names.
function container({ name, words, lines }) {
  const t = lines.map((l) => l.trim()).filter(Boolean), colour = (base) => ` is-${pick(words, COLOURS, base)}`, to = (base) => ` to-${pick(words, ALIGNS, base)}`;
  if (name === "space") return `<div class="space space-${pick(words, SPACES, "medium")}" aria-hidden="true"></div>`;
  if (name === "title") return t.length ? `<div class="title-band${colour("ink")}${to("left")}"><h2>${esc(t[0].replace(/^#{1,4}\s+/, ""))}</h2>${t.length > 1 ? `<p>${t.slice(1).map(esc).join("<br />")}</p>` : ""}</div>` : "";
  if (name === "video") {
    // Nothing is asked from YouTube until it is pressed: the site's script swaps the link for a player.
    const v = videoOf(lines);
    return v ? `<figure class="video" data-video="${v.id}" data-title="${esc(v.title)}"><a href="https://www.youtube-nocookie.com/embed/${v.id}" target="_blank" rel="noopener noreferrer">${v.cover && picture(v.cover.src) ? `<img src="${esc(v.cover.src)}" alt="${esc(v.cover.alt)}" loading="lazy" />` : ""}<span class="play" aria-hidden="true">&#9654;</span><span>${esc(v.title)}</span></a></figure>` : "";
  }
  if (name === "cols") return `<div class="cols">${columnsOf(lines).map((l) => `<div>${mdPage(l.join("\n"), true)}</div>`).join("")}</div>`;
  if (name === "card") return `<div class="card${colour("plain")}">${mdPage(lines.join("\n"), true)}</div>`;
  if (name === "button") {
    const m = t.length === 1 && t[0].replace(/^\[\*\*([^\]*]+)\*\*\]/, "[$1]").match(/^\[([^\]]+)\]\((https:\/\/[^)\s"'<>]+|\/(?!\/)[^)\s"'<>]*)\)$/);
    return m ? `<p class="cta${to("center")}"><a class="btn${colour("ink")}" href="${/^https:/.test(m[2]) ? esc(m[2]) : "#"}" target="_blank" rel="noopener noreferrer">${esc(m[1])}</a></p>` : "";
  }
  if (name === "social") { const links = t.map((l) => l.match(LINE_LINK)).filter(Boolean).slice(0, 8); return links.length ? `<p class="social${to("center")}">${links.map((m) => `<a href="${esc(m[2])}" target="_blank" rel="noopener noreferrer">${esc(m[1])}</a>`).join(" ")}</p>` : ""; }
  return "";
}
/** `nested`: the inside of a card or a column, where blocks do not start again. */
export function mdPage(text, nested = false) {
  const out = [];
  let list = "", para = [], quote = [], fence = null;
  const flush = () => {
    // a picture alone in its paragraph, with an optional line in *italics* under it as the caption
    const block = para.length ? special(para.map((l) => l.trim())) : "";
    if (block) { out.push(block); para = []; }
    if (para.length) { out.push(`<p>${para.map(inline).join(" ")}</p>`); para = []; }
    if (quote.length) {
      const tone = quote[0].match(/^\*\*(Note|Tip|Important):\*\*\s*(.*)$/);
      out.push(tone ? `<aside class="callout"><b>${tone[1]}</b><p>${[tone[2], ...quote.slice(1)].filter((l) => l.trim()).map(inline).join(" ")}</p></aside>` : `<blockquote><p>${quote.map(inline).join(" ")}</p></blockquote>`);
      quote = [];
    }
    if (list) { out.push(`</${list}>`); list = ""; }
  };
  const lines = String(text ?? "").replace(/\u0000/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], line = raw.trimEnd();
    let m;
    if (!nested && !fence && line.startsWith(":::")) {
      const f = fenced(lines, i), html = f && container(f);
      if (html) { flush(); out.push(html); i = f.next - 1; continue; }
    }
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
    } else if (list && /^\s{2,}\S/.test(line)) out.push(out.pop().replace(/<\/li>$/, () => ` ${inline(line.trim())}</li>`));   // a list line that goes on, set in, on the next line
    else { if (list || quote.length) flush(); para.push(line); }
  }
  if (fence) out.push(`<pre><code>${esc(fence.join("\n"))}</code></pre>`);
  flush();
  return out.join("\n");
}
const CSS = "body{margin:0;background:#f6f4ee;color:#4a4e57;font:17px/1.65 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}main{max-width:42rem;margin:0 auto;padding:2rem 1.25rem 4rem}h1,h2,h3,h4,strong{color:#14161a}h1{font-size:2.2rem;line-height:1.08;letter-spacing:-.03em;margin:0 0 1.2rem}h2{font-size:1.5rem;line-height:1.2;margin:2.2rem 0 0}h3,h4{font-size:1.15rem;margin:1.6rem 0 0}p,ul,ol,blockquote,pre{margin:1rem 0 0}img{display:block;max-width:100%;height:auto;border-radius:14px;margin:.5rem 0}.cover{width:100%;aspect-ratio:16/9;object-fit:cover;margin:0 0 1.5rem}a{color:#14161a;font-weight:600}blockquote{border-left:3px solid #ff5a1f;padding-left:1rem}blockquote p{margin:0}code{font:.9em ui-monospace,Menlo,Consolas,monospace;background:#fff;border:1px solid #dedad0;border-radius:6px;padding:.1em .35em}pre{background:#14161a;color:#f6f4ee;border-radius:14px;padding:1rem;overflow:auto}pre code{background:none;border:0;padding:0;color:inherit}hr{border:0;border-top:1px solid #dedad0;margin:2rem 0}figure{margin:1.5rem 0 0}figcaption{margin-top:.4rem;font-size:.9rem;color:#6b6f78;text-align:center}figure.fig-wide,figure.fig-full{margin-left:-1.25rem;margin-right:-1.25rem}figure.fig-wide img,figure.fig-full img{border-radius:0}.gallery div{display:grid;gap:.5rem;grid-template-columns:1fr 1fr}.gallery.n3 div{grid-template-columns:1fr 1fr 1fr}.gallery img{width:100%;height:100%;aspect-ratio:4/3;object-fit:cover;margin:0}.callout{margin:1.2rem 0 0;border-radius:14px;background:#fff3e6;padding:.9rem 1.1rem;color:#14161a}.callout b{font:700 .7rem ui-monospace,Menlo,monospace;letter-spacing:.16em;text-transform:uppercase;color:#ff5a1f}.callout p{margin:.25rem 0 0}.cta{text-align:center;margin-top:1.6rem}.cta a{display:inline-block;border-radius:99px;background:#14161a;color:#fff;padding:.8rem 1.7rem;text-decoration:none;font-weight:700}.linkcard{display:grid;gap:.2rem;margin:1.2rem 0 0;border:1px solid #dedad0;border-radius:14px;background:#fff;padding:.9rem 1.1rem;text-decoration:none}.linkcard b{color:#14161a}.linkcard span{font-weight:400;color:#4a4e57;font-size:.95rem}.linkcard small{font:.75rem ui-monospace,Menlo,monospace;color:#7b7f88}table{width:100%;border-collapse:collapse;margin:1.2rem 0 0;font-size:.95rem}th,td{border-bottom:1px solid #dedad0;padding:.5rem .6rem;text-align:left;vertical-align:top}th{color:#14161a;font-size:.85rem}"
  + ".is-ink{background:#14161a;color:#fff}.is-accent{background:#ff5a1f;color:#14161a}.is-teal{background:#1fa59c;color:#14161a}.is-sun{background:#f2b705;color:#14161a}.is-paper{background:#fff3e6;color:#14161a}.is-plain{background:#fff;color:#14161a;border:1px solid #dedad0}.to-left{text-align:left}.to-center{text-align:center}.to-right{text-align:right}"
  + ".cta .btn.is-accent,.cta .btn.is-teal,.cta .btn.is-sun,.cta .btn.is-paper,.cta .btn.is-plain{color:#14161a}.cta .btn.is-accent{background:#ff5a1f}.cta .btn.is-teal{background:#1fa59c}.cta .btn.is-sun{background:#f2b705}.cta .btn.is-paper{background:#fff3e6}.cta .btn.is-plain{background:#fff}.cta.to-left{text-align:left}.cta.to-right{text-align:right}"
  + ".title-band{border-radius:18px;padding:1.8rem 1.5rem;margin:1.5rem 0 0}.title-band h2{margin:0;color:inherit;font-size:1.9rem;letter-spacing:-.03em}.title-band p{margin:.4rem 0 0}.card{border-radius:14px;padding:.3rem 1.2rem 1.2rem;margin:1.4rem 0 0}.card.is-ink :is(h2,h3,h4,strong,a){color:#fff}.cols{display:grid;gap:1.4rem;grid-template-columns:1fr 1fr;margin:.6rem 0 0}@media(max-width:560px){.cols{grid-template-columns:1fr}}.space-small{height:12px}.space-medium{height:28px}.space-large{height:56px}.social a{margin:0 .5rem}"
  + ".video a{display:grid;gap:.6rem;border-radius:14px;overflow:hidden;background:#14161a;color:#fff;text-decoration:none;padding:1.2rem;text-align:center;justify-items:center}.video img{margin:0;width:100%}.video .play{display:grid;place-items:center;width:3.4rem;height:3.4rem;border-radius:99px;background:#ff5a1f;color:#14161a}";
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
// settings (scripts/set-github-token.sh). Without one the workflow's own half-hourly check does it, and we say when.
// The token is never logged or returned.
export async function siteRebuild() {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  const meta = await row("#posts");
  if (!token) return json(200, { ok: true, asked: false, rebuild: rebuildInfo(meta?.rebuildAt) });   // nothing to set up: the site's own check does it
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
  return json(200, { ok: true, asked: true, rebuild: rebuildInfo(at) });
}
