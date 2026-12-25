// What a request may hold. Every field is trimmed and checked here, and nothing else is kept: a field
// this file does not name never reaches the table. A refusal is a plain line the app shows as it is.
import { LIMITS } from "./limits.mjs";
import { cleanGif } from "../../api/src/gif.mjs";
import { ID } from "./store.mjs";
import { HANDLE } from "./scope.mjs";

/** A request we will not save. 422 unless said otherwise. */
export class Refused extends Error {
  constructor(message, status = 422) { super(message); this.name = "Refused"; this.status = status; }
}

export const KINDS = ["shipped", "learned", "helped"];

// Real key formats only. The app warns on softer signs (the word "password", a long number); the API
// refuses what is certainly a key, so one pasted by mistake is never stored.
const SECRETS = [
  /\b(AKIA|ASIA)[0-9A-Z]{16}\b/,                                   // AWS access key id
  /\b[sr]k_live_[0-9A-Za-z]{10,}/,                                 // Stripe live key
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,                            // private key block
  /\bgh[pousr]_[0-9A-Za-z]{30,}|\bgithub_pat_[0-9A-Za-z_]{30,}/,   // GitHub token
  /\bxox[abprs]-[0-9A-Za-z-]{10,}/,                                // Slack token
  /\bsk-[0-9A-Za-z_-]{32,}/,                                       // API keys of AI providers
  /\beyJ[0-9A-Za-z_-]{10,}\.eyJ[0-9A-Za-z_-]{10,}\./,              // a signed token (JWT)
  /\bbearer\s+[0-9A-Za-z._~+\/=-]{20,}/i,                          // "Bearer <token>"
];
// A long unbroken run that mixes capitals, small letters and digits: a token, not a word or a commit id.
const LONG = /[0-9A-Za-z_+=-]{40,}/g;
export function looksSecret(text) {
  if (SECRETS.some((re) => re.test(text))) return true;
  return (text.match(LONG) || []).some((run) => /[a-z]/.test(run) && /[A-Z]/.test(run) && /[0-9]/.test(run));
}
const SECRET_LINE = "This looks like it holds a key or a password. Take it out and save again.";

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;   // everything unseen except tab and new line
const line = (v) => v.replace(CONTROL, " ").replace(/\s+/g, " ").trim();   // one line of text

export function oneLine(v, max, what) {
  if (typeof v !== "string") throw new Refused(`${what} must be text.`);
  const out = line(v);
  if (out.length > max) throw new Refused(`${what} is too long. Keep it under ${max} characters.`);
  return out;
}

function tagOf(raw) {
  if (typeof raw !== "string") throw new Refused("A tag must be text.");
  const tag = raw.trim().replace(/^#+/, "").toLowerCase();
  if (tag && (tag.length > LIMITS.tagLength || !/^[\p{L}\p{N}_-]+$/u.test(tag))) throw new Refused(`A tag is letters, numbers and dashes, up to ${LIMITS.tagLength} characters.`);
  return tag;
}
function tags(v) {
  if (!Array.isArray(v)) throw new Refused("Tags must be a list.");
  const out = [...new Set(v.map(tagOf).filter(Boolean))];
  if (out.length > LIMITS.tags) throw new Refused(`An entry can have up to ${LIMITS.tags} tags.`);
  return out;
}

/** A list of one-line texts: empty ones dropped, the same one (whatever the capitals) kept once. */
function list(v, max, each, what) {
  if (!Array.isArray(v)) throw new Refused(`${what} must be a list.`);
  const out = [];
  for (const raw of v) {
    const one = oneLine(raw, each, `One of the ${what.toLowerCase()}`);
    if (one && !out.some((o) => o.toLowerCase() === one.toLowerCase())) out.push(one);
  }
  if (out.length > max) throw new Refused(`${what}: up to ${max}.`);
  return out;
}
const links = (v, max = LIMITS.links) => list(v, max, LIMITS.linkLength, "Links");

/** Several lines of text: unseen characters dropped, runs of spaces and of blank lines closed up. */
function block(v, max, what) {
  if (typeof v !== "string") throw new Refused(`${what} must be text.`);
  const text = v.replace(/\r\n?/g, "\n").replace(CONTROL, "").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length > max) throw new Refused(`${what} is too long. Keep it under ${max} characters.`);
  return text;
}

const realDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
function date(v) {
  // tomorrow is allowed: the person's day can be ahead of the server's (UTC)
  if (!realDay(v) || v < "1950-01-01" || v > new Date(Date.now() + 86400000).toISOString().slice(0, 10)) throw new Refused("That date is not one we can use.");
  return v;
}
/** When a job started or ended: 2024-03, or only the year, or "" for none. */
function month(v, what) {
  if (v === "") return "";
  const m = typeof v === "string" && v.match(/^(\d{4})(?:-(\d{2}))?$/);
  if (!m || +m[1] < 1950 || +m[1] > new Date().getUTCFullYear() + 1 || (m[2] && (+m[2] < 1 || +m[2] > 12))) throw new Refused(`${what} is a year and month, like 2024-03.`);
  return v;
}
function yesNo(v, what) {
  if (typeof v !== "boolean") throw new Refused(`${what} is yes or no.`);
  return v;
}
function id(v, gone) {
  if (v === "") return "";
  if (typeof v !== "string" || !ID.test(v)) throw new Refused(gone);
  return v;
}
/** Refuses when any text in `out` holds a real key. Run by every check below, on everything it lets through. */
function guard(out) {
  const texts = [];
  const walk = (v) => { if (typeof v === "string") texts.push(v); else if (v && typeof v === "object") Object.values(v).forEach(walk); };   // lists, and lists of objects
  walk(out);
  if (looksSecret(texts.join("\n"))) throw new Refused(SECRET_LINE);
  return out;
}
const some = (out) => { if (!Object.keys(out).length) throw new Refused("Nothing to save.", 400); return out; };

/** The fields of an entry that were sent, checked. With `create`, the text must be there. */
export function entryFields(body, { create }) {
  const out = {};
  if (body.text !== undefined || create) {
    if (typeof body.text !== "string") throw new Refused("Write something first.");
    const text = body.text.replace(CONTROL, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    if (!text) throw new Refused("Write something first.");
    if (text.length > LIMITS.entryText) throw new Refused(`The entry is too long. Keep it under ${LIMITS.entryText} characters.`);
    out.text = text;
  }
  if (body.kind !== undefined) {
    if (!KINDS.includes(body.kind)) throw new Refused("Unknown kind of entry.");
    out.kind = body.kind;
  }
  if (body.tags !== undefined) out.tags = tags(body.tags);
  if (body.links !== undefined) out.links = links(body.links);
  else if (body.link !== undefined) out.links = links([body.link]);   // one link is the common case
  if (body.project !== undefined) out.project = oneLine(body.project, LIMITS.project, "The project name");   // "" takes it off
  if (body.projectId !== undefined) out.projectId = id(body.projectId, "That project is no longer here.");   // "" takes it off
  if (body.skills !== undefined) out.skills = list(body.skills, LIMITS.entrySkills, LIMITS.skillName, "Skills");
  if (body.gif !== undefined) {
    out.gif = cleanGif(typeof body.gif === "string" ? body.gif : "x");   // "" takes it off
    if (out.gif === null) throw new Refused("That GIF is not one we can show. Pick one from the search.");
  }
  if (body.date !== undefined) out.date = date(body.date);
  if (body.private !== undefined) out.private = yesNo(body.private, "Private");
  return guard(out);
}

/** Where the person studied: each a school or a degree, and when. */
function education(v) {
  if (!Array.isArray(v) || v.length > LIMITS.education) throw new Refused(`Education: a list of up to ${LIMITS.education}.`);
  return v.map((e) => {
    if (!e || typeof e !== "object" || Array.isArray(e)) throw new Refused(`Education: a list of up to ${LIMITS.education}.`);
    const out = { school: oneLine(e.school ?? "", LIMITS.school, "The school"), degree: oneLine(e.degree ?? "", LIMITS.degree, "The degree"), start: month(e.start ?? "", "The start"), end: month(e.end ?? "", "The end") };
    if (!out.school && !out.degree) throw new Refused("Each line of education needs a school or a degree.");
    return out;
  });
}

/** The parts of a profile that were sent, checked. */
export function profileFields(body) {
  const out = {};
  if (body.name !== undefined) out.name = oneLine(body.name, LIMITS.name, "The name");
  if (body.headline !== undefined) out.headline = oneLine(body.headline, LIMITS.headline, "The headline");
  if (body.place !== undefined) out.place = oneLine(body.place, LIMITS.place, "The place");
  if (body.targetRole !== undefined) out.targetRole = oneLine(body.targetRole, LIMITS.targetRole, "The role you want");
  if (body.about !== undefined) out.about = block(body.about, LIMITS.about, "The about text");
  if (body.links !== undefined) out.links = links(body.links, LIMITS.profileLinks);
  if (body.education !== undefined) out.education = education(body.education);
  return guard(some(out));
}

export function companyFields(body, { create }) {
  const out = {};
  if (body.name !== undefined || create) {
    out.name = oneLine(body.name ?? "", LIMITS.companyName, "The company name");
    if (!out.name) throw new Refused("A company needs a name.");
  }
  if (body.industry !== undefined) out.industry = oneLine(body.industry, LIMITS.industry, "The industry");
  if (body.role !== undefined) out.role = oneLine(body.role, LIMITS.role, "The role");
  if (body.place !== undefined) out.place = oneLine(body.place, LIMITS.place, "The place");
  if (body.start !== undefined) out.start = month(body.start, "The start");
  if (body.end !== undefined) out.end = month(body.end, "The end");
  if (out.start && out.end && out.end < out.start.slice(0, out.end.length)) throw new Refused("The end is before the start.");
  if (body.confidential !== undefined) out.confidential = yesNo(body.confidential, "Confidential");
  if (body.alias !== undefined) out.alias = oneLine(body.alias, LIMITS.alias, "The words used in place of the name");
  return guard(create ? out : some(out));
}

export function projectFields(body, { create }) {
  const out = {};
  if (body.name !== undefined || create) {
    out.name = oneLine(body.name ?? "", LIMITS.projectName, "The project name");
    if (!out.name) throw new Refused("A project needs a name.");
  }
  if (body.companyId !== undefined) out.companyId = id(body.companyId, "That company is no longer here.");   // "" makes it a side project
  if (body.about !== undefined) out.about = block(body.about, LIMITS.projectAbout, "What the project is");
  if (body.links !== undefined) out.links = links(body.links);
  if (body.tech !== undefined) out.tech = list(body.tech, LIMITS.tech, LIMITS.skillName, "Tech");
  return guard(create ? out : some(out));
}

export const LEVELS = ["beginner", "intermediate", "advanced", "expert"];
const ICON = new RegExp(`^[a-z0-9-]{1,${LIMITS.icon}}$`);
export function skillFields(body) {
  const out = { name: oneLine(body.name ?? "", LIMITS.skillName, "The skill") };
  if (!out.name) throw new Refused("A skill needs a name.");
  if (body.level !== undefined) {
    if (body.level !== "" && !LEVELS.includes(body.level)) throw new Refused("Unknown level.");
    out.level = body.level;
  }
  if (body.wantToLearn !== undefined) out.wantToLearn = yesNo(body.wantToLearn, "Want to learn");
  if (body.icon !== undefined) {
    if (typeof body.icon !== "string" || (body.icon !== "" && !ICON.test(body.icon))) throw new Refused("An icon is a short lower-case name.");
    out.icon = body.icon;   // "" takes the person's choice off
  }
  return guard(out);
}

export const STATUSES = ["saved", "applied", "interview", "offer", "closed"];
export function jobFields(body, { create }) {
  const out = {};
  if (body.title !== undefined || create) {
    out.title = oneLine(body.title ?? "", LIMITS.jobTitle, "The job title");
    if (!out.title) throw new Refused("A job needs a title.");
  }
  if (body.company !== undefined) out.company = oneLine(body.company, LIMITS.jobCompany, "The company");
  if (body.place !== undefined) out.place = oneLine(body.place, LIMITS.jobPlace, "The place");
  if (body.url !== undefined) {
    out.url = oneLine(body.url, LIMITS.linkLength, "The link");
    if (out.url && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(out.url)) throw new Refused("The link must be a web address.");
  }
  if (body.text !== undefined) out.text = block(body.text, LIMITS.pageText, "The job text");
  if (body.requirements !== undefined) out.requirements = list(body.requirements, LIMITS.requirements, LIMITS.requirementLength, "Requirements");
  if (body.notes !== undefined) out.notes = block(body.notes, LIMITS.jobNotes, "The notes");
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw new Refused("Unknown status.");
    out.status = body.status;
  }
  return guard(create ? out : some(out));
}

export function resumeFields(body) {
  const out = { name: oneLine(body.name ?? "", LIMITS.resumeName, "The file name"), text: block(body.text ?? "", LIMITS.resumeText, "The resume") };
  if (!out.text) throw new Refused("We could not read any text in that file.");
  return guard(out);
}

/** What a search asks for. */
export function searchFields(body) {
  const out = { q: oneLine(body.q ?? "", LIMITS.searchQuery, "The question"), limit: 10 };
  if (body.kind !== undefined && body.kind !== "") {
    if (!KINDS.includes(body.kind)) throw new Refused("Unknown kind of entry.");
    out.kind = body.kind;
  }
  if (body.tag !== undefined && body.tag !== "") out.tag = tagOf(body.tag);
  if (body.projectId !== undefined && body.projectId !== "") out.projectId = id(body.projectId, "That project is no longer here.");
  for (const k of ["from", "to"]) {
    if (body[k] === undefined || body[k] === "") continue;
    if (!realDay(body[k])) throw new Refused("That date is not one we can use.");
    out[k] = body[k];
  }
  if (body.limit !== undefined) {
    if (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > LIMITS.searchLimit) throw new Refused(`Ask for 1 to ${LIMITS.searchLimit} results.`);
    out.limit = body.limit;
  }
  return guard(out);
}

export function gifQuery(body) {
  const q = oneLine(body.q ?? "", LIMITS.gifQuery, "The search");
  if (!q) throw new Refused("Type something to search for.");
  return guard({ q }).q;
}

// ---- Documents: names, notes and links. No file is stored. ----
const webLink = (v, what) => {
  const out = oneLine(v, LIMITS.linkLength, what);
  if (out && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(out)) throw new Refused("The link must be a web address.");
  return out;
};
export function folderFields(body, { create }) {
  const out = {};
  if (body.name !== undefined || create) {
    out.name = oneLine(body.name ?? "", LIMITS.folderName, "The folder name");
    if (!out.name) throw new Refused("A folder needs a name.");
  }
  if (body.parentId !== undefined) out.parentId = id(body.parentId, "That folder is no longer here.");   // "" moves it to the top
  return guard(create ? out : some(out));
}
export const DOC_KINDS = ["offer", "payslip", "certificate", "letter", "review", "id", "resume", "contract", "other"];
export function docFields(body, { create }) {
  const out = {};
  if (body.name !== undefined || create) {
    out.name = oneLine(body.name ?? "", LIMITS.docName, "The document name");
    if (!out.name) throw new Refused("A document needs a name.");
  }
  if (body.folderId !== undefined) out.folderId = id(body.folderId, "That folder is no longer here.");
  if (body.kind !== undefined) {
    if (!DOC_KINDS.includes(body.kind)) throw new Refused("Unknown kind of document.");
    out.kind = body.kind;
  }
  if (body.note !== undefined) out.note = block(body.note, LIMITS.docNote, "The note");
  if (body.link !== undefined) out.link = webLink(body.link, "The link");
  if (body.tags !== undefined) out.tags = tags(body.tags);
  if (body.companyId !== undefined) out.companyId = id(body.companyId, "That company is no longer here.");
  if (body.date !== undefined) {
    if (body.date !== "" && (!realDay(body.date) || body.date < "1950-01-01")) throw new Refused("That date is not one we can use.");
    out.date = body.date;
  }
  return guard(create ? out : some(out));
}

// ---- The website: a handle, a theme, and what is shown ----
export const THEMES = ["paper", "ink", "mono", "serif", "bold", "grid"];
/** Words that can never be a handle: our own pages and names, and words a stranger could pass off as us. */
export const RESERVED = new Set(["about", "account", "accounts", "admin", "administrator", "api", "app", "apps", "assets", "auth", "billing", "blog", "board", "careers", "changelog",
  "claude", "contact", "dashboard", "docs", "download", "email", "faq", "feedback", "flexa", "flexmywork", "guide", "guides", "help", "home", "index", "info", "jobs", "legal",
  "llms", "login", "logout", "mail", "me", "media", "news", "newsletter", "null", "official", "owner", "password", "payment", "payments", "pricing", "privacy", "profile", "public",
  "register", "resume", "roadmap", "robots", "root", "search", "security", "settings", "signin", "signout", "signup", "site", "sitemap", "staff", "static", "status", "support",
  "team", "terms", "test", "undefined", "user", "users", "wall", "website", "www"]);
const NOT_FREE = "That handle is not available.";
const SKILL_ID = /^[0-9a-f]{16}$/;
function section(v, what, { ids, all = true, max = LIMITS.siteItems } = {}) {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Refused(`${what}: shown or not, and what.`);
  const out = { show: v.show === undefined ? true : yesNo(v.show, what) };
  if (!ids) return out;
  const items = v.items ?? (all ? "all" : []);
  if (items === "all" && all) return { ...out, items };
  if (!Array.isArray(items) || !items.every((x) => typeof x === "string" && ids.test(x))) throw new Refused(`${what}: a list of what to show.`);
  out.items = [...new Set(items)];
  if (out.items.length > max) throw new Refused(`${what}: up to ${max}.`);
  return out;
}
export function siteFields(body) {
  const out = {};
  if (body.handle !== undefined) {
    const handle = typeof body.handle === "string" ? body.handle.trim().toLowerCase() : null;
    if (handle === null || (handle !== "" && !HANDLE.test(handle))) throw new Refused("A handle is 3 to 30 letters, numbers and dashes.");
    if (RESERVED.has(handle)) throw new Refused(NOT_FREE);
    out.handle = handle;   // "" gives it up
  }
  if (body.theme !== undefined) {
    if (!THEMES.includes(body.theme)) throw new Refused("Unknown theme.");
    out.theme = body.theme;
  }
  if (body.sections !== undefined) {
    const s = body.sections;
    if (!s || typeof s !== "object" || Array.isArray(s)) throw new Refused("Sections: what is shown.");
    out.sections = {};
    if (s.about !== undefined) out.sections.about = section(s.about, "About");
    if (s.links !== undefined) out.sections.links = section(s.links, "Links");
    if (s.experience !== undefined) out.sections.experience = section(s.experience, "Experience", { ids: ID });
    if (s.projects !== undefined) out.sections.projects = section(s.projects, "Projects", { ids: ID });
    if (s.skills !== undefined) out.sections.skills = section(s.skills, "Skills", { ids: SKILL_ID });
    if (s.log !== undefined) out.sections.log = section(s.log, "Entries", { ids: ID, all: false, max: LIMITS.siteEntries });
    if (!Object.keys(out.sections).length) delete out.sections;
  }
  return some(out);
}
export { NOT_FREE };

// ---- A watch: a company, the titles wanted there, and its careers page ----
export function watchFields(body, { create }) {
  const out = {};
  if (body.company !== undefined || create) {
    out.company = oneLine(body.company ?? "", LIMITS.watchCompany, "The company");
    if (!out.company) throw new Refused("A watch needs a company.");
  }
  if (body.url !== undefined) out.url = oneLine(body.url, LIMITS.linkLength, "The link");   // checked as a public https address by watch.mjs
  if (body.titles !== undefined) out.titles = list(body.titles, LIMITS.watchTitles, LIMITS.watchTitle, "Titles");
  if (body.keywords !== undefined) out.keywords = list(body.keywords, LIMITS.watchKeywords, LIMITS.watchKeyword, "Keywords");
  return guard(create ? out : some(out));
}

// ---- Interview preparation: the person's own notes ----
export const CHECKS = ["gaps", "stories", "company", "questions", "link", "notes"];
const THEME = /^(?:general|skill:[0-9a-f]{16}|duty:[0-9a-f]{12})$/;
export function prepFields(body) {
  if (typeof body.jobId !== "string" || !ID.test(body.jobId)) throw new Refused("That job is no longer here.", 400);
  if (body.check !== undefined) {
    if (!CHECKS.includes(body.check)) throw new Refused("Unknown line of the checklist.");
    return { jobId: body.jobId, check: body.check, done: yesNo(body.done, "Done") };
  }
  if (typeof body.themeId !== "string" || !THEME.test(body.themeId)) throw new Refused("That question is no longer here.", 400);
  return guard({ jobId: body.jobId, themeId: body.themeId, note: block(body.note ?? "", LIMITS.prepNote, "The note") });
}

// ---- Support chat ----
export function supportFields(body) {
  const text = block(body.text ?? "", LIMITS.supportText, "The message");
  if (!text) throw new Refused("Write something first.");
  return guard({ text });
}
