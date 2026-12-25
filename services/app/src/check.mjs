// What a request may hold. Every field is trimmed and checked here, and nothing else is kept: a field
// this file does not name never reaches the table. A refusal is a plain line the app shows as it is.
import { LIMITS } from "./limits.mjs";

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

function oneLine(v, max, what) {
  if (typeof v !== "string") throw new Refused(`${what} must be text.`);
  const out = line(v);
  if (out.length > max) throw new Refused(`${what} is too long. Keep it under ${max} characters.`);
  return out;
}

function tags(v) {
  if (!Array.isArray(v)) throw new Refused("Tags must be a list.");
  const out = [];
  for (const raw of v) {
    if (typeof raw !== "string") throw new Refused("A tag must be text.");
    const tag = raw.trim().replace(/^#+/, "").toLowerCase();
    if (!tag) continue;
    if (tag.length > LIMITS.tagLength || !/^[\p{L}\p{N}_-]+$/u.test(tag)) throw new Refused(`A tag is letters, numbers and dashes, up to ${LIMITS.tagLength} characters.`);
    if (!out.includes(tag)) out.push(tag);
  }
  if (out.length > LIMITS.tags) throw new Refused(`An entry can have up to ${LIMITS.tags} tags.`);
  return out;
}

function links(v) {
  if (!Array.isArray(v)) throw new Refused("Links must be a list.");
  const out = v.map((l) => oneLine(l, LIMITS.linkLength, "A link")).filter(Boolean);
  if (out.length > LIMITS.links) throw new Refused(`An entry can have up to ${LIMITS.links} links.`);
  return out;
}

function date(v) {
  const ok = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
    && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
  // tomorrow is allowed: the person's day can be ahead of the server's (UTC)
  if (!ok || v < "1950-01-01" || v > new Date(Date.now() + 86400000).toISOString().slice(0, 10)) throw new Refused("That date is not one we can use.");
  return v;
}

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
  if (body.date !== undefined) out.date = date(body.date);
  if (body.private !== undefined) {
    if (typeof body.private !== "boolean") throw new Refused("Private is yes or no.");
    out.private = body.private;
  }
  if (looksSecret([out.text, out.project, ...(out.tags || []), ...(out.links || [])].filter(Boolean).join("\n"))) throw new Refused(SECRET_LINE);
  return out;
}

/** The name and headline that were sent, checked. */
export function profileFields(body) {
  const out = {};
  if (body.name !== undefined) out.name = oneLine(body.name, LIMITS.name, "The name");
  if (body.headline !== undefined) out.headline = oneLine(body.headline, LIMITS.headline, "The headline");
  if (out.name === undefined && out.headline === undefined) throw new Refused("Nothing to save.", 400);
  if (looksSecret(`${out.name || ""}\n${out.headline || ""}`)) throw new Refused(SECRET_LINE);
  return out;
}
