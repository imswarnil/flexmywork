// A resume's plain text in, a best-effort structure out, with no AI: section headings and date patterns
// only. It is a first draft for the person to correct, so when in doubt a part is left empty rather
// than guessed. Nothing here is saved or logged.

const SECTIONS = [
  ["summary", /^((professional|career|executive|personal) )?(summary|profile|objective|about( me)?)$/],
  ["experience", /^((work|professional|relevant|industry) )?(experience|employment|work history|employment history|career history)$/],
  ["education", /^(education|academics?|academic (background|qualifications?)|education (and|&) (training|certifications?))$/],
  ["skills", /^((technical|core|key|professional) )?(skills|competencies|technologies|tech stack|tools)( (and|&) (tools|technologies|competencies|abilities|interests))?$/],
  ["other", /^((personal|side|selected|key) )?(projects|certifications?|licenses?( (and|&) certifications?)?|awards|achievements|honou?rs( (and|&) awards)?|publications|languages|interests|hobbies|volunteering|volunteer experience|references|courses|training|open source|talks)$/],
];
function heading(line) {
  const plain = line.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "").replace(/\s+/g, " ").toLowerCase();
  if (!plain || plain.length > 40) return null;
  return SECTIONS.find(([, re]) => re.test(plain))?.[0] || null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const YEAR = "(?<!\\d)(?:19|20)\\d{2}(?!\\d)";
const POINT = `(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?,?\\s+${YEAR}|(?<!\\d)\\d{1,2}[/.]${YEAR}|${YEAR})`;
const RANGE = new RegExp(`\\(?(${POINT})\\s*(?:-|–|—|to|until|till)\\s*(${POINT}|present|current|now|today|till date|to date|ongoing)\\)?`, "i");
const SINGLE = new RegExp(`\\(?(${POINT})\\)?\\s*$`, "i");
/** "March 2021", "03/2021" or "2021" as 2021-03 or 2021. Anything else (Present) as "". */
function when(text) {
  const t = text.toLowerCase();
  const year = t.match(/(?:19|20)\d{2}/)?.[0];
  if (!year) return "";
  const named = MONTHS.findIndex((m) => t.startsWith(m));
  const number = t.match(/^(\d{1,2})[/.]/)?.[1];
  const month = named >= 0 ? named + 1 : number ? Number(number) : 0;
  return month >= 1 && month <= 12 ? `${year}-${String(month).padStart(2, "0")}` : year;
}

const BULLET = /^\s*(?:[•●▪■◦‣·∙*➢➤▸►>–—-]|\d{1,2}[.)])\s+/;
const sentence = (l) => /[.!?]$/.test(l) || l.split(/\s+/).length > 12;

/** Lines of a section as items: a few heading lines (who, where, when), then what was done. */
function items(lines) {
  const out = [];
  let cur = null, blank = false;
  const start = (l) => { cur = { head: [l], bullets: [], dated: RANGE.test(l) }; out.push(cur); };
  const nextLine = (i) => lines.slice(i + 1).map((l) => l.trim()).find(Boolean) || "";
  lines.forEach((raw, i) => {
    const l = raw.trim();
    if (!l) { blank = true; return; }
    const gap = blank; blank = false;
    if (BULLET.test(l)) {
      if (!cur) start("");
      cur.bullets.push(l.replace(BULLET, ""));
      return;
    }
    const dated = RANGE.test(l), next = nextLine(i), opens = dated || (!BULLET.test(next) && RANGE.test(next));
    if (!cur) start(l);
    else if (cur.bullets.length) {
      if (opens || (gap && l.length < 80 && !sentence(l))) start(l);
      else if (/[.!?]$/.test(cur.bullets.at(-1))) cur.bullets.push(l);   // the next sentence of a paragraph
      else cur.bullets[cur.bullets.length - 1] += ` ${l}`;   // a bullet that ran on to the next line
    } else if (cur.dated && opens) start(l);                 // the last one had no bullets
    else if (cur.head.length < 3 && l.length < 100 && !sentence(l)) { cur.head.push(l); cur.dated ||= dated; }
    else cur.bullets.push(l);                                // what was done, written as a paragraph
  });
  return out;
}

const TITLE = /\b(engineer|developer|programmer|architect|manager|lead|head|director|officer|president|founder|owner|intern|trainee|analyst|designer|consultant|specialist|scientist|researcher|administrator|associate|executive|coordinator|representative|assistant|technician|teacher|professor|lecturer|tutor|nurse|accountant|writer|editor|tester|sde|devops|sre|qa|cto|ceo|vp|fellow|advisor|strategist|marketer|recruiter|supervisor|operator|clerk|agent|apprentice|freelancer?)\b/i;
const SUFFIX = /^(inc|ltd|llc|llp|plc|pvt|co|corp|gmbh|limited|incorporated)\.?$/i;
const SPLIT = /\s+[|·•]\s+|\t+|\s{3,}|\s+[–—-]\s+|\s+(?:at|@)\s+/;
const tidy = (s) => s.replace(/^[\s,;:()|-]+|[\s,;:(|-]+$/g, "").trim();

/** The heading lines of an item, without the dates: the pieces, and when it started and ended. */
function headOf(item, single = false) {
  let start = "", end = "", current = false;
  const pieces = [];
  for (let l of item.head) {
    const m = l.match(RANGE) || (single && !start && !end && l.match(SINGLE));
    if (m && !start && !end) {
      if (m.length > 2) { start = when(m[1]); end = when(m[2]); current = !end; } else end = when(m[1]);
      l = l.replace(m[0], "   ");
    }
    pieces.push(...l.split(SPLIT).map(tidy).filter(Boolean));
  }
  return { pieces, start, end, current };
}
/** "Northwind Labs, Pune" as the company and the place; "Acme, Inc." stays whole. */
function placed(text) {
  const at = text.lastIndexOf(",");
  if (at < 1) return [text, ""];
  const last = text.slice(at + 1).trim();
  if (!last || SUFFIX.test(last) || last.split(/\s+/).length > 3 || TITLE.test(last)) return [text, ""];
  const before = text.slice(0, at).trim();
  const [company, city] = placed(before);   // "Northwind Labs, Pune, India"
  return city && !SUFFIX.test(city) ? [company, `${city}, ${last}`] : [before, last];
}

function job(item) {
  const { pieces, start, end, current } = headOf(item);
  let list = pieces;
  if (list.length === 1 && list[0].includes(",") && TITLE.test(list[0].split(",")[0])) list = [list[0].slice(0, list[0].indexOf(",")), tidy(list[0].slice(list[0].indexOf(",") + 1))];   // "Engineer, Acme"
  const t = list.findIndex((p) => TITLE.test(p));
  const title = list[t >= 0 ? t : 0] || "";
  const rest = list.filter((_, i) => i !== (t >= 0 ? t : 0));
  const [company, city] = placed(rest[0] || "");
  return { title, company, place: city || rest[1] || "", start, end, current, bullets: item.bullets.slice(0, 30).map((b) => b.slice(0, 500)) };
}

const SCHOOL = /universit|college|institute|school|academy|polytechnic|\biit\b|\bnit\b/i;
const DEGREE = /\b(b\.?\s?tech|m\.?\s?tech|b\.?\s?e\b|b\.?\s?sc|m\.?\s?sc|bachelor|master|mba|ph\.?\s?d|doctor|diploma|b\.?\s?a\b|m\.?\s?a\b|b\.?\s?com|bca|mca|associate|high school|secondary|certificate)/i;
function study(item) {
  const head = headOf(item, true), { start, end } = head;
  // "B.Tech in Computer Science, Riverbend Institute" is two pieces
  const pieces = head.pieces.flatMap((p) => (SCHOOL.test(p) && DEGREE.test(p) && p.includes(",") ? p.split(",").map(tidy).filter(Boolean) : [p]));
  const s = pieces.findIndex((p) => SCHOOL.test(p)), d = pieces.findIndex((p, i) => i !== s && DEGREE.test(p));
  const school = pieces[s >= 0 ? s : d === 0 ? 1 : 0] || "", degree = pieces[d >= 0 ? d : s === 0 ? 1 : -1] || "";
  const [name] = placed(school);
  return { school: name, degree, start, end, lines: [...pieces.filter((p) => p !== school && p !== degree), ...item.bullets].slice(0, 10).map((l) => l.slice(0, 300)) };
}

function skillsOf(lines) {
  const out = [];
  for (const raw of lines) {
    let l = raw.replace(BULLET, "").trim();
    const label = l.match(/^([^:,]{1,30}):\s*(.+)$/);   // "Languages: Python, Go"
    if (label) l = label[2];
    for (const piece of l.split(/[,;|•·]|\s{3,}|\t/)) {
      const s = piece.replace(/^\s*and\s+/i, "").replace(/[.\s]+$/, "").trim();
      if (s.length > 1 && s.length <= 40 && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
    }
  }
  return out.slice(0, 100);
}

export function parseResume(text) {
  const parts = { top: [], summary: [], experience: [], education: [], skills: [] }, other = [];
  let into = parts.top;
  for (const raw of String(text).split(/\r?\n/)) {
    const kind = heading(raw);
    if (!kind) { into.push(raw); continue; }
    if (kind === "other") { other.push({ heading: raw.trim().replace(/[:\s]+$/, "").slice(0, 60), lines: [] }); into = other.at(-1).lines; }
    else into = parts[kind];
  }
  const first = parts.top.map((l) => l.trim()).find(Boolean) || "";
  const name = first.length <= 60 && !/[@\d|]/.test(first) && first.split(/\s+/).length <= 5 ? first : "";
  return {
    name,
    summary: parts.summary.map((l) => l.trim()).filter(Boolean).join(" ").slice(0, 1500),
    experience: items(parts.experience).map(job).filter((j) => j.title || j.company).slice(0, 30),
    education: items(parts.education).map(study).filter((s) => s.school || s.degree).slice(0, 10),
    skills: skillsOf(parts.skills),
    other: other.map((o) => ({ heading: o.heading, lines: o.lines.map((l) => l.replace(BULLET, "").trim()).filter(Boolean).slice(0, 30).map((l) => l.slice(0, 300)) })).filter((o) => o.lines.length).slice(0, 10),
  };
}
