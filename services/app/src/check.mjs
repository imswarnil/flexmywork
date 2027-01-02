// What a request may hold. Every field is trimmed and checked here, and nothing else is kept: a field
// this file does not name never reaches the table. A refusal is a plain line the app shows as it is.
import { LIMITS } from "./limits.mjs";
import { cleanGif } from "../../api/src/gif.mjs";
import { ID } from "./store.mjs";
import { HANDLE, FILE_KINDS } from "./scope.mjs";
import { RESERVED } from "./names.mjs";
import { USES } from "./siteask.mjs";
import { MARKS } from "./boost-rules.mjs";
import { KINDS as INTERVIEWS, LENGTHS } from "./interview-words.mjs";
import { THEMES, SITE_ACCENTS, SITE_ORDER, checkDesign } from "./sitefile.mjs";

/** A request we will not save. 422 unless said otherwise. */
export class Refused extends Error {
  /** `more` is added to the answer beside the line (the resume editor's `conflict` and `rev`). Never anything personal. */
  constructor(message, status = 422, more) { super(message); this.name = "Refused"; this.status = status; this.more = more; }
}

export const KINDS = ["worked", "learned", "challenge"];
/** Entries kept before 2027 say "shipped" or "helped", and older apps and connections still send them. Both are work, and read as it. */
const KIND_WAS = { shipped: "worked", helped: "worked" };
export const kindNow = (kind) => (Object.hasOwn(KIND_WAS, kind ?? "") ? KIND_WAS[kind] : kind);

// Real key formats only. The app warns on softer signs (the word "password", a long number); the API
// refuses what is certainly a key, so one pasted by mistake is never stored.
export const SECRETS = [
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
export const LONG = /[0-9A-Za-z_+=-]{40,}/g;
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

/** The text of a page as it stood: where a line starts and a wide gap in it (a date or a town at the right edge) say what belongs together. */
function layout(v, max, what) {
  if (typeof v !== "string") throw new Refused(`${what} must be text.`);
  const text = v.replace(/\r\n?/g, "\n").replace(CONTROL, "").replace(/\t/g, "   ").replace(/ {4,}/g, (g, at, all) => (at === 0 || all[at - 1] === "\n" ? g.slice(0, 12) : "   ")).replace(/ +\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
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
    if (body.kind === "helped") out.helped = true;   // an older app or connection says so: kept, it is evidence of a strength (propose.mjs, helpedIn)
    out.kind = kindNow(body.kind);
    if (!KINDS.includes(out.kind)) throw new Refused("Unknown kind of entry.");
  }
  if (body.tags !== undefined) out.tags = tags(body.tags);
  if (body.links !== undefined) out.links = links(body.links);
  else if (body.link !== undefined) out.links = links([body.link]);   // one link is the common case
  if (body.project !== undefined) out.project = oneLine(body.project, LIMITS.project, "The project name");   // "" takes it off
  if (body.projectId !== undefined) out.projectId = id(body.projectId, "That project is no longer here.");   // "" takes it off
  if (body.companyId !== undefined) out.companyId = id(body.companyId, "That company is no longer here.");   // for work under no project; "" takes it off
  if (body.skills !== undefined) out.skills = list(body.skills, LIMITS.entrySkills, LIMITS.skillName, "Skills");
  if (body.gif !== undefined) {
    out.gif = cleanGif(typeof body.gif === "string" ? body.gif : "x");   // "" takes it off
    if (out.gif === null) throw new Refused("That GIF is not one we can show. Pick one from the search.");
  }
  if (body.date !== undefined) out.date = date(body.date);
  if (body.private !== undefined) out.private = yesNo(body.private, "Personal");
  return guard(out);
}

/** The months an imported point of work lies between. "" for the end is "now". No day is ever made up from it. */
export function spanFields(body) {
  const dateFrom = month(body.from ?? "", "The start"), dateTo = month(body.to ?? "", "The end");
  if (!dateFrom && !dateTo) throw new Refused("Say roughly when this was: the year is enough.");
  if (dateFrom && dateTo && dateTo < dateFrom.slice(0, dateTo.length)) throw new Refused("The end is before the start.");
  return { dateFrom: dateFrom || dateTo, dateTo };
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
  if (body.industries !== undefined) out.industries = list(body.industries, LIMITS.profileIndustries, LIMITS.industry, "Industries");
  if (body.education !== undefined) out.education = education(body.education);
  if (body.languages !== undefined) out.languages = list(body.languages, LIMITS.languages, LIMITS.language, "Languages");
  if (body.certificates !== undefined) out.certificates = list(body.certificates, LIMITS.certificates, LIMITS.certificate, "Certificates");
  if (body.avatar !== undefined) out.avatar = id(body.avatar, "That picture is no longer here.");   // a file of kind avatar; "" takes it off
  return guard(some(out));
}

/** A company's own address. "acme.com" is enough; "" takes it off. Its icon is ours to read (favicon.mjs), never a field of a request. */
function website(v) {
  const typed = oneLine(v, LIMITS.linkLength, "The website"), url = !typed || /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`;
  if (url && !/^https?:\/\/[^\s/@]+\.[^\s]+$/i.test(url)) throw new Refused("The website is a web address, like example.com.");
  return url;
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
  if (body.website !== undefined) out.website = website(body.website);
  if (body.start !== undefined) out.start = month(body.start, "The start");
  if (body.end !== undefined) out.end = month(body.end, "The end");
  if (out.start && out.end && out.end < out.start.slice(0, out.end.length)) throw new Refused("The end is before the start.");
  if (body.confidential !== undefined) out.confidential = yesNo(body.confidential, "Confidential");
  if (body.alias !== undefined) out.alias = oneLine(body.alias, LIMITS.alias, "The words used in place of the name");
  return guard(create ? out : some(out));
}

export const PROJECT_STATUSES = ["idea", "building", "shipped", "paused"];
export const PROJECT_KINDS = ["work", "side", "open-source", "study", "freelance"];
const obj = (v) => v && typeof v === "object" && !Array.isArray(v);
/** A project's links: each an address, or an address with a label. */
function labelled(v) {
  if (!Array.isArray(v)) throw new Refused("Links must be a list.");
  const out = [];
  for (const raw of v) {
    const one = obj(raw) ? { label: oneLine(raw.label ?? "", LIMITS.projectLinkLabel, "A link's label"), url: oneLine(raw.url ?? "", LIMITS.linkLength, "One of the links") }
      : { label: "", url: oneLine(raw, LIMITS.linkLength, "One of the links") };
    if (one.url && !out.some((o) => o.url.toLowerCase() === one.url.toLowerCase())) out.push(one);
  }
  if (out.length > LIMITS.projectLinks) throw new Refused(`Links: up to ${LIMITS.projectLinks}.`);
  return out;
}
const NO_PICTURE = "That picture is no longer here.";
/** A project's features: each a line, or a line with one of the project's pictures and the card of its plan it came from. A plain line says nothing about a picture, so work.mjs keeps the one it had. */
function featuresOf(v) {
  if (!Array.isArray(v)) throw new Refused("Features must be a list.");
  const out = [];
  for (const raw of v) {
    const one = { text: oneLine(obj(raw) ? raw.text : raw, LIMITS.projectFeature, "One of the features") };
    if (obj(raw)) { one.fileId = id(raw.fileId ?? "", NO_PICTURE); one.taskId = id(raw.taskId ?? "", "That card is no longer here."); }
    if (one.text && !out.some((o) => o.text.toLowerCase() === one.text.toLowerCase())) out.push(one);
  }
  if (out.length > LIMITS.projectFeatures) throw new Refused(`Features: up to ${LIMITS.projectFeatures}.`);
  return out;
}
/** What it changed, in figures: a label with a before and an after, or with one value. `entryId` is the entry that shows it, theirs only. */
function resultsOf(v) {
  if (!Array.isArray(v) || v.length > LIMITS.projectResults || !v.every(obj)) throw new Refused(`Results: a list of up to ${LIMITS.projectResults}.`);
  return v.map((r) => {
    const said = (k, max, what) => oneLine(r[k] ?? "", max, what);
    const one = { label: said("label", LIMITS.resultLabel, "What was measured"), value: said("value", LIMITS.resultFigure, "A figure"), before: said("before", LIMITS.resultFigure, "The figure before"),
      after: said("after", LIMITS.resultFigure, "The figure after"), how: said("how", LIMITS.resultHow, "How it was measured"), entryId: id(r.entryId ?? "", "That entry is no longer here.") };
    if (!one.label) throw new Refused("A result needs a few words that say what was measured.");
    if (!one.value && !one.after) throw new Refused("A result needs a figure: one value, or a before and an after.");
    if (one.value && (one.before || one.after)) throw new Refused("A result is one value, or a before and an after, not both.");
    return Object.fromEntries(Object.entries(one).filter(([, x]) => x));
  });
}
export const TASK_COLUMNS = ["idea", "planned", "building", "done"];
export const TASK_SIZES = ["small", "medium", "large"];
/** One card of a project's plan (project-plan.mjs). */
export function taskFields(body, { create }) {
  const out = {};
  if (body.title !== undefined || create) {
    out.title = oneLine(body.title ?? "", LIMITS.taskTitle, "The title");
    if (!out.title) throw new Refused("A card needs a title.");
  }
  if (body.problem !== undefined) out.problem = oneLine(body.problem, LIMITS.taskProblem, "The problem");
  if (body.note !== undefined) out.note = block(body.note, LIMITS.taskNote, "The note");
  if (body.column !== undefined || create) {
    out.column = body.column ?? "idea";
    if (!TASK_COLUMNS.includes(out.column)) throw new Refused("Unknown column.");
  }
  if (body.order !== undefined) {
    if (typeof body.order !== "number" || !Number.isFinite(body.order) || Math.abs(body.order) > 1e9) throw new Refused("Invalid request.", 400);
    out.order = body.order;
  }
  if (body.size !== undefined) {
    if (body.size !== "" && !TASK_SIZES.includes(body.size)) throw new Refused("Unknown size.");
    out.size = body.size;
  }
  if (body.due !== undefined) out.due = ahead(body.due, "The due day");
  if (body.pictures !== undefined) out.pictures = pictures(body.pictures, LIMITS.taskPictures);
  if (body.entryIds !== undefined) {
    if (!Array.isArray(body.entryIds) || body.entryIds.length > LIMITS.taskEntries || body.entryIds.some((e) => typeof e !== "string" || !ID.test(e))) throw new Refused(`Entries: a list of up to ${LIMITS.taskEntries}.`);
    out.entryIds = [...new Set(body.entryIds)];
  }
  return guard(create ? out : some(out));
}
/** Pictures as file ids with captions, each once. */
function pictures(v, max) {
  if (!Array.isArray(v) || v.length > max) throw new Refused(`Pictures: a list of up to ${max}.`);
  const out = [];
  for (const raw of v) {
    if (!obj(raw) || typeof raw.fileId !== "string" || !ID.test(raw.fileId)) throw new Refused(NO_PICTURE);
    if (!out.some((i) => i.fileId === raw.fileId)) out.push({ fileId: raw.fileId, caption: oneLine(raw.caption ?? "", LIMITS.projectCaption, "A caption") });
  }
  return out;
}
export function projectFields(body, { create }) {
  const out = {};
  if (body.name !== undefined || create) {
    out.name = oneLine(body.name ?? "", LIMITS.projectName, "The project name");
    if (!out.name) throw new Refused("A project needs a name.");
  }
  if (body.companyId !== undefined) out.companyId = id(body.companyId, "That company is no longer here.");   // "" makes it a side project
  if (body.side !== undefined && yesNo(body.side, "A side project") && !out.companyId) out.companyId = "";
  if (body.about !== undefined) out.about = block(body.about, LIMITS.projectAbout, "What the project is");
  if (body.links !== undefined) { out.linkList = labelled(body.links); out.links = out.linkList.map((l) => l.url); }   // `links` stays the plain addresses, for everything that read it before
  if (body.tech !== undefined) out.tech = list(body.tech, LIMITS.tech, LIMITS.skillName, "Tech");
  if (body.role !== undefined) out.role = oneLine(body.role, LIMITS.projectRole, "The role");
  if (body.status !== undefined) {
    if (body.status !== "" && !PROJECT_STATUSES.includes(body.status)) throw new Refused("Unknown status.");
    out.status = body.status;
  }
  if (body.start !== undefined) out.start = month(body.start, "The start");
  if (body.end !== undefined) out.end = month(body.end, "The end");
  if (out.start && out.end && out.end < out.start.slice(0, out.end.length)) throw new Refused("The end is before the start.");
  if (body.summary !== undefined) out.summary = oneLine(body.summary, LIMITS.projectSummary, "The summary");
  if (body.highlights !== undefined) out.highlights = list(body.highlights, LIMITS.projectHighlights, LIMITS.projectHighlight, "Highlights");
  if (body.outcome !== undefined) out.outcome = block(body.outcome, LIMITS.projectOutcome, "The outcome");
  if (body.kind !== undefined) {
    if (body.kind !== "" && !PROJECT_KINDS.includes(body.kind)) throw new Refused("Unknown kind of project.");
    out.kind = body.kind;
  }
  if (body.problem !== undefined) out.problem = block(body.problem, LIMITS.projectStory, "The problem");
  if (body.features !== undefined) { out.featureList = featuresOf(body.features); out.features = out.featureList.map((f) => f.text); }   // `features` stays the plain lines, for everything that read it before
  if (body.industry !== undefined) out.industry = oneLine(body.industry, LIMITS.industry, "The industry");
  if (body.results !== undefined) out.results = resultsOf(body.results);
  if (body.learned !== undefined) out.learned = block(body.learned, LIMITS.projectStory, "What you learned");
  if (body.icon !== undefined) {
    if (typeof body.icon !== "string" || (body.icon !== "" && !ICON.test(body.icon))) throw new Refused("An icon is a short lower-case name.");
    out.icon = body.icon;   // one of the app's drawings, by its name; "" goes back to the one that fits
  }
  if (body.teamSize !== undefined) {
    if (body.teamSize === null || body.teamSize === "") out.teamSize = "";
    else if (!Number.isInteger(body.teamSize) || body.teamSize < 1 || body.teamSize > LIMITS.projectTeam) throw new Refused(`The team size is a whole number from 1 to ${LIMITS.projectTeam}.`);
    else out.teamSize = body.teamSize;
  }
  if (body.images !== undefined) out.images = pictures(body.images, LIMITS.projectImages);
  if (body.cover !== undefined) out.cover = id(body.cover, NO_PICTURE);
  if (body.iconImage !== undefined) out.iconImage = id(body.iconImage, NO_PICTURE);
  return guard(create ? out : some(out));
}

export const LEVELS = ["beginner", "intermediate", "advanced", "expert"];
/** Where a skill stands in the list. With none chosen the app guesses from the name, and nothing is kept here. */
export const SKILL_GROUPS = ["technical", "code", "tool", "managerial", "interpersonal", "domain", "spoken"];
const ICON = new RegExp(`^[a-z0-9-]{1,${LIMITS.icon}}$`);
export function skillFields(body) {
  const out = { name: oneLine(body.name ?? "", LIMITS.skillName, "The skill") };
  if (!out.name) throw new Refused("A skill needs a name.");
  if (body.level !== undefined) {
    if (body.level !== "" && !LEVELS.includes(body.level)) throw new Refused("Unknown level.");
    out.level = body.level;
  }
  if (body.wantToLearn !== undefined) out.wantToLearn = yesNo(body.wantToLearn, "Want to learn");
  if (body.handsOn !== undefined) out.handsOn = yesNo(body.handsOn, "Hands-on");
  if (body.lastUsed !== undefined) {   // a month or a year, not later than next month (time zones); "" goes back to what the log says
    const v = body.lastUsed, soon = new Date(Date.now() + 86400000).toISOString().slice(0, 7);
    if (typeof v !== "string" || (v !== "" && (!/^(19[5-9]\d|20\d\d)(-(0[1-9]|1[0-2]))?$/.test(v) || v > soon))) throw new Refused("Last used is a month or a year that has started.");
    out.lastUsed = v;
  }
  if (body.group !== undefined) {
    if (body.group !== "" && !SKILL_GROUPS.includes(body.group)) throw new Refused("Unknown group.");
    out.group = body.group;   // "" goes back to the guess
  }
  if (body.note !== undefined) out.note = block(body.note, LIMITS.skillNote, "The note");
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
  if (body.resumeId !== undefined) out.resumeId = id(body.resumeId, "That resume is no longer here.");
  return guard(create ? out : some(out));
}

export function resumeFields(body) {
  const out = { name: oneLine(body.name ?? "", LIMITS.resumeName, "The file name"), text: layout(body.text ?? "", LIMITS.resumeText, "The resume") };
  if (!out.text) throw new Refused("We could not read any text in that file.");
  return guard(out);
}

/** What a search asks for. */
export function searchFields(body) {
  const out = { q: oneLine(body.q ?? "", LIMITS.searchQuery, "The question"), limit: 10 };
  if (body.includePrivate !== undefined) out.includePrivate = yesNo(body.includePrivate, "Include private") === true;   // read by `ask` only
  if (body.kind !== undefined && body.kind !== "") {
    out.kind = kindNow(body.kind);
    if (!KINDS.includes(out.kind)) throw new Refused("Unknown kind of entry.");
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

/** A question in a chat (chats.mjs): the chat, unless it is a new one, the question, and what narrows it. */
export function chatFields(body) {
  const out = { q: block(body.q ?? "", LIMITS.chatQuestion, "The question") };
  if (!out.q) throw new Refused("Write a question.");
  if (body.id !== undefined && body.id !== "") { if (typeof body.id !== "string" || !ID.test(body.id)) throw new Refused("That chat is no longer here.", 400); out.id = body.id; }
  const { q: _q, limit: _limit, ...filter } = searchFields({ ...body, q: "", limit: undefined });
  out.filter = Object.fromEntries(Object.entries(filter).filter(([, v]) => v !== "" && v !== false));
  return guard(out);
}
export function chatTitle(v) {
  const title = oneLine(v, LIMITS.chatTitle, "The name of the chat");
  if (!title) throw new Refused("Give the chat a name.");
  return guard({ title }).title;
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
  if (body.fileId !== undefined) out.fileId = id(body.fileId, "That file is no longer here.");   // a file of kind document; "" takes it off
  if (body.date !== undefined) {
    if (body.date !== "" && (!realDay(body.date) || body.date < "1950-01-01")) throw new Refused("That date is not one we can use.");
    out.date = body.date;
  }
  return guard(create ? out : some(out));
}

// ---- The website: a handle, a theme, and what is shown ----
/** What a page may look like is one list, shared with the app and the site file (sitefile.mjs). */
export { THEMES, SITE_ACCENTS, SITE_ORDER };
/** "theme" is the theme's own. The page's own file, apps/app/public/p/model.js, knows the same names. */
export const SITE_FONTS = ["theme", "grotesk", "sans", "space", "serif", "book", "mono"];
/** Words that can never be a handle (names.mjs). */
export { RESERVED };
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
/** What a picture shows, in the person's own words, for people who cannot see it. */
const alt = (v) => (v === undefined || v === "" ? {} : { alt: oneLine(v, LIMITS.siteAlt, "What a picture shows") });
/** The same for many: file id -> words, only for the pictures picked. A list of our own making, so no name from outside becomes a key. */
function alts(v, items) {
  if (v === undefined) return null;
  if (!obj(v)) throw new Refused("What the pictures show: words for each.");
  const out = {};
  for (const file of items) if (Object.hasOwn(v, file)) { const words = oneLine(v[file], LIMITS.siteAlt, "What a picture shows"); if (words) out[file] = words; }
  return Object.keys(out).length ? out : null;
}
export function siteFields(body) {
  const out = {};
  if (body.project !== undefined) {   // one project on or off, and nothing else with it
    if (typeof body.project?.id !== "string" || !ID.test(body.project.id) || typeof body.project.on !== "boolean") throw new Refused("Invalid request.", 400);
    return { project: { id: body.project.id, on: body.project.on } };
  }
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
    if (s.education !== undefined) out.sections.education = section(s.education, "Education");
    if (s.certificates !== undefined) out.sections.certificates = section(s.certificates, "Certificates", { ids: ID, all: false, max: LIMITS.siteCertificates });
    if (s.cases !== undefined) out.sections.cases = { ...section(s.cases, "Project pages"), ...(s.cases.story === undefined ? {} : { story: yesNo(s.cases.story, "The story of a project") }) };
    if (s.contact !== undefined) out.sections.contact = section(s.contact, "Contact");
    if (s.photo !== undefined) out.sections.photo = { ...section(s.photo, "Your picture"), ...alt(s.photo.alt) };
    if (s.cover !== undefined) out.sections.cover = { ...section(s.cover, "The picture at the top"), fileId: id(s.cover.fileId ?? "", "That picture is no longer here."), ...alt(s.cover.alt) };
    if (s.pictures !== undefined) {
      out.sections.pictures = section(s.pictures, "Pictures", { ids: ID, all: false, max: LIMITS.sitePictures });
      const words = alts(s.pictures.alts, out.sections.pictures.items);
      if (words) out.sections.pictures.alts = words;
    }
    if (s.open !== undefined) out.sections.open = { ...section(s.open, "Open to work"), looking: block(s.open.looking ?? "", LIMITS.siteLooking, "What you look for") };
    if (s.resume !== undefined) out.sections.resume = { ...section(s.resume, "Resume"), fileId: id(s.resume.fileId ?? "", "That file is no longer here.") };
    if (!Object.keys(out.sections).length) delete out.sections;
  }
  if (body.design !== undefined) {
    const { design, problem } = checkDesign(body.design, out.theme);
    if (problem) throw new Refused(problem);
    out.design = design;
  }
  if (body.font !== undefined) { if (!SITE_FONTS.includes(body.font)) throw new Refused("Unknown font."); out.font = body.font; }
  if (body.accent !== undefined) { if (!SITE_ACCENTS.includes(body.accent)) throw new Refused("Unknown colour."); out.accent = body.accent; }
  if (body.order !== undefined) {
    if (!Array.isArray(body.order) || !body.order.every((x) => SITE_ORDER.includes(x))) throw new Refused("The order: a list of the sections.");
    out.order = [...new Set([...body.order, ...SITE_ORDER])];   // every section once, the ones left out at the end
  }
  if (body.find !== undefined) out.find = yesNo(body.find, "Search engines");
  if (body.chat !== undefined) out.chat = siteChat(body.chat);
  return guard(some(out));
}
/** The chat on the page: on or off, writing to the person, what answers may use, and the prepared answers. Only what is sent changes. */
function siteChat(v) {
  if (!obj(v)) throw new Refused("The chat: its settings.");
  const out = {};
  if (v.ask !== undefined) out.ask = yesNo(v.ask, "Questions");
  if (v.write !== undefined) out.write = yesNo(v.write, "Messages");
  if (v.words !== undefined) out.words = yesNo(v.words, "Answers in words");
  if (v.use !== undefined) {
    if (!Array.isArray(v.use) || !v.use.every((x) => USES.includes(x))) throw new Refused("What the answers may use: a list of sections.");
    out.use = [...new Set(v.use)];
  }
  if (v.answers !== undefined) {
    if (!Array.isArray(v.answers) || v.answers.length > LIMITS.siteAnswers || !v.answers.every(obj)) throw new Refused(`Prepared answers: up to ${LIMITS.siteAnswers}.`);
    out.answers = v.answers.map((a) => ({ q: oneLine(a.q ?? "", LIMITS.siteQuestion, "The question"), a: block(a.a ?? "", LIMITS.siteAnswer, "The answer") }));
    if (out.answers.some((a) => !a.q || !a.a)) throw new Refused("A prepared answer needs a question and an answer.");
    if (new Set(out.answers.map((a) => a.q.toLowerCase())).size !== out.answers.length) throw new Refused("Two prepared answers have the same question.");
  }
  return out;
}
// ---- What a visitor of a public page sends ----
export function visitorQuestion(body) {
  const q = oneLine(body.q ?? "", LIMITS.askChars, "The question");
  if (!q) throw new Refused("Write a question first.");
  return q;
}
export function visitorText(body) {
  const text = block(body.text ?? "", LIMITS.talkText, "The message");
  if (!text) throw new Refused("Write something first.");
  return text;
}
export function visitorCard(body) {
  const name = oneLine(body.name ?? "", LIMITS.talkName, "Your name"), company = oneLine(body.company ?? "", LIMITS.talkCompany, "The company");
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!name) throw new Refused("Write your name first.");
  // one plain address: nothing that could add a second one, or a header, to an email we send
  if (email.length > 160 || !/^[a-z0-9_][a-z0-9._+'-]*@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) throw new Refused("Please enter a valid email.");
  return { name, company, email };
}
/** What the person answers. Unlike a visitor's text it is checked for keys: it goes to a stranger. */
export const replyText = (body) => guard({ text: visitorText(body) }).text;
export { NOT_FREE };

// ---- A watch: a company, the titles wanted there, and its careers page ----
export function watchFields(body, { create }) {
  const out = {};
  if (body.company !== undefined || create) {
    out.company = oneLine(body.company ?? "", LIMITS.watchCompany, "The company");
    if (!out.company) throw new Refused("A watch needs a company.");
  }
  if (body.url !== undefined) out.url = oneLine(body.url, LIMITS.linkLength, "The link");   // checked as a public https address by watch.mjs
  if (body.site !== undefined) out.site = oneLine(body.site, LIMITS.linkLength, "The website");   // its own site: where its icon comes from, while the openings are read at `url`
  if (body.titles !== undefined) out.titles = list(body.titles, LIMITS.watchTitles, LIMITS.watchTitle, "Titles");
  if (body.keywords !== undefined) out.keywords = list(body.keywords, LIMITS.watchKeywords, LIMITS.watchKeyword, "Keywords");
  if (body.exclude !== undefined) out.exclude = list(body.exclude, LIMITS.watchExclude, LIMITS.watchKeyword, "Words to leave out");
  if (body.place !== undefined) out.place = oneLine(body.place, LIMITS.watchPlace, "The place");
  return guard(create ? out : some(out));
}

/** A search for openings: up to three roles, and a country. */
export function findFields(body) {
  const titles = list(body.titles ?? [], LIMITS.findTitles, LIMITS.watchTitle, "Roles"), country = oneLine(body.country ?? "", LIMITS.place, "The country");
  if (titles.some((t) => !/\p{L}{2}/u.test(t))) throw new Refused("Write the role in words, like Revenue Operations Manager.");
  return guard({ titles, country });
}

/** A job alert: what a search for openings takes, kept. */
export function alertFields(body, { create }) {
  const out = {};
  if (body.titles !== undefined || create) {
    out.titles = list(body.titles ?? [], LIMITS.findTitles, LIMITS.watchTitle, "Roles");
    if (!out.titles.length || out.titles.some((t) => !/\p{L}{2}/u.test(t))) throw new Refused("Write the role in words, like Revenue Operations Manager.");
  }
  if (body.country !== undefined) out.country = oneLine(body.country, LIMITS.place, "The country");
  return guard(create ? out : some(out));
}

// ---- Interview preparation: the person's own notes ----
export const CHECKS = ["gaps", "stories", "company", "questions", "link", "notes"];
// a note belongs to a theme of the posting, to one of the questions every interview has (prepare-words.mjs), or to the job itself
const THEME = /^(?:general|ask|after|about:(?:self|why|wrong|leave)|skill:[0-9a-f]{16}|asked:[0-9a-f]{12}|duty:[0-9a-f]{12})$/;
export function prepFields(body) {
  if (typeof body.jobId !== "string" || !ID.test(body.jobId)) throw new Refused("That job is no longer here.", 400);
  if (body.check !== undefined) {
    if (!CHECKS.includes(body.check)) throw new Refused("Unknown line of the checklist.");
    return { jobId: body.jobId, check: body.check, done: yesNo(body.done, "Done") };
  }
  if (body.date !== undefined) {
    if (body.date !== "" && !(typeof body.date === "string" && realDay(body.date))) throw new Refused("The interview is on a day, like 2027-06-30.");
    return { jobId: body.jobId, date: body.date };
  }
  if (typeof body.themeId !== "string" || !THEME.test(body.themeId)) throw new Refused("That question is no longer here.", 400);
  if (body.ready !== undefined) return { jobId: body.jobId, themeId: body.themeId, ready: yesNo(body.ready, "Ready") };
  return guard({ jobId: body.jobId, themeId: body.themeId, note: block(body.note ?? "", LIMITS.prepNote, "The note") });
}

// ---- Support chat ----
export function supportFields(body) {
  const text = block(body.text ?? "", LIMITS.supportText, "The message");
  if (!text) throw new Refused("Write something first.");
  return guard({ text });
}

/** A JPEG as a data address, whole from its first bytes to its last, and small. Nothing else: no other type, no link. */
export function resumePhoto(v) {
  if (typeof v !== "string" || v.length > LIMITS.resumePhoto) return false;
  const text = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(v)?.[1];
  if (!text || text.length % 4) return false;
  const bytes = Buffer.from(text, "base64");
  return bytes.length > 100 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9 && !looksSecret(bytes.toString("latin1"));
}

/** The small icon of a company or a site: a whole PNG as a data address, no wider than 128 pixels. Nothing else. */
export function resumeMark(v) {
  if (typeof v !== "string" || v.length > LIMITS.resumeMark) return false;
  const text = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(v)?.[1];
  if (!text || text.length % 4) return false;
  const b = Buffer.from(text, "base64"), fits = (n) => n > 0 && n <= 128;
  return b.length > 40 && b.toString("latin1", 0, 8) === "\x89PNG\r\n\x1a\n" && b.toString("latin1", 12, 16) === "IHDR" && fits(b.readUInt32BE(16)) && fits(b.readUInt32BE(20))
    && b.toString("latin1", b.length - 8, b.length - 4) === "IEND" && !looksSecret(b.toString("latin1"));
}
/** The list with every checked icon left out, so what is left can be searched for keys. `seen` counts them. */
function withoutMarks(list, seen) {
  return Array.isArray(list) ? list.map((x) => {
    if (!obj(x) || x.mark === undefined) return x;
    if (!resumeMark(x.mark) || (seen.marks += 1) > LIMITS.resumeMarks) throw new Refused("One of the small icons on this resume could not be saved. Take it off and try again.");
    return { ...x, mark: "" };
  }) : list;
}

// ---- A resume document: the editor's own JSON, kept as it is given ----
/**
 * Checks that `doc` is a JSON object of a sane size and depth with no key in its text, and answers it as
 * the text that is stored. Nothing in it is read or changed: what the editor saved is what it gets back.
 */
export function resumeDoc(doc) {
  const bad = new Refused("That resume could not be saved: it is not a document we can keep.");
  if (!obj(doc)) throw bad;
  let nodes = 0;
  const texts = [];
  // The pictures a resume may hold: a small JPEG in its head, and the small icons beside a contact detail or a
  // company (`mark`). They are checked as pictures and left out of the search for keys, which would take their
  // long runs of letters for one. Anywhere else such text is refused.
  const photo = obj(doc.header) ? doc.header.photo : undefined;
  if (photo !== undefined && !resumePhoto(photo)) throw new Refused("That photo could not be saved. Choose a JPEG, a PNG or a WebP again, and we make it small.");
  const walk = (v, depth) => {
    if ((nodes += 1) > LIMITS.resumeDocNodes || depth > LIMITS.resumeDocDepth) throw bad;
    if (typeof v === "string") texts.push(v);
    else if (v === null || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))) return;
    else if (Array.isArray(v)) for (const x of v) walk(x, depth + 1);
    else if (typeof v === "object") for (const [k, x] of Object.entries(v)) { if (k.length > LIMITS.resumeDocKey) throw bad; walk(x, depth + 1); }
    else throw bad;
  };
  const seen = { marks: 0 }, bare = { ...doc };
  if (obj(doc.header)) bare.header = { ...doc.header, ...(photo !== undefined && { photo: "" }), ...(doc.header.contact !== undefined && { contact: withoutMarks(doc.header.contact, seen) }) };
  if (Array.isArray(doc.sections)) bare.sections = doc.sections.map((s) => (obj(s) && s.items !== undefined ? { ...s, items: withoutMarks(s.items, seen) } : s));
  walk(bare, 1);
  const body = JSON.stringify(doc), bytes = Buffer.byteLength(body);
  if (bytes > LIMITS.resumeDocBytes) throw new Refused(`That resume is too large to save. Keep it under ${Math.round(LIMITS.resumeDocBytes / 1024)} KB.`);
  if (looksSecret(texts.join("\n"))) throw new Refused(SECRET_LINE);
  return { body, bytes };
}
export const resumeDocName = (v) => guard({ name: oneLine(v, LIMITS.resumeName, "The resume's name") }).name;

// ---- Files: what may be uploaded ----
const IMAGES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
/** kind -> content type -> the ending the stored object gets. Anything not here is refused. */
export const FILE_TYPES = {
  "project-image": IMAGES, avatar: IMAGES, "page-cover": IMAGES,
  document: { "application/pdf": "pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "image/png": "png", "image/jpeg": "jpg" },
};
export function fileFields(body) {
  if (!FILE_KINDS.includes(body.kind)) throw new Refused("Unknown kind of file.");
  const ext = typeof body.type === "string" && Object.hasOwn(FILE_TYPES[body.kind], body.type) ? FILE_TYPES[body.kind][body.type] : null;
  if (!ext) throw new Refused(body.kind === "document" ? "A document is a PDF, a DOCX, a PNG or a JPEG." : "A picture is a PNG, a JPEG, a WebP or a GIF.");
  const max = LIMITS.fileBytesFor[body.kind];
  if (!Number.isInteger(body.size) || body.size < 1) throw new Refused("That file is empty.");
  if (body.size > max) throw new Refused(`That file is too large. Keep it under ${Math.round(max / 1024 / 1024)} MB.`);
  const name = oneLine(body.name ?? "", LIMITS.fileName, "The file name");
  return guard({ kind: body.kind, type: body.type, ext, size: body.size, name: name || `file.${ext}` });
}

// ---- Goals ----
export const GOAL_STATUSES = ["open", "paused", "done", "dropped"];
/** Where the person starts from. A plan is made for one of these (journey.mjs). */
export const SITUATIONS = ["first-job", "service-to-product", "laid-off", "grow", "change-field", "return", "job"];   // "job" is one posting, or one company they want to work at
/** What a step can be measured by, from the person's own rows, so that nobody has to tick it. */
export const MEASURES = ["entries", "numbers", "skill", "role", "resume", "resume-for-job", "follow", "saved", "applied", "interview", "ready", "projects", "strengths", "site", "learn-done"];
const STEP_ID = /^[0-9a-f]{12}$/;
/** A practice interview: the job, the resume ("" for none), what it asks about and how much. */
export function interviewFields(body) {
  if (typeof body.jobId !== "string" || !ID.test(body.jobId)) throw new Refused("That job is no longer here.", 400);
  const kind = body.kind ?? "mixed", count = body.count ?? LENGTHS[0];
  if (!INTERVIEWS.includes(kind) || !LENGTHS.includes(count)) throw new Refused("Pick one of the kinds and lengths shown.", 400);
  return { jobId: body.jobId, resumeId: body.resumeId === undefined ? undefined : id(body.resumeId, "That resume is no longer here."), kind, count };
}
/** What was said to one question: `text`, or `more` for the one asked after it. Empty means they passed. */
export function saidFields(body) {
  if (typeof body.id !== "string" || !ID.test(body.id) || typeof body.question !== "string" || !/^q\d{1,2}$/.test(body.question)) throw new Refused("That practice interview is no longer here.", 400);
  const part = body.more === undefined ? "text" : "more";
  return guard({ id: body.id, question: body.question, [part]: block(body[part] ?? "", LIMITS.interviewAnswer, "An answer") });
}

export function goalFields(body, { create }) {
  const out = {};
  if (body.title !== undefined || create) {
    out.title = oneLine(body.title ?? "", LIMITS.goalTitle, "The goal");
    if (!out.title) throw new Refused("A goal needs a title.");
  }
  if (body.why !== undefined) out.why = block(body.why, LIMITS.goalWhy, "The why");
  if (body.target !== undefined) {
    const far = `${new Date().getUTCFullYear() + 30}`;
    const ok = body.target === "" || (typeof body.target === "string" && (realDay(body.target) || /^\d{4}-(0[1-9]|1[0-2])$/.test(body.target)) && body.target >= "1950" && body.target.slice(0, 4) <= far);
    if (!ok) throw new Refused("The target is a day or a month, like 2027-06-30 or 2027-06.");
    out.target = body.target;
  }
  if (body.status !== undefined) {
    if (!GOAL_STATUSES.includes(body.status)) throw new Refused("Unknown status.");
    out.status = body.status;
  }
  if (body.steps !== undefined) {
    if (!Array.isArray(body.steps) || body.steps.length > LIMITS.goalSteps) throw new Refused(`Steps: a list of up to ${LIMITS.goalSteps}.`);
    out.steps = body.steps.map((raw) => {
      if (!obj(raw)) throw new Refused(`Steps: a list of up to ${LIMITS.goalSteps}.`);
      const step = { text: oneLine(raw.text ?? "", LIMITS.goalStep, "A step") };
      if (!step.text) throw new Refused("A step needs some words.");
      if (raw.id !== undefined) { if (typeof raw.id !== "string" || !STEP_ID.test(raw.id)) throw new Refused("That step is no longer here.", 400); step.id = raw.id; }
      if (raw.done !== undefined) step.done = yesNo(raw.done, "Done");
      if (raw.phase !== undefined) { if (!Number.isInteger(raw.phase) || raw.phase < 0 || raw.phase >= LIMITS.goalPhases) throw new Refused("That part of the plan is not there."); step.phase = raw.phase; }
      if (raw.due !== undefined && raw.due !== "") { if (typeof raw.due !== "string" || !realDay(raw.due)) throw new Refused("A step is due on a day, like 2027-06-30."); step.due = raw.due; }
      if (raw.note !== undefined && raw.note !== "") step.note = block(raw.note, LIMITS.goalStepNote, "The note");
      if (raw.measure !== undefined && raw.measure !== null) {
        const m = raw.measure;
        if (!obj(m) || !MEASURES.includes(m.by) || !Number.isInteger(m.need) || m.need < 1 || m.need > 999) throw new Refused("That step cannot be measured like this.");
        step.measure = { by: m.by, need: m.need, ...(m.of !== undefined && m.of !== "" ? { of: oneLine(m.of, 60, "What is measured") } : {}) };
      }
      return step;
    });
  }
  if (body.situation !== undefined) { if (body.situation !== "" && !SITUATIONS.includes(body.situation)) throw new Refused("Unknown situation."); out.situation = body.situation; }
  if (body.role !== undefined) out.role = oneLine(body.role, LIMITS.goalRole, "The role");
  if (body.hours !== undefined) { if (!Number.isInteger(body.hours) || body.hours < 1 || body.hours > 60) throw new Refused("Hours a week: a number from 1 to 60."); out.hours = body.hours; }
  if (body.phases !== undefined) out.phases = list(body.phases, LIMITS.goalPhases, LIMITS.goalPhase, "Parts of the plan");
  if (body.skills !== undefined) out.skills = list(body.skills, LIMITS.goalSkills, LIMITS.skillName, "Skills");
  if (body.jobId !== undefined) out.jobId = id(body.jobId, "That job is no longer here.");
  if (body.watchId !== undefined) out.watchId = id(body.watchId, "That watch is no longer here.");
  return guard(create ? out : some(out));
}
export function goalStepFields(body) {
  if (typeof body.id !== "string" || !ID.test(body.id) || typeof body.stepId !== "string" || !STEP_ID.test(body.stepId)) throw new Refused("That step is no longer here.", 400);
  return { id: body.id, stepId: body.stepId, done: yesNo(body.done, "Done") };
}

// ---- Application details (apply.mjs) ----
// Questions nobody has to answer to be considered, and numbers that open a bank account. Never kept, never filled.
// The extension has the same line (apps/extension/match.js), and a test keeps the two alike.
export const SENSITIVE = /\b(gender|sex|sexual|pronouns?|transgender|lgbt\w*|race|racial|ethnic\w*|hispanic|latin[oax]|caste|religio\w*|disab\w*|veterans?|marital|pregnan\w*|health|medical|criminal|convict\w*|felony|arrest\w*|date of birth|birth ?date|dob|age|social security|ssn|passport|aadhaa?r|pan (card|number)|national id\w*|tax id\w*|driver'?s? licen[cs]e|bank|iban|card number|password|passcode)\b/i;
const APPLY_LENGTH = { firstName: 80, lastName: 80, email: 160, phone: 40, city: 80, country: 80, linkedin: 300, github: 300, website: 300, notice: 80, payNow: 80, payWanted: 80, permission: 200, relocate: 120 };
const APPLY_WORDS = { firstName: "The first name", lastName: "The last name", email: "The email", phone: "The phone number", city: "The city", country: "The country", linkedin: "The LinkedIn address", github: "The GitHub address",
  website: "The website", notice: "The notice period", payNow: "The pay now", payWanted: "The pay you want", permission: "The permission to work", relocate: "The line about moving" };
export function applyFields(body) {
  const out = {};
  for (const [k, max] of Object.entries(APPLY_LENGTH)) if (body[k] !== undefined) out[k] = oneLine(body[k], max, APPLY_WORDS[k]);
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) throw new Refused("That does not look like an email address.");
  if (out.phone && !/^[+()\d][\d\s().-]{5,}$/.test(out.phone)) throw new Refused("A phone number is digits, with a + and the country first if you like.");
  for (const k of ["linkedin", "github", "website"]) if (out[k]) {
    if (!/^[a-z][a-z0-9+.-]*:/i.test(out[k])) out[k] = `https://${out[k]}`;
    if (!/^https?:\/\/[^\s/@]+\.[^\s]+$/i.test(out[k])) throw new Refused(`${APPLY_WORDS[k]} is a web address, like example.com.`);
  }
  if (body.answers !== undefined) {
    if (!Array.isArray(body.answers) || body.answers.length > LIMITS.applyAnswers || !body.answers.every(obj)) throw new Refused(`Saved answers: up to ${LIMITS.applyAnswers}.`);
    out.answers = body.answers.map((x) => ({ q: oneLine(x.q ?? "", LIMITS.applyQuestion, "A question"), a: block(x.a ?? "", LIMITS.applyAnswer, "An answer") })).filter((x) => x.q || x.a);
    if (out.answers.some((x) => !x.q || !x.a)) throw new Refused("Each saved answer needs the question and the answer.");
    if (out.answers.some((x) => SENSITIVE.test(x.q))) throw new Refused("We do not keep answers about who you are, your health, or id and bank numbers. Answer those on the form yourself, if you want to.");
  }
  return guard(some(out));
}

// ---- Pay (pay.mjs): read by the person alone ----
const PAY_PARTS = { fixed: "The fixed pay", bonus: "The bonus", stock: "The shares", other: "The rest", joining: "The joining bonus", aim: "What you ask for", low: "What is enough", walk: "Where you walk away" };
/** An amount, or null for none. Never a text: "12 lakh" is for the app to turn into a number. */
const amountOf = (v, name) => {
  if (v === null) return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > LIMITS.payMost) throw new Refused(`${PAY_PARTS[name]} is a number, without letters.`);
  return Math.round(v * 100) / 100;
};
const oneOf = (v, list, words) => { if (!list.includes(v)) throw new Refused(words); return v; };
const currencyOf = (v) => { if (typeof v !== "string" || !/^[A-Z]{3}$/.test(v)) throw new Refused("Pick a currency."); return v; };
const countryOf = (v) => { if (typeof v !== "string" || !/^([A-Z]{2})?$/.test(v)) throw new Refused("Pick a country from the list."); return v; };
const familyOf = (v) => { if (typeof v !== "string" || !/^[a-z0-9-]{0,40}$/.test(v)) throw new Refused("Pick a role from the list."); return v; };
function where(body, out) {
  if (body.role !== undefined) out.role = oneLine(body.role, 120, "The role");
  if (body.country !== undefined) out.country = countryOf(body.country);
  if (body.region !== undefined) out.region = oneLine(body.region, 80, "The region");
  if (body.family !== undefined) out.family = familyOf(body.family);
  if (body.years !== undefined) out.years = oneOf(body.years, ["", "0 to 2", "3 to 5", "6 to 10", "11 or more"], "Pick the years of work from the list.");
}
export function payFields(body, { create }) {
  const out = {};
  if (body.since !== undefined || create) {
    if (typeof body.since !== "string" || !realDay(body.since) || body.since < "1950") throw new Refused("Say from which day, like 2026-04-01.");
    out.since = body.since;
  }
  where(body, out);
  if (body.company !== undefined) out.company = oneLine(body.company, LIMITS.companyName ?? 120, "The company");
  if (body.city !== undefined) out.city = oneLine(body.city, 80, "The city");
  if (body.currency !== undefined || create) out.currency = currencyOf(body.currency);
  if (body.per !== undefined || create) out.per = oneOf(body.per, ["year", "month"], "The fixed pay is by the year or by the month.");
  for (const k of ["fixed", "bonus", "stock", "other"]) if (body[k] !== undefined) out[k] = amountOf(body[k], k) ?? "";
  if (create && !(out.fixed > 0)) throw new Refused("Write the fixed pay first.");
  if (!create && out.fixed === "") throw new Refused("Write the fixed pay first.");
  if (body.note !== undefined) out.note = block(body.note, LIMITS.payNote, "The note");
  return guard(create ? out : some(out));
}
export function payNextFields(body) {
  const out = {};
  where(body, out);
  if (body.currency !== undefined) out.currency = body.currency === "" ? "" : currencyOf(body.currency);
  for (const k of ["aim", "low", "walk"]) if (body[k] !== undefined) out[k] = amountOf(body[k], k);
  if (body.found !== undefined) {
    if (!Array.isArray(body.found) || body.found.length > LIMITS.payFound || !body.found.every(obj)) throw new Refused(`Figures you found: up to ${LIMITS.payFound}.`);
    out.found = body.found.map((x) => {
      const url = oneLine(x.url ?? "", 500, "The link"), one = { label: oneLine(x.label ?? "", 120, "What the figure is"), url, currency: currencyOf(x.currency), per: oneOf(x.per, ["year", "month", "hour"], "A figure is by the year, the month or the hour."), low: amountOf(x.low, "low"), high: amountOf(x.high ?? x.low, "aim") };
      if (!one.label || !(one.low > 0) || one.high < one.low) throw new Refused("A figure needs a name, and a lower amount that is not above the higher one.");
      if (!/^https:\/\/[^\s/@]+\.[^\s]+$/i.test(url)) throw new Refused("Say where the figure is from, with a link that starts with https.");
      return one;
    });
  }
  return guard(some(out));
}
export function payOfferFields(body) {
  if (typeof body.jobId !== "string" || !ID.test(body.jobId)) throw new Refused("That job is no longer here.", 400);
  if (body.remove === true) return { jobId: body.jobId, remove: true };
  const out = { jobId: body.jobId, currency: currencyOf(body.currency), per: oneOf(body.per, ["year", "month"], "The fixed pay is by the year or by the month.") };
  for (const k of ["fixed", "bonus", "stock", "other", "joining"]) { const n = amountOf(body[k] ?? null, k); if (n !== null) out[k] = n; }
  if (!(out.fixed > 0)) throw new Refused("Write the fixed pay of the offer first.");
  if (body.answerBy) { if (typeof body.answerBy !== "string" || !realDay(body.answerBy)) throw new Refused("The day to answer by is a day, like 2027-02-10."); out.answerBy = body.answerBy; }
  if (body.note) out.note = block(body.note, LIMITS.payNote, "The note");
  return guard(out);
}

// ---- Strengths, and what the person works on (skills.mjs): their own notes, read by nobody else ----
export const STRENGTH_KINDS = ["strength", "work"];
export function strengthFields(body, { create }) {
  const out = {};
  if (body.kind !== undefined || create) {
    if (!STRENGTH_KINDS.includes(body.kind)) throw new Refused("Unknown kind.");
    out.kind = body.kind;
  }
  if (body.title !== undefined || create) {
    out.title = oneLine(body.title ?? "", LIMITS.strengthTitle, "The first line");
    if (!out.title) throw new Refused("Write what it is first.");
  }
  if (body.text !== undefined) out.text = block(body.text, LIMITS.strengthText, "The text");
  if (body.doing !== undefined) out.doing = block(body.doing, LIMITS.strengthText, "What you do about it");
  if (body.skills !== undefined) out.skills = list(body.skills, LIMITS.strengthSkills, LIMITS.skillName, "Skills");
  if (body.proof !== undefined) {   // the words of the entry are kept with it, so the proof stays when the entry is changed
    if (!Array.isArray(body.proof) || body.proof.length > LIMITS.strengthProof || !body.proof.every(obj)) throw new Refused(`Proof: up to ${LIMITS.strengthProof} lines.`);
    out.proof = body.proof.map((p) => {
      const one = { text: oneLine(p.text ?? "", LIMITS.evidenceLine, "A line of proof"), date: p.date ? p.date : "", entryId: id(p.entryId ?? "", "That entry is no longer here.") };
      if (!one.text) throw new Refused("A line of proof needs some words.");
      if (one.date && !realDay(one.date)) throw new Refused("That date is not one we can use.");
      return one;
    });
  }
  return guard(create ? out : some(out));
}

// ---- Upskill (upskill.mjs): what the person is learning or getting certified in ----
export const UPSKILL_KINDS = ["skill", "certificate"];
export const UPSKILL_STATUSES = ["planned", "doing", "done"];
export const REASON_KINDS = ["job", "watch", "goal", "self"];
/** A day from 1950 to 30 years ahead, or "". With `months`, 2027-06 will do. */
function ahead(v, what, months = false) {
  if (v === "") return "";
  const ok = typeof v === "string" && (realDay(v) || (months && /^\d{4}-(0[1-9]|1[0-2])$/.test(v))) && v >= "1950" && Number(v.slice(0, 4)) <= new Date().getUTCFullYear() + 30;
  if (!ok) throw new Refused(`${what} is a day${months ? " or a month, like 2027-06-30 or 2027-06" : ", like 2027-06-30"}.`);
  return v;
}
function lines(v, max, what) {
  if (!Array.isArray(v) || v.length > max || !v.every(obj)) throw new Refused(`${what}: a list of up to ${max}.`);
  return v.map((raw) => {
    const one = { text: oneLine(raw.text ?? "", LIMITS.upskillLine, `One of the ${what.toLowerCase()}`) };
    if (!one.text) throw new Refused(`${what}: each needs some words.`);
    if (raw.id !== undefined) { if (typeof raw.id !== "string" || !STEP_ID.test(raw.id)) throw new Refused("That line is no longer here.", 400); one.id = raw.id; }
    if (raw.done !== undefined) one.done = yesNo(raw.done, "Done");
    return one;
  });
}
const hoursOf = (v, max) => { if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max) throw new Refused(`Hours are a number from 0 to ${max}.`); return Math.round(v * 4) / 4; };
export function upskillFields(body, { create }) {
  const out = {};
  if (body.name !== undefined || create) {
    out.name = oneLine(body.name ?? "", LIMITS.upskillName, "The name");
    if (!out.name) throw new Refused("Write what you want to learn first.");
  }
  if (body.kind !== undefined || create) {
    out.kind = body.kind ?? "skill";
    if (!UPSKILL_KINDS.includes(out.kind)) throw new Refused("It is a skill or a certificate.");
  }
  if (body.skillId !== undefined) {
    if (typeof body.skillId !== "string" || (body.skillId !== "" && !SKILL_ID.test(body.skillId))) throw new Refused("That skill is no longer here.");
    out.skillId = body.skillId;
  }
  if (body.reasons !== undefined) {
    if (!Array.isArray(body.reasons) || body.reasons.length > LIMITS.upskillReasons || !body.reasons.every(obj)) throw new Refused(`Reasons: a list of up to ${LIMITS.upskillReasons}.`);
    out.reasons = body.reasons.map((r) => {
      if (!REASON_KINDS.includes(r.kind)) throw new Refused("Unknown kind of reason.");
      const label = oneLine(r.label ?? "", LIMITS.upskillReason, "A reason"), ref = id(r.id ?? "", "That reason points at nothing.");
      if (!label) throw new Refused("A reason needs some words.");
      return ref ? { kind: r.kind, id: ref, label } : { kind: r.kind, label };
    });
  }
  if (body.status !== undefined) {
    if (!UPSKILL_STATUSES.includes(body.status)) throw new Refused("Unknown status.");
    out.status = body.status;
  }
  if (body.target !== undefined) out.target = ahead(body.target, "The target", true);
  if (body.examDate !== undefined) out.examDate = ahead(body.examDate, "The exam date");
  if (body.steps !== undefined) out.steps = lines(body.steps, LIMITS.upskillSteps, "Steps");
  if (body.topics !== undefined) out.topics = lines(body.topics, LIMITS.upskillTopics, "Topics");
  if (body.links !== undefined) out.links = list(body.links, LIMITS.upskillLinks, LIMITS.linkLength, "Links").map((l) => webLink(l, "The link"));
  if (body.provider !== undefined) out.provider = oneLine(body.provider, LIMITS.upskillProvider, "Who gives it");
  if (body.hours !== undefined) out.hours = body.hours === null || body.hours === "" ? "" : hoursOf(body.hours, 10000);
  if (body.result !== undefined) {
    if (!["", "passed", "failed"].includes(body.result)) throw new Refused("The result is passed or failed.");
    out.result = body.result;
  }
  if (body.practice !== undefined) {   // what was practised, a line a time
    if (!Array.isArray(body.practice) || body.practice.length > LIMITS.upskillPractice || !body.practice.every(obj)) throw new Refused(`The practice log: up to ${LIMITS.upskillPractice} lines.`);
    out.practice = body.practice.map((p) => {
      const one = { date: ahead(p.date ?? "", "A day of practice"), text: oneLine(p.text ?? "", LIMITS.upskillLine, "A line of practice"), ...(p.hours === undefined || p.hours === null ? {} : { hours: hoursOf(p.hours, 24) }) };
      if (!one.date || !one.text) throw new Refused("A line of practice needs a day and some words.");
      return one;
    });
  }
  if (body.notes !== undefined) out.notes = block(body.notes, LIMITS.upskillNotes, "The notes");
  return guard(create ? out : some(out));
}

const UNSEEN = /[\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;   // marks nobody sees, that can turn text around or hide a letter
/** A card for the project board. Everything on it is public, so nothing is guessed: each part is there or the card is refused. The link is checked in listings.mjs. */
export function listingFields(body) {
  const text = (v, max, what) => oneLine(typeof v === "string" ? v.replace(UNSEEN, "") : v, max, what);
  const out = { name: text(body.name, LIMITS.listingName, "The name"), line: text(body.line, LIMITS.listingLine, "The line about it"), link: text(body.link, LIMITS.listingLink, "The link"), icon: body.icon, showPage: body.showPage === true };
  if (!out.name) throw new Refused("Give the project a name.");
  if (!out.line) throw new Refused("Say in one line what it is.");
  if (!MARKS.includes(out.icon)) throw new Refused("Pick a picture from the list.");
  out.tech = list(body.tech ?? [], LIMITS.listingTech, LIMITS.listingTechLength, "Technologies").map((t) => t.replace(UNSEEN, "")).filter(Boolean);
  return guard(out);
}
