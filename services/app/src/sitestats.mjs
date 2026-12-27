// What is counted on a published page, by name, and how a day's counts are added up. Plain functions with no
// imports: the API counts with them (sitechat.mjs) and the app names the same things (components/website/visitors).
//
// Counts, about nobody. One row a day per page (DESK#<person> / DAY#<date>) holds numbers under names from the
// fixed lists below, the ids of that person's own published projects, and the names of skills on their page. It
// never holds a network address, an id of a visitor, the address they came from, a link, or a word they typed.

/** Where a visit came from: one of these, and never the address itself. */
export const SOURCES = {
  linkedin: /(^|\.)(linkedin\.com|lnkd\.in)$/, email: /(^|\.)(mail\.[a-z0-9.-]+|outlook\.(com|office\.com|office365\.com|live\.com))$/, google: /(^|\.)google\.[a-z.]{2,7}$/, search: /(^|\.)(bing\.com|duckduckgo\.com|ecosia\.org|yahoo\.com|brave\.com|kagi\.com)$/,
  github: /(^|\.)(github\.com|gitlab\.com)$/, x: /(^|\.)(x\.com|twitter\.com|t\.co)$/, chat: /(^|\.)(slack\.com|teams\.microsoft\.com|discord\.com|whatsapp\.com|telegram\.org|t\.me)$/,
  social: /(^|\.)(facebook\.com|fb\.com|instagram\.com|reddit\.com|threads\.net|bsky\.app|youtube\.com|youtu\.be)$/, assistant: /(^|\.)(chatgpt\.com|openai\.com|claude\.ai|perplexity\.ai|gemini\.google\.com)$/,
  hiring: /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|indeed\.com|naukri\.com|wellfound\.com|glassdoor\.[a-z.]{2,6}|smartrecruiters\.com|myworkdayjobs\.com)$/,
};
export function sourceOf(from) {
  const host = typeof from === "string" ? from.trim().toLowerCase().slice(0, 120) : "";
  if (!host || !/^[a-z0-9.-]+$/.test(host) || /(^|\.)flexmywork\.com$/.test(host)) return "direct";
  if (SOURCES.assistant.test(host)) return "assistant";   // before google: gemini is one of its addresses
  return Object.keys(SOURCES).find((k) => SOURCES[k].test(host)) || "other";
}
export const FROM = ["direct", ...Object.keys(SOURCES), "other"];
export const DEVICES = ["phone", "tablet", "computer"];
/** The parts of a page a visitor can come to while reading. */
export const PARTS = ["about", "experience", "projects", "log", "skills", "education", "contact"];
/** What can be pressed. A project is counted under its own id beside these. */
export const OPENS = ["project", "job", "certificate", "resume", "link", "ask", "write"];
/** How far one visit went. Each is counted once in a visit. */
export const STEPS = ["opened", "chatted", "wrote"];
/** Who somebody says they are, if they want to say. */
export const WHO = ["recruiter", "manager", "other"];
export const TOPICS = ["pay", "notice", "visa", "remote", "contract", "experience", "projects", "recent", "skills", "education", "about", "looking", "links", "other"];

const ID = /^\d{8}T\d{9}Z-[0-9a-f]{12}$/, MOST = 40;
/**
 * What may be counted of what a page sent: names from the lists, and projects this page really shows (`opens`: their
 * addresses on the page to their ids). Everything else is dropped. Each name once, however often it was sent.
 */
export function tidy(body, opens = {}) {
  const names = new Set();
  for (const raw of Array.isArray(body?.did) ? body.did.slice(0, MOST) : []) {
    if (typeof raw !== "string") continue;
    const [kind, ...rest] = raw.split(":"), what = rest.join(":");
    if (kind === "saw" && PARTS.includes(what)) names.add(`saw#${what}`);
    else if (kind === "step" && STEPS.includes(what)) names.add(`step#${what}`);
    else if (kind === "open" && OPENS.includes(what)) names.add(`open#${what}`);
    else if (kind === "project" && Object.hasOwn(opens, what) && ID.test(opens[what])) names.add(`project#${opens[what]}`);
  }
  return [...names];
}

const sum = (rows, name) => rows.reduce((n, r) => n + (Number.isFinite(r[name]) ? r[name] : 0), 0);
/** Everything under one kind, added up: { linkedin: 4 }. */
function under(rows, kind) {
  const out = {};
  for (const r of rows) for (const [k, n] of Object.entries(r)) if (k.startsWith(`${kind}#`) && Number.isFinite(n)) out[k.slice(kind.length + 1)] = (out[k.slice(kind.length + 1)] || 0) + n;
  return out;
}
/** Some days as one set of numbers. */
export function totals(rows) {
  const steps = under(rows, "step"), visits = sum(rows, "views");
  // one visit goes through these in order, so no later step can be larger, whatever was sent
  const opened = Math.min(visits, steps.opened || 0), chatted = Math.min(opened, steps.chatted || 0), wrote = Math.min(chatted, steps.wrote || 0);
  return { visits, visitors: sum(rows, "people"), asks: sum(rows, "asks"), unanswered: sum(rows, "none"), talks: sum(rows, "talks"), steps: { opened, chatted, wrote },
    from: under(rows, "from"), device: under(rows, "device"), saw: under(rows, "saw"), open: under(rows, "open"), projects: under(rows, "project"),
    topics: under(rows, "topic"), askedProjects: under(rows, "about"), askedSkills: under(rows, "skill"), askers: under(rows, "asker"), writers: under(rows, "writer") };
}
/** One day in the chart. */
export const dayOf = (r) => ({ day: r.sk.slice(4), visits: r.views || 0, visitors: r.people || 0, asks: r.asks || 0, talks: r.talks || 0 });
/** The day `n` days before `day`, both as yyyy-mm-dd. */
export const daysBefore = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
