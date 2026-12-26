// A resume's plain text in, a best-effort structure out, by plain rules: headings, dates, bullets and the
// words in resume-words.mjs. No model is asked. It is a first draft for the person to correct, so every
// part says how sure we are of it ("sure", "check", "none") and which line it was read from, and when in
// doubt a part is marked rather than made up. Nothing here is saved or logged.
//
// No imports but the word list, so the app runs this same file in the browser for a guest.
//
//   readResume(text)   everything, with how sure we are and the lines (the import review)
//   parseResume(text)  the same reading as plain values (the older resume routes)
import { SECTIONS, SUB, LABELS, MONTHS, MONTH, NOW, TITLE, ORG, MODES, CITY, LAND, STATE, TERMS, SCHOOL, DEGREE, TONGUES, DID } from "./resume-words.mjs";

const F = (value = "", sure = value ? "sure" : "none", line = null) => ({ value, sure: value ? sure : "none", line });
const norm = (s) => s.replace(/\s+/g, " ").trim();

// ---- Lines ----
const LIGATURES = { "ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl" };
const clean = (s) => s.normalize("NFC").replace(/[ﬀ-ﬄ]/g, (c) => LIGATURES[c]).replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, " ").replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, "").replace(/ {160,}/g, " ".repeat(160)).trimEnd();
const GLYPH = "[•●▪■◦‣·∙*➢➤▸►▶>✓✔★❖◆◇□○➔→»¤§\uf0b7\uf0a7\uf0d8\uf076]";
const BULLET = new RegExp(`^\\s*(?:${GLYPH}+\\s*|[–—-]\\s+|\\(?\\d{1,2}[.)]\\s+|o\\s+(?=[A-Z]))(?=\\S)`);
const LONE = new RegExp(`^\\s*(?:${GLYPH}|[–—-]|o)\\s*$`);
const PAGE = /^(?:page\s*)?\d+\s*(?:of|\/)\s*\d+$|^page\s*\d+$|^-\s*\d+\s*-$/i;
/** "E X P E R I E N C E" as one word. */
const unspace = (s) => (/^(?:\S ){2,}\S$/.test(s.replace(/\s{2,}/g, " ")) && /^\p{L}(?: \p{L}){2,}/u.test(s) ? s.split(/\s{2,}/).map((w) => w.replace(/\s/g, "")).join(" ") : s);

const LONGEST = 600;
function linesOf(text) {
  const out = [];
  let mark = null;
  String(text).split(/\r\n?|\n/).forEach((raw, n) => {
    const whole = clean(raw), s = whole.trim();
    if (PAGE.test(s)) return;                                   // a page's number is not part of the resume
    if (LONE.test(whole) && s) { mark = n; return; }            // a bullet alone on its line belongs to the next one
    const l = { n, raw: whole.replace(/\t/g, "    "), text: unspace(s), tabs: /\S\t+\S|\S {3,}\S/.test(whole) };
    if (mark !== null && s) { l.raw = `• ${l.raw}`; l.text = `• ${l.text}`; mark = null; }
    if (s.length <= LONGEST) { out.push(l); return; }
    // One endless line (text with its line ends lost): cut between words, so no pattern has to walk all of it.
    for (const part of whole.match(new RegExp(`.{1,${LONGEST}}(?:\\s|$)|.{${LONGEST}}`, "gu")) || []) out.push({ ...l, raw: part, text: part.trim() });
  });
  return out.slice(0, 4000);
}

const words = (s) => s.split(/\s+/).filter(Boolean);
const plain = (s) => unspace(s).replace(/^[^\p{L}]+|[^\p{L})]+$/gu, "").replace(/&/g, " and ").replace(/[/|+]/g, " and ").replace(/[’]/g, "'").replace(/\s+/g, " ").toLowerCase().trim();
function kindOf(text) {
  const p = plain(text.replace(/\s*\([^()]*\)\s*:?\s*$/, ""));
  if (!p || p.length > 45) return null;
  return SECTIONS.find(([, re]) => re.test(p))?.[0] || null;
}
const isCaps = (s) => /\p{Lu}/u.test(s) && !/\p{Ll}/u.test(s);

/**
 * Two columns laid side by side in the text, as some PDFs and pasted text come out: each side is read on
 * its own, left then right. Only when both sides have a section heading of their own, so a column of
 * dates is never taken for a second page.
 */
function unfold(lines) {
  const cuts = new Map();
  for (const l of lines) for (const m of l.raw.matchAll(/\S( {3,})(?=\S)/g)) { const at = m.index + 1 + m[1].length; cuts.set(at, (cuts.get(at) || 0) + 1); }
  for (const [at, n] of [...cuts].sort((a, b) => b[1] - a[1]).slice(0, 4)) {
    if (n < 4 || at < 12) break;
    const alone = (l) => l.raw.length > at && !l.raw.slice(0, at).trim();
    const split = (l) => l.raw.length > at && /\s{2}$/.test(l.raw.slice(0, at)) && /\S/.test(l.raw[at] || "");
    const both = lines.filter((l) => split(l) || alone(l));
    const right = both.map((l) => ({ ...l, raw: l.raw.slice(at), text: l.raw.slice(at).trim() }));
    const left = lines.filter((l) => l.raw.slice(0, at).trim());
    if (!right.some((l) => kindOf(l.text)) || left.filter((l) => kindOf(l.raw.slice(0, at))).length < 1) continue;
    const first = lines.findIndex((l) => split(l) || alone(l));
    let last = lines.length - 1;
    while (last > first && lines[last].text && !split(lines[last]) && !alone(lines[last]) && lines[last].raw.length > at) last -= 1;
    const part = lines.slice(first, last + 1), crossing = part.filter((l) => l.raw.length > at + 1 && !split(l) && !alone(l)).length;
    if (crossing > part.length * 0.12) continue;
    const L = part.map((l) => { const raw = l.raw.length > at && (split(l) || alone(l)) ? l.raw.slice(0, at).replace(/\s+$/, "") : l.raw; return { ...l, raw, text: unspace(raw.trim()), tabs: /\S {3,}\S/.test(raw) }; });
    const R = part.map((l) => { const raw = split(l) || alone(l) ? l.raw.slice(at) : ""; return { ...l, raw, text: unspace(raw.trim()), tabs: /\S {3,}\S/.test(raw) }; });
    return [...lines.slice(0, first), { n: -1, raw: "", text: "", edge: true }, ...L, { n: -1, raw: "", text: "", edge: true }, ...R, { n: -1, raw: "", text: "", edge: true }, ...lines.slice(last + 1)];
  }
  return lines;
}

// ---- Dates ----
const YEAR = "(?<!\\d)(?:19|20)\\d{2}(?!\\d)";
const POINT = `(?:(?:\\d{1,2}(?:st|nd|rd|th)?\\.?\\s+)?(?<!\\p{L})(?:${MONTH})(?!\\p{L})\\.?(?:(?<=\\p{L}{4}),)?\\s*(?:\\d{1,2}(?:st|nd|rd|th)?,\\s+)?(?:[-/ ]\\s*)?(?:${YEAR}|['’]?\\d{2}(?!\\d))`
  + `|(?:spring|summer|autumn|fall|winter)\\s+${YEAR}|(?<!\\d)\\d{1,2}[/.-]\\d{1,2}[/.-]${YEAR}|${YEAR}-\\d{2}-\\d{2}(?!\\d)|(?<!\\d)\\d{1,2}\\s?[/.-]\\s?${YEAR}|(?<!\\d)(?:0[1-9]|1[0-2])/\\d{2}(?!\\d)`
  + `|(?<!\\d)(?:19|20)\\d{2}年(?:\\d{1,2}月)?|${YEAR}[/.-](?:0?[1-9]|1[0-2])(?![\\d])|${YEAR}|(?<!\\w)['’]\\d{2}(?!\\d))`;
const TO = "\\s*(?:-{1,2}|–|—|−|~|→|\\bto\\b|\\buntil\\b|\\btill\\b|\\bbis\\b|\\bau\\b|\\bà\\b|\\ba\\b|\\bal\\b|\\baté\\b|\\btot\\b)\\s*";
const LEAD = "(?:(?:from|since|du|de|von|seit|depuis|desde|dal)\\s+)?";
const LASTS = "(?:\\s*[,·|]?\\s*\\(?(?:(?:approx\\.?\\s*)?\\d+(?:\\.\\d+)?\\+?\\s*(?:years?|yrs?|months?|mos?|weeks?)\\.?,?\\s*(?:and\\s*)?)+\\)?)?";
const RANGE = new RegExp(`[([]?\\s*${LEAD}(${POINT})${TO}(${POINT}|(?<!\\p{L})(?:${NOW})(?!\\p{L}))\\s*[)\\]]?${LASTS}`, "iu");
const HALF = new RegExp(`[([]?(?<!\\p{L})(${MONTH})\\.?${TO}((?:${MONTH})\\.?,?\\s*(?:${YEAR}|['’]\\d{2}))[)\\]]?${LASTS}`, "iu");       // Jun - Aug 2019
const SHORT = new RegExp(`[([]?(${YEAR})\\s?[-–/]\\s?(\\d{2})(?![\\d/.-])[)\\]]?${LASTS}`, "iu");                                         // 2019-21
const OPEN = new RegExp(`[([]?(?:since|seit|depuis|desde)\\s+(${POINT})[)\\]]?|[([]?(${POINT})\\s*(?:-|–|—|onwards?|onward)\\s*[)\\]]?$`, "iu");   // Since 2020, 2020 onwards
const SINGLE = new RegExp(`[([]?(?:(?:passed|graduated|completed|expected|class of|in)\\s*:?\\s+)?(${POINT})[)\\]]?`, "iu");
const LASTED = /^\(?(?:\d+(?:\.\d+)?\+?\s*(?:years?|yrs?|months?|mos?)\.?,?\s*(?:and\s*)?)+\)?$/i;

const thisYear = () => new Date().getUTCFullYear();
const SEASON = { spring: "03", summer: "06", autumn: "09", fall: "09", winter: "12" };
const y4 = (two) => `${Number(two) <= (thisYear() % 100) + 1 ? 20 : 19}${two}`;
/** A date as written, as 2021-03 or 2021. Anything else (Present) as "". */
export function when(text, near = "") {
  const t = String(text).toLowerCase().trim();
  if (new RegExp(`^(?:${NOW})$`, "iu").test(t)) return "";
  const season = t.match(/^(spring|summer|autumn|fall|winter)\s+(\d{4})/);
  if (season) return `${season[2]}-${SEASON[season[1]]}`;
  const word = (t.match(/\p{L}+/gu) || []).map((w) => MONTHS.findIndex((re) => re.test(w))).find((i) => i >= 0);
  let year = t.match(/(?<!\d)(?:19|20)\d{2}(?!\d)/)?.[0] || "", month = word === undefined ? 0 : word + 1;
  if (!year) { const two = t.match(/['’](\d{2})(?!\d)/)?.[1] || t.match(/(?:\p{L}|[-/ .])(\d{2})$/u)?.[1]; if (two) year = y4(two); }
  if (!year) return near ? `${near.slice(0, 4)}${month ? `-${String(month).padStart(2, "0")}` : ""}` : "";
  if (!month) {
    const full = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}$/);
    if (full) month = Number(full[2]) <= 12 ? Number(full[2]) : Number(full[1]);          // day first, as most of the world writes it
    else month = Number(t.match(/^\d{4}-(\d{2})-\d{2}$/)?.[1] || t.match(/^(\d{1,2})\s?[/.-]/)?.[1] || t.match(/^\d{4}[/.-](\d{1,2})$/)?.[1] || t.match(/年(\d{1,2})月/)?.[1] || 0);
  }
  return month >= 1 && month <= 12 ? `${year}-${String(month).padStart(2, "0")}` : year;
}
const back = (span) => span.start && span.end && span.end < span.start.slice(0, span.end.length);
/** The range in a line: when it began and ended, and the line without it. Null when there is none. */
function spanIn(text, { single = false } = {}) {
  const take = (m, start, end, current) => ({ start, end, current, rest: `${text.slice(0, m.index)}   ${text.slice(m.index + m[0].length)}`, from: m.index, to: m.index + m[0].length, sure: /-/.test(start) && (current || /-/.test(end)) ? "sure" : "check" });
  let m = text.match(HALF);
  if (m) { const end = when(m[2]); return take(m, when(m[1], end), end, false); }
  m = text.match(RANGE);
  if (m) { const start = when(m[1]), end = when(m[2]); const s = take(m, start, end, !end); return back(s) ? { ...s, sure: "check" } : s; }
  m = text.match(SHORT);
  if (m && Number(m[2]) > Number(m[1].slice(2)) && Number(m[2]) - Number(m[1].slice(2)) < 12) return take(m, m[1], `${m[1].slice(0, 2)}${m[2]}`, false);
  m = text.match(OPEN);
  if (m) return take(m, when(m[1] || m[2]), "", true);
  if (single) { m = text.match(SINGLE); if (m && !/^['’]?\d{2}$/.test(m[1])) return take(m, "", when(m[1]), false); }
  return null;
}
/** A line whose range stands at its start or end, or beside a separator: the heading of something, not a sentence with years in it. */
function datedHead(text) {
  if (text.length > 170) return null;
  const s = spanIn(text);
  if (!s) return null;
  const before = text.slice(0, s.from).trim(), after = text.slice(s.to).trim();
  if (!before || !after || /[|·•,;:\t–—-]$|\s{3}$/.test(text.slice(0, s.from)) || /^\s*[|·•,;:–—-]/.test(text.slice(s.to))) return /[.!?]$/.test(before) || (before && words(before).length > 14) ? null : s;
  return null;
}

// ---- Small readings shared by every part ----
const LINK = /(?:https?:\/\/|www\.)[^\s|,;<>()]+|(?<![@\w.-])(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s|,;<>()]+/gi;
const SITE = /(?<![@\w.-])(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|me|co|in|design|app|ai|tech|eu|de|fr|uk|info|site|online|studio|works)(?![\w@.-])/gi;
const PHONE = /^[+()\d\s./-]{7,}$/;
const EMAIL = /[^\s@|,;:<>()]+@[^\s@|,;<>()]+\.[a-z]{2,}/i;
const linksIn = (text, bare = false) => [...new Set([...(String(text).match(LINK) || []), ...(bare ? String(text).replace(LINK, " ").match(SITE) || [] : [])].map((l) => l.replace(/[.)\]]+$/, "")).filter((l) => !l.includes("@")))];
const SPLIT = /\s+[|·•]\s*|\s*[|·•]\s+|\t+|\s{3,}|\s+[–—-]\s+|\s*—\s*|\s+(?:at|@|bei|chez)\s+(?=\p{Lu})/u;
const tidy = (s) => s.replace(/^[\s,;:()|–—-]+(?![^()]*\))|^[\s,;:|–—-]+|[\s,;:(|–—-]+$/g, "").replace(/^\(([^()]*)\)$/, "$1").trim();
const stop = (l) => /[.!?]["”’)]?$/.test(l) && !/\b(?:Inc|Ltd|Co|Corp|Pvt|Jr|Sr|Dept|St)\.$/.test(l);
const sentence = (l) => (stop(l) && words(l).length > 3) || words(l).length > 13;
const SUFFIX = /^(?:inc|ltd|llc|llp|plc|pvt|co|corp|gmbh|limited|incorporated|sa|ag|ab|bv|srl)\.?(?:\s(?:ltd|limited)\.?)?$/i;
/** "Pune", "Pune, India", "Austin, TX", "Remote": a place and nothing else. In a job's heading (`strict`) the first part may be a company, so it has to look like a place too. */
function isPlace(text, strict = false) {
  const t = tidy(text).replace(/\s*\((?:remote|hybrid|on-?site)\)$/i, "");
  if (!t || t.length > 60) return false;
  if (MODES.test(t) || CITY.test(t) || LAND.test(t)) return true;
  const parts = t.split(/\s*[,/]\s*/);
  if (parts.length < 2 || parts.length > 4) return false;
  const last = parts.at(-1);
  if (strict && !CITY.test(parts[0]) && ((STATE.test(last) && parts.length > 2) || (CITY.test(last) && !LAND.test(last)) || (parts.length > 2 && !STATE.test(parts[1]) && !LAND.test(parts[1])))) return false;
  return (LAND.test(last) || STATE.test(last) || CITY.test(last) || MODES.test(last) || CITY.test(parts[0])) && parts.every((p) => /^\p{L}[\p{L} .'’()-]*$/u.test(p) && words(p).length <= 3) && !TITLE.test(t) && !SUFFIX.test(last) && !ORG.test(parts[0]);
}
/** "Northwind Labs, Pune" as the company and the place; "Acme, Inc." stays whole. */
function placed(text) {
  const mode = text.match(/^(.*\S)\s*\((remote|hybrid|on-?site|[^()]+)\)$/i);
  if (mode && isPlace(mode[2])) { const [n, c] = placed(mode[1]); return [n, c || mode[2]]; }
  const paren = text.match(/^(.*\S)\s*\((\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+)?)\)$/u);
  if (paren && !ORG.test(paren[2]) && !TITLE.test(paren[2])) return [paren[1], paren[2]];
  const at = text.lastIndexOf(",");
  if (at < 1) return [text, ""];
  const last = text.slice(at + 1).trim();
  if (!last || SUFFIX.test(last) || words(last).length > 3 || TITLE.test(last) || /\d/.test(last)) return [text, ""];
  const before = text.slice(0, at).trim(), [name, city] = placed(before);   // "Northwind Labs, Pune, India"
  if (city && !SUFFIX.test(city)) return [name, `${city}, ${last}`];
  if (!isPlace(last) && ORG.test(last)) return [text, ""];
  return [before, last];
}

// ---- Sections ----
/** Which part of the resume every line belongs to. A heading inside a job ("Key projects:") stays in the job. */
function split(lines) {
  // How this resume writes its headings, seen from the ones that can be nothing else.
  const firm = lines.filter((l) => ["experience", "education"].includes(kindOf(l.text)) && !BULLET.test(l.raw));
  const caps = firm.length > 0 && firm.every((l) => isCaps(l.text)), colon = firm.length > 0 && firm.every((l) => /:$/.test(l.text));
  const styled = (s) => (!caps || isCaps(s)) && (!colon || /:/.test(s));
  const parts = { top: [], summary: [], experience: [], education: [], skills: [], projects: [], certificates: [], languages: [], links: [], contact: [], drop: [] }, other = [], heads = [];
  let into = parts.top, kind = "top";
  const go = (k, title, n) => { kind = k; if (k === "other") { other.push({ heading: title, lines: [], n }); into = other.at(-1).lines; } else { into = parts[k]; if (into.length) into.push({ n: -1, raw: "", text: "" }); } heads.push({ kind: k, title, n, at: into }); };
  let blank = true;
  lines.forEach((l, i) => {
    if (l.edge) { if (kind !== "top") { kind = "top"; into = parts.top; } into.push(l); blank = true; return; }
    if (!l.text) { into.push(l); blank = true; return; }
    const bulleted = BULLET.test(l.raw) && !/^\s*[■●◆▪►▶➢❖□]\s*\p{Lu}/u.test(l.raw);
    const k = bulleted ? null : kindOf(l.text.replace(BULLET, ""));
    const wasBlank = blank; blank = false;
    if (k) {
      const inJob = kind === "experience" && into.some((x) => x.text);
      const soft = inJob && (k === "projects" || k === "other" || k === "skills") && SUB.test(plain(l.text));
      const label = kind === "skills" && /:$/.test(l.text) && ["skills", "languages"].includes(k) && !wasBlank;
      // Inside a job, a line that could be either is a heading only when it is written like the real ones.
      if (!(soft && (!styled(l.text) || !wasBlank || firm.length < 2)) && !label) { go(k, l.text.replace(/[:\s]+$/, "").slice(0, 60), l.n); return; }
    }
    // A heading we have no word for, written like the real ones ("BOARD ROLES"): what follows is a part of its own.
    if (!bulleted && caps && wasBlank && !["top", "experience", "projects", "skills"].includes(kind) && isCaps(l.text) && l.text.length > 5 && l.text.length <= 40 && !/[\d,|]/.test(l.text) && !SCHOOL.test(l.text) && !DEGREE.test(l.text) && !ORG.test(l.text)) { go("other", l.text.replace(/[:\s]+$/, ""), l.n); return; }
    // "SKILLS: Python, Go" and a heading in the margin with the text beside it
    const m = !bulleted && (l.raw.trim().match(/^([\p{L} &/']{3,40}?)(\s{3,})(\S.*)$/u) || l.text.match(/^([\p{L} &/']{3,40}?)(\s*[:–]\s+)(\S.*)$/u));
    if (m) {
      const kk = kindOf(m[1]), margin = !/[:–]/.test(m[2]);
      const human = kk === "languages" && TONGUES.test(norm(m[3].split(/[,(|/–-]/)[0]));
      if (kk && (human || (margin ? styled(m[1]) && (isCaps(m[1]) || firm.length === 0) : (kk === "summary" && kind !== "experience") || (!["experience", "skills", "projects", "languages", "certificates"].includes(kind) || (caps && isCaps(m[1])))))) {
        go(kk, m[1].trim(), l.n);
        into.push({ ...l, raw: m[3], text: m[3] });
        return;
      }
    }
    // A repeated heading on the next page (the person's name again) is not a line of the resume.
    if (i > 4 && l.text === lines.find((x) => x.text)?.text) { blank = wasBlank; return; }
    into.push(l);
  });
  return { parts, other, heads };
}

// ---- Who ----
const NAME = /^\p{Lu}[\p{L}.'’-]*(?:\s+(?:\p{Lu}[\p{L}.'’-]*|de|da|del|della|van|von|der|den|bin|al|la|le|dos|di)){1,4}$/u;
const nameCase = (s) => (isCaps(s) && s.replace(/[^\p{L}]/gu, "").length > 3 ? s.toLowerCase().replace(/(^|[\s'’-])(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase()) : s);
function person(parts) {
  const top = [...parts.top, ...parts.contact, ...parts.links].filter((l) => l.text), head = parts.top.filter((l) => l.text);
  let name = F(), nameLine = null;
  const labelled = top.find((l) => /^(?:full )?name\s*[:–-]\s*\S/i.test(l.text));
  const trim = (s) => tidy(s.replace(/^(?:mr|mrs|ms|miss|dr|prof)\.?\s+/i, "").replace(/\s*\((?:he|she|they)[^)]*\)/i, "").replace(/,\s*(?:pmp|mba|phd|ph\.d\.?|cpa|rn|cfa|csm|md|msc|bsc|ca|pe)\b.*$/i, ""));
  const firstOf = (l) => trim(l.text.split(/\s*[|·•]\s*|\s{3,}|\t|\s+[–—-]\s+/)[0]);
  if (labelled) { nameLine = labelled; name = F(nameCase(trim(labelled.text.replace(/^[^:–-]+[:–-]\s*/, ""))), "sure", labelled.n); }
  else {
    // The first line is the name in nearly every resume; in a two column one it can stand further down.
    const starts = head.filter((l, i) => i === 0 || parts.top[parts.top.indexOf(l) - 1]?.edge || parts.top.slice(0, parts.top.indexOf(l)).every((x) => !x.text || x.edge));
    const fits = (l) => { const s = firstOf(l); return NAME.test(s) && s.length <= 50 && !TITLE.test(s) && !isPlace(s) && !ORG.test(s) && !SCHOOL.test(s); };
    nameLine = [...starts, ...head.slice(0, 5), ...head].find(fits);
    if (nameLine) name = F(nameCase(firstOf(nameLine)), nameLine === head[0] || starts.includes(nameLine) ? "sure" : "check", nameLine.n);
    else if (head[0]) { const s = firstOf(head[0]); if (s && s.length <= 60 && !/[@\d]/.test(s) && words(s).length <= 5 && !isPlace(s) && !TITLE.test(s)) { nameLine = head[0]; name = F(nameCase(s), "check", nameLine.n); } }
  }
  let headline = F(), place = F();
  const links = [];
  const contactish = (p) => EMAIL.test(p) || PHONE.test(p) || linksIn(p, true).length > 0 || /^(?:e-?mail|phone|mobile|tel|linkedin|github|portfolio|website|dob|date of birth|nationality|gender|marital status|father'?s name|passport|driving licen[cs]e|address)\b/i.test(p);
  const after = nameLine ? head.slice(head.indexOf(nameLine)) : head;
  for (const l of top) for (const url of linksIn(l.text, true)) if (!links.some((x) => x.value === url)) links.push(F(url, "sure", l.n));
  const seen = new Set();
  [...after, ...top].forEach((l) => {
    if (seen.has(l)) return;
    seen.add(l);
    if (/^(?:dob|date of birth|nationality|gender|marital status|father'?s name|passport)\b/i.test(l.text)) return;
    const pieces = l.text.split(/\s*[|·•]\s*|\t+|\s{3,}|\s+[–—-]\s+/).flatMap((p) => (contactish(p) && p.includes(",") ? p.split(/,\s*(?=[^,]*@)|(?<=\.[a-z]{2,4}),\s*/i) : [p]))
      .flatMap((p) => { const m = p.match(/^([^,]+),\s*(.+)$/); return m && !contactish(p) && isPlace(m[2], true) && !isPlace(m[1]) && (TITLE.test(m[1]) || words(m[1]).length > 1) ? [m[1], m[2]] : [p]; })
      .map((p) => ({ raw: p, text: norm(p.replace(/^(?:address|location|based in|city|place|lives in|current location)\s*[:–-]?\s*/i, "")) })).filter((p) => p.text);
    for (const { raw, text } of pieces) {
      const t = text.replace(EMAIL, "").trim();
      if (l === nameLine && (labelled || trim(nameCase(t)) === name.value)) continue;
      if (!t || (contactish(t) && !isPlace(t))) continue;
      const near = isPlace(t) || (/^(?:address|location|based in|city|place|current location)\b/i.test(raw) && t.length <= 60);
      if (near) { if (!place.value) place = F(t, "sure", l.n); continue; }
      const h = after.indexOf(l);
      if (!headline.value && h >= 0 && h <= 3 && t.length <= 140 && !/\d{4,}/.test(t) && (TITLE.test(t) || (h <= 1 && words(t).length <= 9 && (words(t).length > 1 || (h === 1 && pieces.length === 1 && t.length > 4)) && !/,.*,.*,/.test(t))) && !sentence(t.replace(/[.]$/, ""))) headline = F(pieces.length > 1 && !pieces.some((p) => contactish(p.text) || isPlace(p.text)) && l !== nameLine ? l.text : t, TITLE.test(t) ? "sure" : "check", l.n);
      else if (!place.value && pieces.some((p) => contactish(p.text)) && t.length <= 40 && /^[\p{L}][\p{L} .,'-]+$/u.test(t) && !TITLE.test(t)) place = F(t, "check", l.n);
    }
  });
  return { name, headline, place, links: links.slice(0, 8) };
}

// ---- Work ----
const labelOf = (text) => {
  const m = text.match(/^([\p{L} &/#\d]{2,40}?)\s*[:–]\s*(.*)$/u) || text.match(/^([\p{L}]+(?: [\p{L}]+)?)\s+-\s+(.*)$/u);
  if (!m) return null;
  const key = LABELS.find(([, re]) => re.test(plain(m[1]).replace(/ and (?:\d+)$/, "") || m[1]) || re.test(m[1].trim()))?.[0];
  return key ? { key, value: m[2].trim() } : null;
};
const listOf = (s) => s.split(/[,;|•·]|\s\/\s/).map((x) => tidy(x.replace(/^\s*and\s+/i, "").replace(/[.\s]+$/, ""))).filter((x) => x.length > 0 && x.length <= 40);

const join = (a, b) => (/[\p{L}]-$/u.test(a) && /^\p{Ll}/u.test(b) ? a + b : `${a} ${b}`);
/** The usual full width of a wrapped line here: a line near it probably runs on to the next. */
function widthOf(lines) {
  const long = lines.map((l) => l.text.length).filter((n) => n > 40).sort((a, b) => a - b);
  return long.length ? long[Math.floor(long.length * 0.85)] : 80;
}

/**
 * The lines of the experience part as runs: heading lines, then what was done under them. A bullet that
 * was broken over several lines is put back together here.
 */
function runs(lines) {
  const out = [], width = widthOf(lines);
  let cur = null, last = null, blank = true;     // last: the point being written
  const open = () => { cur = { head: [], points: [], labels: {}, groups: [] }; out.push(cur); last = null; return cur; };
  const full = (i) => { for (let k = i + 1, seen = 0; k < lines.length && seen < 3; k++) { const l = lines[k]; if (!l.text) continue; if (BULLET.test(l.raw)) return false; if (datedHead(l.text)) return true; seen += 1; } return false; };
  const bulletAt = (i) => { for (let k = i + 1; k < lines.length; k++) if (lines[k].text) return BULLET.test(lines[k].raw); return false; };
  const group = (name, n) => { cur.groups.push({ name: name.slice(0, 100), line: n, tech: [] }); last = null; };
  const point = (text, l, indent, prose) => { last = { text, line: l.n, to: l.n, tail: l.text.length, indent, prose, group: cur.groups.length - 1 }; cur.points.push(last); };
  lines.forEach((l, i) => {
    if (!l.text) { blank = true; return; }
    const gap = blank; blank = false;
    if (!cur) open();
    const indent = l.raw.length - l.raw.trimStart().length;
    const dash = /^\s*[–—-]/.test(l.raw) && datedHead(l.text.replace(BULLET, "")) && TITLE.test(l.text);
    if (BULLET.test(l.raw) && !dash) {
      const text = l.text.replace(BULLET, "").trim(), lab = labelOf(text);
      // Jobs written as bullets: "• Engineer, Acme, 2018 - 2020"
      if (datedHead(text) && (TITLE.test(text) || ORG.test(text) || (cur.listed && /,/.test(text))) && words(text).length < 14 && !DID.test(text)) { if (cur.points.length || cur.head.length) open(); cur.listed = true; cur.head.push({ ...l, text }); return; }
      if (lab && ["company", "title", "dates"].includes(lab.key) && !cur.points.length) { cur.labels[lab.key] ||= F(lab.value, "sure", l.n); return; }
      if (lab && lab.key === "tech" && lab.value) { const g = cur.groups.at(-1); (g ? g.tech : (cur.tech ||= [])).push(...listOf(lab.value)); last = null; return; }
      if (lab?.key === "project" && lab.value) { group(lab.value, l.n); return; }
      point(text, l, indent, false);
      return;
    }
    const text = l.text.replace(dash ? BULLET : /^$/, ""), dated = datedHead(text);
    if (SUB.test(plain(text)) && !dated) { last = null; return; }
    if (LASTED.test(text)) { cur.lasted = true; return; }
    const lab = labelOf(text);
    if (lab) {
      const { key, value } = lab, g = cur.groups.at(-1);
      if (key === "project" && value) { group(tidy(value.replace(RANGE, " ")), l.n); return; }
      if (key === "tech" && value) { (g ? g.tech : (cur.tech ||= [])).push(...listOf(value)); last = null; return; }
      if (key === "client" || key === "team") { if (key === "team" && /description/i.test(text) && value) point(value, l, indent, true); return; }
      if (g && !["company"].includes(key)) return;                                    // the role or the time of a project inside a job
      if (value) {
        if (cur.points.length || cur.labels[key]) open();
        cur.labels[key] = F(value, "sure", l.n);
        return;
      }
    }
    const headish = text.length <= 120 && !sentence(text) && (/^[^\p{Ll}]/u.test(text));
    const deed = !dated && DID.test(text) && words(text).length > 5;   // "Rebuilt the map in React to draw 2,000" is work, never a company
    if (last && !dated) {
      const lower = /^\p{Ll}/u.test(text), far = last.tail >= width * 0.72, deeper = !last.prose && indent > last.indent + 1;
      const begins = headish && !deed && (gap || !deeper) && full(i) && (TITLE.test(text) || ORG.test(text) || isPlace(text) || gap || !far || stop(last.text));
      // A short name at the margin, with points under it: a heading, when its first word would still have fitted on the line above.
      const named = headish && !deeper && !last.prose && words(text).length <= 5 && bulletAt(i) && last.tail + 1 + words(text)[0].length < width * 0.95;
      if (named) { group(tidy(text), l.n); return; }
      if (!begins && (lower || (deeper && !gap) || (!gap && far && !stop(last.text)) || (!gap && last.prose && far && !stop(last.text)))) { last.text = join(last.text, text); last.to = l.n; last.tail = text.length; return; }
      if (!begins && !headish) { if (stop(last.text) || last.prose) point(text, l, indent, true); else { last.text = join(last.text, text); last.to = l.n; last.tail = text.length; } return; }
      if (!begins && last.prose && DID.test(text)) { point(text, l, indent, true); return; }
    }
    if (dated || headish) {
      if (cur.points.length) {
        // After some work: a new job, or a heading inside this one (a project, a team)?
        const starts = dated || full(i) || (gap && (TITLE.test(text) || (ORG.test(text) && !bulletAt(i))) && words(text).length <= 9);
        if (starts) { open(); cur.head.push({ ...l, text }); return; }
        if (bulletAt(i) || gap) { group(tidy(text), l.n); return; }
        point(text, l, indent, true);
        return;
      }
      if (cur.groups.length && !dated && !full(i)) { point(text, l, indent, true); return; }
      if (cur.groups.length) { open(); cur.head.push({ ...l, text }); return; }
      const has = cur.head.some((h) => datedHead(h.text)), heads = cur.head.length;
      if (has && !dated && heads >= 2 && DID.test(text) && !TITLE.test(text)) { point(text, l, indent, true); return; }
      if (has && !dated && DID.test(text) && words(text).length > 4 && !full(i)) { point(text, l, indent, true); return; }
      if (has && !dated && bulletAt(i) && headOf(cur.head).pieces.length >= 2 && (gap || (!ORG.test(text) && words(text).length > 1)) && !TITLE.test(text) && !isPlace(text)) { group(tidy(text), l.n); return; }
      if (heads >= 14) { point(text, l, indent, true); return; }
      cur.head.push({ ...l, text });
      return;
    }
    if (!cur.head.length && !Object.keys(cur.labels).length && out.length > 1) { point(text, l, indent, true); return; }
    point(text, l, indent, true);
  });
  return out;
}

/** The heading lines of one job, without the dates, in pieces. */
function headOf(lines, opts) {
  let span = null, spanLine = null;
  const pieces = [];
  for (const l of lines) {
    let text = l.text;
    const s = !span && (datedHead(text) || spanIn(text, opts));
    if (s) { span = s; spanLine = l.n; text = s.rest; }
    const dash = /\s[–—-]\s/.test(text);
    for (const p of text.split(SPLIT).map(tidy)) if (p && !TERMS.test(p) && !LASTED.test(p)) pieces.push({ text: p.replace(/\s*\((?:full[- ]?time|part[- ]?time|contract|internship|permanent)\)$/i, ""), n: l.n, dash });
  }
  return { pieces, span, line: spanLine };
}
const AWAY = /\b(?:career break|sabbatical|parental leave|maternity leave|paternity leave|gap year|time off)\b/i;
const titleness = (t) => (AWAY.test(t) ? 3 : TITLE.test(t) ? 2 : 0) + (TITLE.test(words(t.split(/\s+(?:of|for|in|and|\()|,/)[0]).at(-1) || "") ? 1 : 0) - (ORG.test(t) ? (TITLE.test(t) ? 1 : 2) : 0);

/** Which piece is the title, which the company, which the place. `titleFirst` is how this resume usually has it. */
function roles(pieces, titleFirst) {
  let list = pieces.slice();
  const place = list.find((p) => isPlace(p.text, true));
  if (place) list = list.filter((p) => p !== place);
  // "Engineer, Acme, Pune" in one piece, when nothing else could be the company
  if (list.length === 1 && list[0].text.includes(",")) {
    const parts = list[0].text.split(/,\s*/), t = parts.findIndex((p) => titleness(p) >= 2);
    const org = parts.filter((_, i) => i !== t);
    if (t >= 0 && org.length && !(t === 0 && org.every((p) => SUFFIX.test(p)))) {
      const rest = t === 0 ? parts.slice(1).join(", ") : parts.slice(0, t).join(", "), more = t > 0 ? parts.slice(t + 1).join(", ") : "";
      list = t === 0 ? [{ ...list[0], text: parts[0] }, { ...list[0], text: rest }] : [{ ...list[0], text: rest }, { ...list[0], text: parts[t] }];
      if (more && isPlace(more) && !place) list.push({ ...list[0], text: more });
    }
  }
  // "Picker, Moncayo Foods, Zaragoza" with a title we have no word for
  if (list.length === 1 && titleness(list[0].text) <= 0) {
    const parts = list[0].text.split(/,\s*/), end = !place && parts.length > 2 && isPlace(parts.at(-1)) ? parts.pop() : "";
    if (parts.length === 2 && !SUFFIX.test(parts[1]) && !isPlace(parts[1]) && !ORG.test(parts[0]) && (end || place || ORG.test(parts[1]))) { list = parts.map((text) => ({ ...list[0], text })); if (end) list.push({ ...list[0], text: end }); titleFirst = true; }
  }
  const scores = list.map((p) => titleness(p.text)), best = Math.max(-9, ...scores);
  let t = scores.indexOf(best), sureTitle = best >= 2 && scores.filter((s) => s === best).length === 1;
  if (!sureTitle && list.length > 1) t = titleFirst ? scores.indexOf(best) : scores.lastIndexOf(best);
  if (best <= 0 && list.length > 1) t = titleFirst ? 0 : 1;
  if (list.length === 1 && best <= 0) t = -1;
  const title = t >= 0 ? list[t] : null, left = list.filter((_, i) => i !== t);
  let org = left.find((p) => ORG.test(p.text)) || (title ? left.find((p) => p.n !== title.n) : null) || left[0] || null;
  let name = title?.text || "";
  // "Head of Engineering - Payments" with the company on another line: the title keeps its second half
  const half = title && org && left.find((p) => p !== org && p.n === title.n && p.dash && !isPlace(p.text));
  if (half) name = list.indexOf(half) > t ? `${name} - ${half.text}` : `${half.text} - ${name}`;
  const [company, city] = org ? placed(org.text) : ["", ""];
  const spare = left.find((p) => p !== org && p !== half);
  const where = place?.text || city || (spare && words(spare.text).length <= 4 ? spare.text : "");
  return {
    title: F(name, sureTitle ? "sure" : "check", title?.n ?? null),
    company: F(company, org && (sureTitle || ORG.test(org.text)) ? "sure" : "check", org?.n ?? null),
    place: F(where, place || isPlace(city) ? "sure" : "check", place?.n ?? (city ? org.n : spare?.n ?? null)),
    first: title && org && sureTitle ? (list.indexOf(title) < list.indexOf(org)) : null,
  };
}

function work(lines) {
  const list = [];
  let lead = null;   // how many lines stand before the dates, seen from the first job
  for (const run of runs(lines)) {
    const at = run.head.map((l, i) => (datedHead(l.text) || (spanIn(l.text) && l.text.length < 90) ? i : -1)).filter((i) => i >= 0);
    if (at.length && lead === null) lead = at[0];
    if (at.length < 2) { list.push({ ...run }); continue; }
    // Several dated headings with nothing between them: each date takes the lines around it.
    const starts = at.map((d, k) => (k === 0 ? 0 : Math.max(at[k - 1] + 1, Math.min(d, d - lead))));
    starts.forEach((s, k) => { const end = starts[k + 1] ?? run.head.length; const lastOne = k === starts.length - 1; list.push({ ...run, head: run.head.slice(s, end), points: lastOne ? run.points : [], groups: lastOne ? run.groups : [], tech: lastOne ? run.tech : undefined, labels: {}, bare: !lastOne }); });
  }
  const heads = list.map((run) => headOf(run.head));
  const votes = heads.map((h) => roles(h.pieces, true).first).filter((v) => v !== null);
  const titleFirst = votes.filter(Boolean).length * 2 >= votes.length;
  const out = [];
  let over = null;   // the company a heading of its own named, for the roles under it
  list.forEach((run, i) => {
    const { pieces, span, line } = heads[i], r = roles(pieces, titleFirst), lab = run.labels;
    const job = { title: lab.title || r.title, company: r.company, place: lab.place || r.place, start: F(span?.start, span?.sure, line), end: F(span?.end, span?.sure, line), current: !!span?.current, points: run.points, groups: run.groups, tech: run.tech || [] };
    if (lab.company) { const [n, c] = placed(lab.company.value); job.company = { ...lab.company, value: n }; if (c && !job.place.value) job.place = { ...lab.company, value: c }; }
    if (lab.dates) { const s = spanIn(lab.dates.value) || spanIn(lab.dates.value, { single: true }); if (s) { job.start = F(s.start || s.end, s.sure, lab.dates.line); job.end = F(s.start ? s.end : "", s.sure, lab.dates.line); job.current = s.current; } }
    if (!job.title.value && !job.company.value && !job.start.value) { if (job.points.length && out.length) { const to = out.at(-1), shift = to.groups.length; to.groups.push(...job.groups); to.points.push(...job.points.map((p) => ({ ...p, group: p.group < 0 ? p.group : p.group + shift }))); } else if (job.points.length) out.push(job); return; }
    const next = heads[i + 1] && roles(heads[i + 1].pieces, titleFirst), nextSpan = heads[i + 1]?.span;
    const within = span && nextSpan && nextSpan.start >= span.start.slice(0, nextSpan.start.length) && (span.current || nextSpan.end <= `${span.end}~`) && !(nextSpan.current && !span.current);
    // "Acme Corp, Pune  2015 - 2022" over "Senior Engineer  2019 - 2022": the first names the company only
    if (job.points.every((p) => p.prose) && job.company.value && !job.title.value && next?.title.value && !next.company.value && (within || run.lasted || !span)) { over = { company: job.company, place: job.place }; return; }
    if (job.title.value && !job.company.value && !AWAY.test(job.title.value)) {
      const from = over || (out.length && !out.at(-1).alone ? { company: out.at(-1).company, place: out.at(-1).place } : null);
      if (from?.company.value) { job.company = { ...from.company, sure: over ? from.company.sure : "check" }; if (!job.place.value) job.place = { ...from.place }; }
      else job.alone = true;
    } else over = null;
    // Company, then how long in all, then the roles (LinkedIn's own export)
    if (run.lasted && job.title.value && job.company.value) over = { company: job.company, place: job.place };
    out.push(job);
  });
  return out.filter((j) => j.title.value || j.company.value || j.points.length).slice(0, 40);
}

// ---- Education ----
const COLUMNS = /^(?:degree|course|qualification|exam(?:ination)?|class|institut(?:e|ion)|school(?: name)?|college|university|board|year|year of passing|passing year|percentage|cgpa|marks|grade|board and university|specialization|s\.? ?no\.?)$/i;
const GRADE = /^(?:grade|cgpa|gpa|percentage|marks|score|aggregate|note|with)\b|^\d{1,3}(?:\.\d+)?\s?%|^\d(?:\.\d+)?\s?\/\s?\d+|^(?:first|second|upper|lower|distinction|honou?rs)\b.*(?:class|division|honou?rs)?$|(?:cgpa|gpa)$/i;
/** "MEng, Mechanical Engineering, Jura University, 71%" as the degree, the school and the rest. */
function chunks(piece) {
  const parts = piece.split(/,\s+/).map(tidy).filter(Boolean), out = [];
  if (parts.length < 2 || !(SCHOOL.test(piece) || parts.some((x) => GRADE.test(x)))) return [piece];
  const what = (x) => (GRADE.test(x) ? "grade" : SCHOOL.test(x) && !/^(?:high school|secondary|higher secondary)$/i.test(x) ? "school" : DEGREE.test(x) ? "degree" : "");
  let was = null;
  for (const x of parts) {
    const k = what(x);
    if (!out.length || k === "grade" || was === "grade" || (k && k !== was)) { out.push(x); was = k || "text"; }
    else out[out.length - 1] += `, ${x}`;
  }
  return out;
}
function studies(all) {
  // "Bachelor of Engineering," at the end of a narrow column goes on with the next line.
  const lines = [], out = [];
  for (const l of all) { const p = lines.at(-1); if (p?.text && l.text && /,$/.test(p.text) && DEGREE.test(p.text) && !BULLET.test(l.raw) && !spanIn(l.text, { single: true }) && !SCHOOL.test(l.text) && words(l.text).length <= 6) lines[lines.length - 1] = { ...p, text: `${p.text} ${l.text}` }; else lines.push(l); }
  let cur = null, blank = false;
  const open = () => { cur = { school: F(), degree: F(), start: F(), end: F(), lines: [], place: "" }; out.push(cur); };
  for (const l of lines) {
    if (!l.text) { blank = true; continue; }
    const bulleted = BULLET.test(l.raw), text = l.text.replace(BULLET, "");
    const cells = text.split(/\s*\|\s*|\t+|\s{3,}/);
    if (cells.length > 1 && cells.every((c) => COLUMNS.test(plain(c)) || !c)) continue;           // the first row of a table
    const s = spanIn(text, { single: true });
    const rest = s ? s.rest : text;
    let pieces = rest.split(/\s*\|\s*|\s*[·•]\s+|\t+|\s{3,}|\s+[–—-]\s+|\s*;\s+|\s+(?:from|at)\s+(?=\p{Lu})/u).map(tidy).filter(Boolean);
    pieces = pieces.flatMap(chunks);
    const isSchool = (p) => SCHOOL.test(p) && !(DEGREE.test(p) && /^(?:high school|secondary|higher secondary|senior secondary)\b/i.test(p) && !/,/.test(p) && words(p).length < 4), isDegree = (p) => DEGREE.test(p) && !SCHOOL.test(p.replace(/high school/i, "")) && !GRADE.test(p);
    const newSchool = pieces.some(isSchool), newDegree = pieces.some(isDegree);
    if (!cur || (newSchool && cur.school.value) || (newDegree && cur.degree.value && !bulleted) || (s && s.start && cur.end.value && !bulleted && (newSchool || newDegree || blank)) || (blank && cur.school.value && cur.degree.value && !bulleted && pieces.length && !GRADE.test(pieces[0]) && text.length < 90 && !sentence(text))) {
      if (cur && !newSchool && !newDegree && cur.school.value && !blank) { /* a detail of the same place */ } else open();
    }
    blank = false;
    if (s && !cur.end.value && !cur.start.value) { cur.start = F(s.start, s.sure, l.n); cur.end = F(s.end, s.start ? s.sure : "check", l.n); }
    for (const p of pieces) {
      if (!cur.school.value && isSchool(p)) { const [n, c] = placed(p); const keep = c && !isPlace(c) && !ORG.test(n) && SCHOOL.test(c) ? p : n; cur.school = F(keep, "sure", l.n); if (c && keep === n) cur.place = c; }
      else if (!cur.degree.value && isDegree(p)) cur.degree = F(p, "sure", l.n);
      else if (isPlace(p) && !cur.place) cur.place = p;
      else cur.lines.push({ text: p, line: l.n });
    }
  }
  for (const e of out) {   // a school or a degree we have no word for: the first line that is left, marked to be checked
    const spare = (e.lines.find((x) => !GRADE.test(x.text) && !BULLET.test(x.text) && words(x.text).length <= 10));
    if (!spare) continue;
    if (!e.school.value && e.degree.value) { const [n] = placed(spare.text); e.school = F(n, "check", spare.line); e.lines = e.lines.filter((x) => x !== spare); }
    else if (e.school.value && !e.degree.value) { e.degree = F(spare.text, "check", spare.line); e.lines = e.lines.filter((x) => x !== spare); }
  }
  return out.filter((e) => e.school.value || e.degree.value).slice(0, 15);
}

// ---- Skills, languages, certificates, projects ----
const LEVEL = /\s*(?:[-–:]\s*)?\(?\b(?:expert|advanced|intermediate|beginner|basic|proficient|fluent|familiar|novice|good|excellent|strong|working knowledge|\d+\+?\s*(?:years?|yrs?)|\d{1,3}\s?%|\d\s?\/\s?(?:5|10))\b\)?\s*$/i;
function skillsOf(lines) {
  const out = [], add = (raw, n) => {
    const s = tidy(raw.replace(/^\s*(?:and|incl(?:uding)?\.?|e\.g\.?|etc\.?|others?)\s+/i, "").replace(/[●○★☆■□▪▮▯◼◻]{2,}.*$/, "").replace(LEVEL, "").replace(/[.\s]+$/, ""));
    if (s.length > 40 || !/\p{L}/u.test(s) || /^(?:etc|and|or|others?|more)$/i.test(s) || words(s).length > 5) return;
    if ((s.length > 1 || /^[CR]$/.test(s)) && !out.some((o) => o.value.toLowerCase() === s.toLowerCase())) out.push(F(s, "sure", n));
  };
  const joined = [];
  for (const l of lines) {
    if (!l.text) continue;
    const text = l.text.replace(BULLET, ""), prev = joined.at(-1);
    if (prev && !BULLET.test(l.raw) && (/[,;/&]$|\band$/i.test(prev.text) || (/^\p{Ll}/u.test(text) && /,/.test(prev.text) && !/[.:]$/.test(prev.text)))) prev.text += ` ${text}`;
    else joined.push({ text, n: l.n });
  }
  for (const { text, n } of joined) {
    let l = text;
    const label = l.match(/^([^:,|]{1,45}):\s*(.*)$/);   // "Languages: Python, Go"
    if (label) { l = label[2]; if (!l) continue; }
    else { const m = l.match(/^([\p{L} &/]{3,30})(?:\s{3,}|\s+[–—-]\s+)([^,]+,.+)$/u); if (m) l = m[2]; }
    l = l.replace(/([^,;|(]+)\(([^)]*,[^)]*)\)/g, "$1, $2");        // "AWS (S3, EC2)": all of them
    if (!/[,;|•·]|\s{3,}/.test(l) && sentence(l)) continue;        // a sentence about oneself is not a skill
    for (const piece of l.split(/[,;|•·●]|\s{3,}|\s\/\s|\s+&\s+(?=\p{Lu}[^,]*$)/u)) for (const p of /^[^ ]+ and [^ ]+$/i.test(piece.trim()) && piece !== l ? piece.split(/ and /i) : [piece]) add(p, n);
  }
  return out.slice(0, 150);
}
function tonguesOf(lines) {
  const out = [];
  for (const l of lines) {
    if (!l.text) continue;
    const text = l.text.replace(BULLET, "").replace(/^(?:mother tongue(?:\(?s\)?)?|native|other languages?(?:\(s\))?|languages?(?: known)?)\s*[:–-]\s*/i, (m) => (/^mother|^native/i.test(m) ? "~" : ""));
    const native = text.startsWith("~");
    for (const piece of text.replace(/^~/, "").split(/[,;|•·]|\s{3,}|\s+and\s+|\s*\/\s*(?=\p{Lu})/u)) {
      const m = tidy(piece).match(/^([\p{L}]+(?: sign language)?)\s*(?:[(:–—-]\s*|\s+)?(.*?)\)?$/u);
      if (!m || !m[1]) continue;
      const known = TONGUES.test(m[1]), level = native ? "native" : tidy(m[2]);
      if (!known && words(piece).length > 2) continue;
      if (!out.some((o) => o.value.toLowerCase().startsWith(m[1].toLowerCase()))) out.push(F(level && level.length < 40 ? `${m[1]} (${level})` : m[1], known ? "sure" : "check", l.n));
    }
  }
  return out.slice(0, 20);
}
/** One line each, put back together where it was broken. */
function plainLines(lines) {
  const out = [], width = widthOf(lines);
  for (const l of lines) {
    if (!l.text) continue;
    const text = l.text.replace(BULLET, ""), prev = out.at(-1);
    if (prev && !BULLET.test(l.raw) && (/^\p{Ll}/u.test(text) || (prev.bullet && prev.text.length > width * 0.8 && l.raw.length - l.raw.trimStart().length > 1))) prev.text = join(prev.text, text);
    else out.push({ text, line: l.n, bullet: BULLET.test(l.raw) });
  }
  return out;
}

function projectsOf(lines) {
  const items = [];
  let cur = null, blank = true, last = null;
  const texts = lines.filter((l) => l.text), width = widthOf(lines);
  const flat = texts.length > 0 && texts.every((l, i) => BULLET.test(l.raw) || (i > 0 && !/^\p{Lu}/u.test(l.text)));     // every project is one bullet
  const open = (l, text) => { cur = { head: [{ ...l, text }], points: [], tech: [] }; items.push(cur); last = null; };
  for (const l of lines) {
    if (!l.text) { blank = true; continue; }
    const gap = blank; blank = false;
    const bullet = BULLET.test(l.raw), text = l.text.replace(BULLET, "").replace(/^project(?: name| title)?\s*#?\d*\s*[:–-]\s*/i, "");
    const named = /^project(?: name| title)?\s*#?\d*\s*[:–-]/i.test(l.text);
    if (flat) { if (bullet) open(l, text); else cur.head[0].text += ` ${text}`; continue; }
    const lab = cur && labelOf(text);
    if (lab && !named) { if (lab.key === "tech") cur.tech.push(...listOf(lab.value)); else if (/description/i.test(text) && lab.value) { last = { text: lab.value, line: l.n, tail: text.length }; cur.points.push(last); } else if (lab.key === "title") cur.role = lab.value; last = null; continue; }
    if (cur && SUB.test(plain(text))) continue;
    if (bullet && cur) { last = { text, line: l.n, tail: text.length }; cur.points.push(last); continue; }
    if (cur && last && !gap && !named && (/^\p{Ll}/u.test(text) || (last.tail >= width * 0.8 && !stop(last.text)))) { last.text = join(last.text, text); last.tail = text.length; continue; }
    if (!cur || named || gap || (cur.points.length && l.text.length < 90 && !sentence(l.text))) { if (cur && gap && !named && sentence(text) && !cur.points.length) { last = { text, line: l.n, tail: text.length }; cur.points.push(last); } else open(l, text); }
    else if (linksIn(text).length && text.replace(LINK, "").trim().length < 12) cur.head.push({ ...l, text });
    else { last = { text, line: l.n, tail: text.length }; cur.points.push(last); }
  }
  return items.map((p) => {
    const all = [...p.head, ...p.points].map((x) => x.text).join("\n");
    let head = p.head[0].text.replace(LINK, " ");
    const span = spanIn(head, { single: true });
    if (span) head = span.rest;
    const paren = head.match(/\(([^()]+,[^()]+)\)\s*:?\s*/);
    if (paren) { p.tech.push(...listOf(paren[1])); head = head.replace(paren[0], " "); }
    const [first = "", ...more] = head.split(/\s+[|·•]\s+|\t+|\s{3,}|\s+[–—-]\s+|:\s+/).map(tidy).filter((x, i) => x || i === 0);
    for (const m of more) if (listOf(m).length > 1 && !sentence(m)) p.tech.push(...listOf(m)); else if (m) p.points.unshift({ text: m, line: p.head[0].n });
    return { name: F(first.slice(0, 100), "sure", p.head[0].n), start: F(span?.start, span?.sure, p.head[0].n), end: F(span?.end, span?.sure, p.head[0].n), points: p.points.map(({ text, line }) => ({ text, line })), tech: [...new Set(p.tech)].slice(0, 20), links: linksIn(all).slice(0, 5) };
  }).filter((p) => p.name.value).slice(0, 40);
}

// ---- The whole of it ----
/** Some exports put a side column first, so the name stands under "Skills": from there on it is the top of the resume. */
function lift(parts) {
  if (parts.top.some((l) => l.text)) return;
  for (const k of ["skills", "contact", "links", "languages", "certificates"]) {
    const at = parts[k].findIndex((l, i, all) => i > 0 && !all[i - 1].text && NAME.test(l.text) && all.slice(i + 1, i + 3).some((x) => TITLE.test(x.text)));
    if (at > 0) { parts.top.push(...parts[k].splice(at)); return; }
  }
}
export function readResume(text) {
  const lines = unfold(linesOf(text)), { parts, other, heads } = split(lines);
  lift(parts);
  const who = person(parts);
  let jobs = work(parts.experience);
  // Skills with a level per line, a languages line among the skills ("Languages: English, Hindi")
  const tongues = parts.languages.slice(), skillLines = [];
  for (const l of parts.skills) { const m = l.text.match(/^(?:languages?(?: known)?|(mother tongue|native|other language)(?:\(?s\)?)?)\s*[:–-]\s*(.+)$/i); if (m && TONGUES.test(norm(m[2].split(/[,(|/–-]/)[0]))) tongues.push(m[1] ? l : { ...l, text: m[2] }); else skillLines.push(l); }
  // "Languages" over a list of programming languages is a part of the skills
  if (parts.languages.length && !tonguesOf(tongues).some((t) => t.sure === "sure")) { skillLines.push(...parts.languages); tongues.length = 0; }
  const summary = parts.summary.filter((l) => l.text);
  return {
    lines: String(text).split(/\r\n?|\n/).map(clean),
    ...who,
    summary: F(summary.map((l) => l.text.replace(BULLET, "")).reduce((a, b) => (a ? join(a, b) : b), "").slice(0, 3000), "sure", summary[0]?.n ?? null),
    jobs, education: studies(parts.education), skills: skillsOf(skillLines), languages: tonguesOf(tongues),
    certificates: plainLines(parts.certificates).map((l) => F(l.text.slice(0, 200), "sure", l.line)).slice(0, 40),
    projects: projectsOf(parts.projects),
    other: other.map((o) => ({ heading: o.heading, line: o.n, lines: plainLines(o.lines).map((l) => l.text.slice(0, 300)).slice(0, 30) })).filter((o) => o.lines.length).slice(0, 12),
    heads: heads.map(({ kind, title, n }) => ({ kind, title, line: n })),
  };
}

/** The older, plain shape: what the resume routes give back and what the resume editor starts from. */
export function parseResume(text) {
  const r = readResume(text), v = (f) => f.value;
  const titled = (kind) => r.heads.find((h) => h.kind === kind)?.title || "";
  const other = [...r.other.map((o) => ({ heading: o.heading, lines: o.lines, line: o.line }))];
  for (const [kind, list] of [["certificates", r.certificates], ["languages", r.languages]]) if (list.length) other.push({ heading: titled(kind) || (kind === "languages" ? "Languages" : "Certificates"), lines: kind === "languages" ? [list.map(v).join(", ")] : list.map(v), line: r.heads.find((h) => h.kind === kind)?.line ?? 0 });
  return {
    name: v(r.name), headline: v(r.headline).slice(0, 160), place: v(r.place), links: r.links.map(v).slice(0, 5).map((l) => l.slice(0, 300)),
    summary: v(r.summary).slice(0, 1500),
    experience: r.jobs.filter((j) => j.title.value || j.company.value).slice(0, 30).map((j) => ({ title: v(j.title), company: v(j.company), place: v(j.place), start: v(j.start), end: v(j.end), current: j.current, bullets: j.points.slice(0, 30).map((p) => p.text.slice(0, 500)) })),
    education: r.education.slice(0, 10).map((e) => ({ school: v(e.school), degree: v(e.degree), start: v(e.start), end: v(e.end), lines: e.lines.slice(0, 10).map((l) => l.text.slice(0, 300)) })),
    skills: r.skills.map(v).slice(0, 100),
    projects: r.projects.slice(0, 20).map((p) => ({ name: v(p.name), about: p.points.map((x) => x.text).join(" ").replace(LINK, "").replace(/\s+/g, " ").trim().slice(0, 500), tech: p.tech, links: p.links.map((l) => l.slice(0, 300)) })),
    other: other.sort((a, b) => a.line - b.line).map(({ heading, lines }) => ({ heading, lines })).slice(0, 10),
  };
}
