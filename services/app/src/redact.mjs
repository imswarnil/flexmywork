// Stand-in names: what an assistant reads in place of the names a person does not want to give away, and
// the way back when it writes. Used by the Claude connector on everything that leaves (mcp/gate.mjs) and by
// the preview on the Connect page, so both show the same.
//
// Two kinds of thing are replaced:
//   names    confidential companies, their projects, and the words on the person's own list. Each has one
//            steady stand-in, and a stand-in can be turned back into the name.
//   shapes   email addresses, phone numbers, long numbers, keys, and money when asked for. These become a
//            mark such as "[email hidden]", which cannot be turned back.
// Everything is found in one pass over the original text, so a stand-in is never itself replaced.
// It catches what it knows. It cannot catch a name nobody told it, a nickname or a misspelling.
import { SECRETS, LONG } from "./check.mjs";
import { ID } from "./store.mjs";

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
const UNSEEN = "[\\u00ad\\u200b-\\u200d\\u2060\\ufeff]*";   // characters nobody sees, which would split a name for us and for no reader
const LETTER = /[\p{L}\p{N}\p{M}]/u;
// scripts written without spaces: there is no "whole word" to look for beside such a letter
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const tidy = (s) => String(s ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
/** What makes two spellings the same name: "Acme Freight", "acme-freight" and "ACMEFREIGHT". */
function keyOf(s) {
  const low = tidy(s).toLowerCase().replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, ""), bare = low.replace(/[^\p{L}\p{N}\p{M}]/gu, "");
  return bare.length >= 5 ? bare : low;   // "C++" and "C" are two names
}

/** The pattern that finds one name as a whole word, whatever its capitals and whatever joins its words. */
function pattern(name, { loose = true } = {}) {
  const chars = [...tidy(name)];
  const gap = loose && keyOf(name).length >= 5 ? "(?:%20|[^\\p{L}\\p{N}\\n]){0,3}" : null;
  let out = "", at = 0;
  while (at < chars.length) {
    const inside = at > 0 && !LETTER.test(chars[at]) && chars.slice(at).some((c) => LETTER.test(c)) && chars.slice(0, at).some((c) => LETTER.test(c));
    if (inside) {
      let end = at;
      while (end < chars.length && !LETTER.test(chars[end])) end += 1;
      out += gap ?? (chars.slice(at, end).join("").trim() ? chars.slice(at, end).map((c) => (c === " " ? "\\s+" : literal(c))).join("") : "(?:%20|[\\s_+-])+");
      at = end;
    } else { out += literal(chars[at]) + (at < chars.length - 1 ? UNSEEN : ""); at += 1; }
  }
  const edge = (c, side) => (LETTER.test(c) && !NO_SPACES.test(c) ? (side < 0 ? "(?<![\\p{L}\\p{N}\\p{M}])" : "(?![\\p{L}\\p{N}\\p{M}])") : "");
  return `${edge(chars[0], -1)}${out}${edge(chars.at(-1), 1)}`;
}
const longestFirst = (a, b) => b.length - a.length;

// ---- Shapes ----
const N = "\\p{Nd}", CUT = "[\\s().\\/-]";
const digits = (s) => (s.match(/\p{Nd}/gu) || []).length;
const KEEP = /\b\d{8}T\d{9}Z-[0-9a-f]{12}\b|\b(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g;   // our own ids, and days: never a phone number
const OWN = /\d{8}T\d{9}Z-[0-9a-f]{12}(?![0-9A-Za-z])/g;   // an id of ours in an address ("project=<id>") is no key: what is left without it is judged
export const MARK = { email: "[email hidden]", key: "[key hidden]", phone: "[phone hidden]", number: "[number hidden]", money: "[amount hidden]" };
const EMAIL = /(?<![\p{L}\p{N}._%+'-])[\p{L}\p{N}._%+'-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const KEYS = [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, ...SECRETS.map((re) => new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))];
const NUMBERS = [
  [new RegExp(`\\p{L}{2}${N}{2}(?:${N}|[A-Z]){11,30}(?![\\p{L}${N}])`, "gu"), () => MARK.number],               // a bank account number written together
  [new RegExp(`${N}{9,}`, "gu"), () => MARK.number],                                                          // a long number: a card, an account, an id
  [new RegExp(`(?<![\\p{L}${N}])[A-Z]{5}${N}{4}[A-Z](?![\\p{L}${N}])`, "gu"), () => MARK.number],              // a tax id
  [new RegExp(`(?<![\\p{L}${N}])${N}{3}-${N}{2}-${N}{4}(?!${N})`, "gu"), () => MARK.number],                   // a social security number
  // digits in groups: seven or more after a "+" or a word like "call", ten or more anywhere
  [new RegExp(`(?<![\\p{L}${N}.,])[+(]?${N}(?:${CUT}{0,3}${N}){6,}(?![\\p{L}${N}])`, "gu"), (s) => {
    const n = digits(s);
    if (/^\+/.test(s)) return n <= 15 ? MARK.phone : MARK.number;
    return n >= 13 ? MARK.number : n >= 10 ? MARK.phone : null;
  }],
  [new RegExp(`(?<=(?<!\\p{L})(?:tel|phone|mobile|cell|call|called|ring|whatsapp|fax)[^\\p{L}${N}]{0,4}(?:(?:me|us|him|her|them|on|at|is|no|number)[^\\p{L}${N}]{1,3}){0,2})[+(]?${N}(?:${CUT}{0,2}${N}){5,}`, "giu"), () => MARK.phone],
];
const CURRENCY = "USD|EUR|GBP|INR|JPY|CNY|AUD|CAD|CHF|SGD|AED|BRL|ZAR|NZD|SEK|NOK|DKK|PLN|Rs\\.?|US\\$|A\\$|C\\$";
const SCALE = "k|m|mn|bn|b|cr|crores?|lakhs?|lacs?|lpa|thousand|million|billion|trillion";
const MONEY = [
  new RegExp(`(?:(?<![\\p{L}])(?:${CURRENCY})|\\p{Sc})\\s?${N}[${N}.,]*(?:\\s?(?:${SCALE})(?!\\p{L}))?`, "giu"),
  new RegExp(`(?<![${N}\\p{L}]|${N}[.,])${N}[${N}.,]*\\s?(?:(?:${SCALE})\\s)?(?:\\p{Sc}|(?:${CURRENCY}|dollars?|euros?|pounds?|rupees?|yen|lpa|crores?|lakhs?|lacs?)(?!\\p{L}))`, "giu"),
];
const HIDDEN = new RegExp(Object.values(MARK).map(literal).join("|"), "i");
/** Does this text hold one of our marks? Such text must not be saved over the real words. */
export const holdsMark = (text) => HIDDEN.test(text);

/** Runs `fn` over every text in a value, however deep. Keys are ours and stay. */
export function walk(value, fn) {
  if (typeof value === "string") return fn(value);
  if (Array.isArray(value)) return value.map((v) => walk(v, fn));
  if (value instanceof Cut) return value.fill(fn(value.text));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, walk(v, fn)]));
  return value;
}
/** A text to be shortened, or given a part at a time, only after names are replaced: cutting first could leave half a name. */
export class Cut {
  constructor(text, max, part) { this.text = String(text ?? ""); this.max = max; this.part = part; }
  fill(text) {
    if (text.length <= this.max && !(this.part > 1)) return text;
    if (this.part === undefined) return `${text.slice(0, this.max - 1).trimEnd()}…`;
    const parts = Math.max(1, Math.ceil(text.length / this.max));
    if (this.part > parts) return `There is no part ${this.part}: there ${parts === 1 ? "is one part" : `are ${parts} parts`}.`;
    return `${text.slice((this.part - 1) * this.max, this.part * this.max)}\n[part ${this.part} of ${parts}${this.part < parts ? `, ask for part ${this.part + 1} for more` : ""}]`;
  }
}

/** A, B, ... Z, AA, AB: the letter of a company. */
export function letters(n) { let s = ""; for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; }
const LABEL = { client: "Client", person: "Person", project: "Project", other: "Name" };
export const HIDE_KINDS = Object.keys(LABEL);
/** The first free stand-in of a kind: "Client 1", "Person 2". `taken(text)` says whether one is in use. */
export function freeName(kind, taken) { for (let n = 1; ; n += 1) { const as = `${LABEL[kind] || LABEL.other} ${n}`; if (!taken(as)) return as; } }

/**
 * Everything needed to replace names and to turn them back.
 *   companies, projects   the person's rows
 *   hide                  their list: [{ word, as, kind }]
 *   given                 letters handed out before: { <company id>: "A", <project id>: "A1" }. A stand-in never changes once it is given.
 *   money                 also hide amounts of money
 * Answers { mask, unmask, given, changed, names }: `given` is the map to keep, `changed` says it grew.
 */
export function redactor({ companies = [], projects = [], hide = [], given = {}, money = false } = {}) {
  const secret = companies.filter((c) => c.confidential === true).sort((a, b) => (a.id < b.id ? -1 : 1));
  const theirs = projects.filter((p) => secret.some((c) => c.id === p.companyId)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const real = [...secret, ...theirs].map((x) => x.name).concat(hide.map((h) => h.word)).filter((n) => tidy(n));
  const lowerReal = new Set([...companies, ...projects].map((x) => tidy(x.name).toLowerCase()).concat(hide.map((h) => tidy(h.word).toLowerCase())));
  const patterns = [...new Map(real.map((n) => [keyOf(n), pattern(n)])).values()];
  const tells = patterns.length ? new RegExp(patterns.join("|"), "iu") : null;   // does a stand-in give a real name away?
  const used = new Set();
  const free = (as) => !!as && !used.has(as.toLowerCase()) && !lowerReal.has(as.toLowerCase());
  const take = (as) => { used.add(as.toLowerCase()); return as; };

  const next = { ...given }, names = [];
  // the person's own list first: those stand-ins were chosen by them, or shown to them when they were made
  const listed = hide.filter((h) => tidy(h.word)).map((h) => {
    const own = tidy(h.as), as = free(own) && !tells?.test(own) ? own : freeName(h.kind, (x) => !free(x));
    return { kind: h.kind || "other", name: tidy(h.word), as: take(as) };
  });
  let at = 0;
  const first = new Map();   // two jobs at one confidential company are one name
  for (const c of secret) {
    const same = first.get(keyOf(c.name));
    if (same) { next[c.id] ||= next[same.id]; continue; }
    first.set(keyOf(c.name), c);
    if (!next[c.id]) {
      const inUse = new Set(Object.values(next));
      while (inUse.has(letters(at)) || !free(`Company ${letters(at)}`)) at += 1;
      next[c.id] = letters(at);
    }
    const alias = tidy(c.alias), own = alias.length > 2 && free(alias) && !tells?.test(alias);
    names.push({ kind: "company", id: c.id, name: tidy(c.name), as: take(own ? alias : `Company ${next[c.id]}`) });
  }
  for (const p of theirs) {
    if (!next[p.id]) {
      const inUse = new Set(Object.values(next));
      let n = 1;
      while (inUse.has(`${next[p.companyId]}${n}`) || !free(`Project ${next[p.companyId]}${n}`)) n += 1;
      next[p.id] = `${next[p.companyId]}${n}`;
    }
    names.push({ kind: "project", id: p.id, companyId: p.companyId, name: tidy(p.name), as: take(`Project ${next[p.id]}`) });
  }
  names.push(...listed);

  const byKey = new Map();
  for (const n of names) if (!byKey.has(keyOf(n.name))) byKey.set(keyOf(n.name), n);
  const findable = [...byKey.values()].filter((n) => tidy(n.name).length > 1).sort((a, b) => longestFirst(a.name, b.name));
  const find = findable.length ? new RegExp(findable.map((n) => pattern(n.name)).join("|"), "giu") : null;
  const single = findable.map((n) => [new RegExp(`^(?:${pattern(n.name)})$`, "iu"), n]);
  const nameFor = (text) => byKey.get(keyOf(text.replace(/%20/g, " "))) || single.find(([re]) => re.test(text))?.[1];

  function spans(text) {
    const out = [], keep = [...text.matchAll(KEEP)].map((m) => [m.index, m.index + m[0].length]);
    const add = (start, end, to, fixed) => out.push({ start, end, to, fixed });
    if (find) for (const m of text.matchAll(find)) { const n = nameFor(m[0]); add(m.index, m.index + m[0].length, n ? n.as : "[name hidden]", false); }
    for (const re of KEYS) for (const m of text.matchAll(re)) add(m.index, m.index + m[0].length, MARK.key, true);
    for (const m of text.matchAll(LONG)) if (m[0].replace(OWN, " ").match(LONG)?.some((run) => /[a-z]/.test(run) && /[A-Z]/.test(run) && /[0-9]/.test(run))) add(m.index, m.index + m[0].length, MARK.key, true);
    for (const m of text.matchAll(EMAIL)) add(m.index, m.index + m[0].length, MARK.email, true);
    for (const [re, says] of NUMBERS) for (const m of text.matchAll(re)) {
      const end = m.index + m[0].length;
      if (keep.some(([a, b]) => m.index < b && end > a)) continue;
      const to = says(m[0]);
      if (to) add(m.index, end, to, true);
    }
    if (money) for (const re of MONEY) for (const m of text.matchAll(re)) add(m.index, m.index + m[0].length, MARK.money, true);
    return out.sort((a, b) => a.start - b.start || b.end - a.end || Number(a.fixed) - Number(b.fixed));
  }
  /** The text with names and shapes replaced. */
  function mask(input) {
    if (typeof input !== "string" || !input) return input;
    const text = input.normalize("NFC");
    const whole = byKey.get(keyOf(text));
    if (whole && tidy(text).toLowerCase() === whole.name.toLowerCase()) return whole.as;   // the name and nothing else, however short it is
    const joined = [];
    for (const s of spans(text)) {
      const last = joined.at(-1);
      if (!last || s.start >= last.end) { joined.push({ ...s }); continue; }
      if (s.end <= last.end) continue;   // inside one that is already replaced
      last.to = last.fixed ? last.to : s.fixed ? s.to : `${last.to} ${s.to}`;   // two that overlap: nothing of either may be left over
      last.fixed ||= s.fixed; last.end = s.end;
    }
    let out = "", from = 0;
    for (const s of joined) { out += text.slice(from, s.start) + s.to; from = s.end; }
    return out + text.slice(from);
  }

  const back = names.filter((n) => n.as).sort((a, b) => longestFirst(a.as, b.as));
  const backs = back.length ? new RegExp(back.map((n) => `(?<![\\p{Script=Latin}\\p{N}])${literal(n.as)}(?![\\p{Script=Latin}\\p{N}])`).join("|"), "gu") : null;
  const realOf = new Map(back.map((n) => [n.as, n.name]));
  /** Turns exact stand-ins back into the real names. */
  const unmask = (text) => (typeof text === "string" && backs ? text.replace(backs, (as) => realOf.get(as)) : text);
  return { mask, unmask, given: next, changed: Object.keys(next).length !== Object.keys(given).length, names };
}
