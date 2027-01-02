// Signals: what happens on the site and in the app, counted. The shapes are in services/DATA.md, section 2.
//
// Table flexmywork-signals, keys `pk` and `sk`, rows delete themselves (`expiresAt`):
//   DAY#<date>    <kind>#<value>   n           counts, for every visit, about nobody. Kept 400 days
//   V#<vid>       <time>#<4 hex>               one step of a journey. Only after Allow. Kept 90 days
//   V#<vid>       ABOUT                        that browser in short, and the email it was linked to
//   CAP#<date>    values           n           how many different values the day has (kept two days)
//
// What a visitor sends is never trusted: a page must look like a path, an action must be on the list
// below, an id must look like one of ours. The network address, the browser's name (user agent) and the
// address of the page before are never stored and never logged. The first two are read, to hold back one
// noisy visitor and to leave out robots, and forgotten when the call ends or the function sleeps.
//
// Shared by the public API and the app API, so it imports nothing but the AWS library.
import { DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { createHash, randomBytes } from "node:crypto";

export const SIGNALS_TABLE = process.env.SIGNALS_TABLE || "flexmywork-signals";
const PEOPLE_TABLE = process.env.PEOPLE_TABLE || "flexmywork-newsletter";
const DAY = 86400;
export const LIMITS = {
  events: 20,             // in one call
  values: 400,            // different counted values a day; past that they go to <kind>#other
  perVisitor: 300,        // steps of one journey kept a day
  perAddress: 2000,       // events a day from one network address, counted in memory only
  visitors: 5,            // browsers linked to one person
  countDays: 400, journeyDays: 90,
  removeMs: 7000,         // one call to forget a visitor
};

// Every action that may be counted, with the words a person sees for it. Anything else is dropped.
export const ACTION_LABELS = {
  // the site: things done
  join: "Joined the list", contact: "Sent the contact form", idea: "Sent an idea", note: "Pinned a note", score: "Saved a score", vote: "Voted on the roadmap",
  // the site: buttons and links
  join_open: "Pressed Join", open_app: "Opened the app", open_guest: "Looked around as a guest", idea_open: "Opened the idea form", share: "Pressed Share", share_linkedin: "Shared on LinkedIn", share_x: "Shared on X", share_whatsapp: "Shared on WhatsApp",
  share_telegram: "Shared on Telegram", share_reddit: "Shared on Reddit", share_facebook: "Shared on Facebook", share_email: "Shared by email", share_copy: "Copied the link",
  film_play: "Watched the film", film_pause: "Paused the film", game_start: "Started the game", video_play: "Played a video",
  blog_open: "Opened a post", blog_end: "Read a post to the end", card_open: "Opened a roadmap card", ad_click: "Pressed our own banner", rss: "Opened the feed",
  out_github: "Went to GitHub", out_link: "Went to another site", email_link: "Pressed an email address", app_open: "Went to the app",
  // the app: things done, never what they were done to
  signed_in: "Signed in", entry_added: "Wrote an entry", entry_edited: "Edited an entry", voice_used: "Spoke an entry", company_saved: "Saved a company", project_saved: "Saved a project",
  skill_saved: "Saved a skill", job_saved: "Saved a job", resume_imported: "Imported a resume", resume_created: "Made a resume", resume_printed: "Printed a resume",
  website_published: "Published their page", doc_saved: "Saved a document", file_uploaded: "Uploaded a file", search_used: "Searched", ask_sent: "Asked their log", goal_saved: "Saved a goal",
  watch_saved: "Followed a company", prepare_opened: "Prepared for an interview", support_sent: "Wrote to support", data_exported: "Downloaded their data",
};
export const ACTIONS = Object.keys(ACTION_LABELS);

// Where a visit came from, as one of a fixed set of names (never the full address of the page before).
const SOURCES = { google: /(^|\.)google\./, bing: /(^|\.)bing\.com$/, duckduckgo: /duckduckgo\.com$/, instagram: /instagram\.com$/, youtube: /(youtube\.com|youtu\.be)$/, x: /(^|\.)(twitter|x)\.com$|^t\.co$/, linkedin: /(linkedin\.com|lnkd\.in)$/, facebook: /(facebook|fb)\.com$/, github: /github\.com$/, reddit: /reddit\.com$/, producthunt: /producthunt\.com$/, hackernews: /news\.ycombinator\.com$/, chatgpt: /(chatgpt\.com|openai\.com)$/, claude: /claude\.ai$/, perplexity: /perplexity\.ai$/, email: /^email$/ };
export function sourceName(from) {
  const host = String(from ?? "").toLowerCase().replace(/^https?:\/\//, "").split(/[/?#]/)[0].slice(0, 80);
  if (!host || /flexmywork\.com$/.test(host)) return "direct";
  return Object.keys(SOURCES).find((k) => host === k || SOURCES[k].test(host)) || "other";
}

// The kinds whose values come from a fixed list. They always have room; the rest share what is left of
// the day's 400, less one `other` for each of the six kinds that can overflow.
const FIXED = { visit: 1, from: Object.keys(SOURCES).length + 2, device: 3, hour: 24, action: ACTIONS.length };
const OPEN_KINDS = ["view", "enter", "exit", "step", "country", "region"];
export const OPEN_VALUES = LIMITS.values - Object.values(FIXED).reduce((a, b) => a + b, 0) - OPEN_KINDS.length;

// ---- Checks ----
const VID = /^[A-Za-z0-9_-]{22}$/, VISIT = /^[A-Za-z0-9_-]{8,22}$/, STEP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z#[0-9a-f]{4}$/;
export const validVid = (v) => typeof v === "string" && VID.test(v);
/** A page as a path of the site, or "". No query, no address, nothing a person typed. */
export function pageOf(v) {
  if (typeof v !== "string" || v.length > 80 || !/^\/[A-Za-z0-9/_.-]*$/.test(v) || v.includes("//") || v.includes("..")) return "";
  return v === "/" ? v : v.replace(/\/$/, "");
}
const BOT = /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|pagespeed|pingdom|uptime|monitor|scrap|preview|externalhit|embedly|curl\/|wget|python|java\/|go-http|okhttp|axios|node-fetch|libwww|phantom|puppeteer|playwright|selenium/i;
const header = (event, name) => { const h = event?.headers || {}; return String(h[name] ?? h[Object.keys(h).find((k) => k.toLowerCase() === name)] ?? ""); };
/** An obvious robot, by the name it gives itself. The name is read here and not kept. */
export const isBot = (event) => BOT.test(header(event, "user-agent"));

/**
 * Where the visitor is and on what kind of device, as CloudFront worked it out (its own headers).
 * When they are missing the country and region are "".
 */
export function whereOf(event) {
  const country = header(event, "cloudfront-viewer-country").toUpperCase();
  let region = header(event, "cloudfront-viewer-country-region-name");
  try { region = decodeURIComponent(region); } catch { /* as it came */ }
  region = region.replace(/\s+/g, " ").trim();
  const mobile = header(event, "cloudfront-is-mobile-viewer"), tablet = header(event, "cloudfront-is-tablet-viewer"), ua = header(event, "user-agent");
  const device = tablet === "true" ? "tablet" : mobile === "true" ? "phone" : mobile || tablet ? "computer"
    : !ua ? "" : /ipad|tablet|kindle|silk|android(?!.*mobile)/i.test(ua) ? "tablet" : /iphone|ipod|android|mobile/i.test(ua) ? "phone" : "computer";
  const known = /^[A-Z]{2}$/.test(country) && !["XX", "ZZ"].includes(country);
  return { country: known ? country : "", region: known && /^[\p{L}\p{M}0-9 .,'’()/-]{1,60}$/u.test(region) ? region.replace(/\//g, "-") : "", device };
}

// ---- One noisy visitor ----
// How much one network address sent today, in this function's memory and nowhere else: under a scrambled
// form made with a random secret that is gone when the function sleeps.
const salt = randomBytes(16), loud = new Map();
let loudDay = "";
export function tooLoud(event, n = 1) {
  const ip = header(event, "x-fmw-ip");
  if (!ip) return false;
  const day = today();
  if (day !== loudDay || loud.size > 20000) { loud.clear(); loudDay = day; }
  const key = createHash("sha256").update(salt).update(ip).digest("base64url").slice(0, 16);
  const sum = (loud.get(key) || 0) + n;
  loud.set(key, sum);
  return sum > LIMITS.perAddress;
}

const today = () => new Date().toISOString().slice(0, 10);
const expires = (days) => Math.floor(Date.now() / 1000) + days * DAY;
const failed = (err) => err?.name === "ConditionalCheckFailedException";
/** Runs an update; false when its condition said no. */
const update = async (db, TableName, Key, UpdateExpression, names, values, ConditionExpression) => {
  try {
    await db.send(new UpdateCommand({ TableName, Key, UpdateExpression, ConditionExpression, ExpressionAttributeNames: names, ExpressionAttributeValues: values }));
    return true;
  } catch (err) { if (failed(err)) return false; throw err; }
};

// ---- Counts ----
/** Adds up `pairs` ([kind, value] each) on today's row of counts. */
export async function count(db, pairs) {
  const day = today(), sums = new Map();
  for (const [kind, value] of pairs) if (value) { const k = `${kind}#${value}`; sums.set(k, (sums.get(k) || 0) + 1); }
  const add = (sk, n, exists) => update(db, SIGNALS_TABLE, { pk: `DAY#${day}`, sk }, "ADD #n :n SET #x = if_not_exists(#x, :x)", { "#n": "n", "#x": "expiresAt" }, { ":n": n, ":x": expires(LIMITS.countDays) }, exists ? "attribute_exists(#n)" : undefined);
  await Promise.all([...sums].map(async ([sk, n]) => {
    const kind = sk.slice(0, sk.indexOf("#"));
    if (kind in FIXED) return add(sk, n);
    if (await add(sk, n, true)) return;
    // a value not seen today: it gets a row of its own while there is room
    const room = await update(db, SIGNALS_TABLE, { pk: `CAP#${day}`, sk: "values" }, "ADD #n :one SET #x = :x", { "#n": "n", "#x": "expiresAt" }, { ":one": 1, ":max": OPEN_VALUES, ":x": expires(2) }, "attribute_not_exists(#n) OR #n < :max");
    return add(room ? sk : `${kind}#other`, n);
  }));
}
/** One visit: that it happened, from where, on what, and which page it began on. About nobody. */
export function countVisit(db, { from, page, where }) {
  return count(db, [["visit", "all"], ["from", sourceName(from)], ["country", where.country || "ZZ"], ["region", where.country && where.region ? `${where.country}/${where.region}` : ""],
    ["device", where.device], ["hour", new Date().toISOString().slice(11, 13)], ["enter", pageOf(page)]]);
}

// ---- A batch from the page or the app ----
const whole = (v, max) => (Number.isFinite(v) && v > 0 ? Math.min(max, Math.round(v)) : 0);
/** What may be used of what was sent; anything else in it is dropped. */
function eventOf(e) {
  if (!e || typeof e !== "object" || Array.isArray(e)) return null;
  const page = pageOf(e.page), ago = Number.isFinite(e.ago) && e.ago > 0 ? Math.min(3600, e.ago) : 0;   // parts of a second too: they keep the steps in order
  if (e.type === "view" && page) return { type: "view", page, before: pageOf(e.before), ago, secs: whole(e.secs, 14400), again: e.again === true };
  if (e.type === "action" && Object.hasOwn(ACTION_LABELS, e.name)) return { type: "action", name: e.name, page, ago };
  if (e.type === "exit" && page) return { type: "exit", page };
  if (e.type === "time" && typeof e.key === "string" && STEP.test(e.key) && whole(e.secs, 14400)) return { type: "time", key: e.key, secs: whole(e.secs, 14400) };
  return null;
}
/**
 * { events: [{ type: "view", page, before?, ago? }, { type: "action", name, page, ago? }, { type: "exit", page },
 *   { type: "time", key, secs }], consent?, vid?, visit?, first?, from? }
 * `again: true` on a view: it was counted before Allow was pressed, so now it only begins the journey.
 * `before` is the page this one was reached from, `ago` how many seconds ago it happened, `key` the answer
 * given for an earlier view, whose time on the page is now known. `first` marks the start of a visit.
 * Counts are for everyone; a journey is kept only with `consent: true` and a good `vid`.
 * Answers `{ keys }` (one per event, null where there is none), or null when the batch is not one.
 */
export async function takeBatch(db, body, { site = "web", where, counts = true }) {
  if (!Array.isArray(body.events) || !body.events.length || body.events.length > LIMITS.events) return null;
  const events = body.events.map(eventOf);
  if (counts) await count(db, events.flatMap((e) => !e || e.again ? [] : e.type === "view" ? [["view", e.page], ["step", e.before && e.before !== e.page ? `${e.before}>${e.page}` : ""]]
    : e.type === "action" ? [["action", e.name]] : e.type === "exit" ? [["exit", e.page]] : []));
  const keys = events.map(() => null);
  if (body.consent !== true || !validVid(body.vid)) return { keys };
  const pk = `V#${body.vid}`, steps = events.map((e, i) => [e, i]).filter(([e]) => e && e.type !== "exit");
  if (!steps.length || !(await about(db, pk, steps.length, body, where))) return { keys };
  const visit = typeof body.visit === "string" && VISIT.test(body.visit) ? body.visit : undefined;
  await Promise.all(steps.map(async ([e, i]) => {
    if (e.type === "time") return update(db, SIGNALS_TABLE, { pk, sk: e.key }, "SET #s = :s", { "#s": "secs" }, { ":s": e.secs }, "attribute_exists(pk)");
    const sk = `${new Date(Date.now() - Math.round(e.ago * 1000) + i).toISOString()}#${randomBytes(2).toString("hex")}`;
    await db.send(new PutCommand({ TableName: SIGNALS_TABLE, Item: { pk, sk, type: e.type, ...(e.page ? { page: e.page } : {}), ...(e.name ? { name: e.name } : {}), ...(e.secs ? { secs: e.secs } : {}), site, ...(visit ? { visit } : {}), expiresAt: expires(LIMITS.journeyDays) } }));
    if (e.type === "view") keys[i] = sk;
  }));
  return { keys };
}
// The browser in short. The same write holds back one that sends too much: `dayAt` and `dayN` are how
// many steps it had today. False when today is full.
async function about(db, pk, n, body, where) {
  const now = new Date().toISOString(), first = body.first === true;
  const names = { "#l": "lastAt", "#x": "expiresAt", "#f": "firstAt", "#d": "dayAt", "#n": "dayN" }, values = { ":t": now, ":x": expires(LIMITS.journeyDays), ":d": now.slice(0, 10), ":k": n };
  let set = "SET #l = :t, #x = :x, #f = if_not_exists(#f, :t)";
  if (first) { names["#from"] = "from"; values[":from"] = sourceName(body.from); set += ", #from = if_not_exists(#from, :from)"; names["#v"] = "visits"; values[":one"] = 1; }
  for (const k of ["country", "region", "device"]) if (where?.[k]) { names[`#${k}`] = k; values[`:${k}`] = where[k]; set += `, #${k} = :${k}`; }
  const key = { pk, sk: "ABOUT" };
  return await update(db, SIGNALS_TABLE, key, `${set} ADD #n :k${first ? ", #v :one" : ""}`, names, { ...values, ":max": LIMITS.perVisitor }, "#d = :d AND #n < :max")
    || await update(db, SIGNALS_TABLE, key, `${set}, #d = :d, #n = :k${first ? " ADD #v :one" : ""}`, names, values, "attribute_not_exists(#d) OR #d <> :d");
}

// ---- Linking a browser to a person, and forgetting it ----
/** Writes the email on the browser's own row. The caller has already put the id on the person's row. */
export const nameVisitor = (db, vid, email) => update(db, SIGNALS_TABLE, { pk: `V#${vid}`, sk: "ABOUT" }, "SET #e = :e, #f = if_not_exists(#f, :t), #x = if_not_exists(#x, :x)",
  { "#e": "email", "#f": "firstAt", "#x": "expiresAt" }, { ":e": email, ":t": new Date().toISOString(), ":x": expires(LIMITS.journeyDays) });
/** Adds the id to `visitors` on the person's row (at most five), when that row is there. */
export const addVisitor = (db, email, vid) => update(db, PEOPLE_TABLE, { email }, "ADD #v :set", { "#v": "visitors" }, { ":set": new Set([vid]), ":vid": vid, ":max": LIMITS.visitors },
  "attribute_exists(email) AND (attribute_not_exists(#v) OR contains(#v, :vid) OR size(#v) < :max)");
export const dropVisitor = (db, email, vid) => update(db, PEOPLE_TABLE, { email }, "DELETE #v :set", { "#v": "visitors" }, { ":set": new Set([vid]) }, "attribute_exists(email)");
/** The name of the site and the page the first visit we know of began with. */
export async function firstVisit(db, vid) {
  const [a, q] = await Promise.all([
    db.send(new GetCommand({ TableName: SIGNALS_TABLE, Key: { pk: `V#${vid}`, sk: "ABOUT" } })),
    db.send(new QueryCommand({ TableName: SIGNALS_TABLE, KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": `V#${vid}` }, ScanIndexForward: true, Limit: 1 })),
  ]);
  return { from: a.Item?.from || "", page: q.Items?.[0]?.page || "" };   // steps sort before ABOUT
}
/** Deletes every row of one browser. `email` is who it was linked to, if anyone; `done` is false when time ran out. */
export async function forgetVisitor(db, vid, until = Date.now() + LIMITS.removeMs) {
  const pk = `V#${vid}`;
  const email = (await db.send(new GetCommand({ TableName: SIGNALS_TABLE, Key: { pk, sk: "ABOUT" } }))).Item?.email;
  for (;;) {
    const { Items = [] } = await db.send(new QueryCommand({ TableName: SIGNALS_TABLE, KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": pk }, ProjectionExpression: "sk", Limit: 100 }));
    if (!Items.length) return { done: true, email };
    // steps sort before ABOUT, so the row that says whose they were goes last
    for (let i = 0; i < Items.length; i += 25) await Promise.all(Items.slice(i, i + 25).map(({ sk }) => db.send(new DeleteCommand({ TableName: SIGNALS_TABLE, Key: { pk, sk } }))));
    if (Date.now() > until) return { done: false, email };
  }
}
