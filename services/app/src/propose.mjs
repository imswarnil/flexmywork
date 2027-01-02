// What an imported resume could become in the app: companies, projects, skills and, above all, one work log
// entry for every point under a job. Nothing here is saved. It is a proposal for the person to look at,
// change and confirm (import.mjs saves what they confirmed). Every guess is a plain rule, says how sure we
// are ("sure", "check", "none"), and leaves the point's own words exactly as written.
//
// Pure functions with no table and no Node in them, so the app runs this same file for a guest.
import { SKILL_ICONS, PROPER, PLAIN } from "./icons.mjs";
import { TITLE, ORG, MONTHS } from "./resume-words.mjs";

const lower = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const whole = (names, flags) => (names.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${names.map(literal).join("|")})(?![\\p{L}\\p{N}_+#]|\\.\\p{L})`, flags) : null);

// ---- Skills ----
/** Finds skills by name in text: the person's own, those of this resume, and the technologies we know. */
export function skillsIn(own) {
  const loose = new Map(), exact = new Map();
  // one name per technology: "Postgres" and "PostgreSQL" are the same skill, written the person's way
  const slugs = new Map();
  for (const name of own) {
    const k = lower(name);
    if (!k) continue;
    if (SKILL_ICONS[k] && !slugs.has(SKILL_ICONS[k])) slugs.set(SKILL_ICONS[k], name);
    if (name.length <= 2 || PLAIN.has(k)) exact.set(name, name); else loose.set(k, name);
  }
  for (const [k, slug] of Object.entries(SKILL_ICONS)) {
    const show = slugs.get(slug) || PROPER[k] || null;
    if (PLAIN.has(k)) { if (!exact.has(PROPER[k])) exact.set(PROPER[k], show || PROPER[k]); } else if (!loose.has(k)) loose.set(k, show);
  }
  const longest = (m) => [...m.keys()].sort((a, b) => b.length - a.length);
  const res = [[whole(longest(loose), "giu"), (t) => loose.get(lower(t)) || t], [whole(longest(exact), "gu"), (t) => exact.get(t) || t]];
  return (text) => {
    const hits = [];
    for (const [re, name] of res) if (re) for (const m of String(text).matchAll(re)) hits.push([m.index, m.index + m[0].length, name(m[0])]);
    const out = [];
    let end = -1;
    for (const [from, to, name] of hits.sort((a, b) => a[0] - b[0] || b[1] - a[1])) {
      if (from < end) continue;   // "React Native" is not also React
      end = to;
      if (!out.some((o) => lower(o) === lower(name))) out.push(name);
    }
    return out;
  };
}

// ---- Kind and tags ----
const LEARNED = /^(?:learn(?:ed|t|ing)?|studied|studying|completed (?:a |the )?(?:\S+ ){0,4}(?:course|certification|training|bootcamp)|(?:was )?trained in|attended|certified|earned (?:a |the )?(?:\S+ ){0,4}certif|researched|explored|picked up|took (?:a |the )?(?:\S+ ){0,3}course|read about)\b/i;
const HELPED = /^(?:mentor|coach|train(?:ed|s|ing)? (?!(?:\S+ ){0,3}models?\b)|taught|teach|help|support(?:ed|s|ing)? (?!for\b)|assist|guid(?:ed|es|ing)|onboard|interview|supervis|advis|answered|review(?:ed|s|ing)? (?:code|pull|the work)|led (?:a )?(?:workshop|training|session)|volunteer|cared for|served|facilitat|looked after|looks after|tutor|counsel)/i;
const HELPED_ANY = /\b(?:mentor(?:ed|ing|s)?|coach(?:ed|ing|es)?|onboard(?:ed|ing)? new|train(?:ed|ing|s) (?:\S+ ){0,4}(?:staff|starters|joiners|engineers|analysts|apprentices|interns|managers|team|teams|graduates|nurses|leads|agents))\b/i;
const HARD = /^(?:struggl|stuck\b|blocked\b|could(?: not|n.t)\b|failed to|hard(?:est)? (?:part|thing)|(?:the )?(?:main |biggest )?(?:challenge|problem|blocker)\b)|\b(?:got stuck|was blocked|were blocked|took longer than|went wrong)\b/i;
/** Did this entry help someone? Entries from before 2027 may say so by their kind. */
export const helpedIn = (e) => { const t = String(e?.text || "").trim(); return e?.kind === "helped" || e?.helped === true || HELPED.test(t) || HELPED_ANY.test(t.slice(0, 70)); };
export function kindOf(text) {
  const t = text.trim();
  if (LEARNED.test(t)) return { kind: "learned", sure: "sure" };
  return HARD.test(t) ? { kind: "challenge", sure: "check" } : { kind: "worked", sure: "sure" };
}
const TAGS = [
  ["performance", /\b(?:faster|latency|speed(?:ed)? up|performance|load time|page load|response time|throughput|slowest|p95|optimi[sz])/i],
  ["migration", /\b(?:migrat|moved (?:\S+ ){1,6}(?:to|from|off)\b|ported|upgraded)/i], ["automation", /\bautomat/i],
  ["testing", /\b(?:tests?|testing|regression|test suite|qa)\b/i], ["security", /\b(?:security|vulnerabilit|single sign on|sso|encryption|access control|penetration)/i],
  ["mentoring", /\b(?:mentor|coach|interns?|juniors?|new joiners?|new starters?|apprentices)/i], ["hiring", /\b(?:hir(?:ed|ing|es)|recruit|interviewed candidates)/i],
  ["leadership", /\b(?:led|leads|managed|manages|headed|runs?|ran) (?:a |an |the )?(?:\S+ ){0,3}(?:teams?|staff|people|crew|engineers|squad|department|branch|ward|kitchen)\b/i],
  ["cost", /\b(?:costs?|budget|savings?|saved (?:[$€£₹]|\d)|spend|bill)\b/i], ["growth", /\b(?:grew|growth|increased (?:sales|revenue|sign|users|orders)|revenue|sales|conversion)/i],
  ["launch", /\b(?:launch(?:ed)?|released|rolled out|opened|shipped)\b/i], ["design", /\b(?:design system|redesign|prototype|wireframe|mockup|user interface)/i],
  ["docs", /\b(?:documentation|runbooks?|handbook|help pages|wrote (?:the )?(?:guide|manual))/i], ["reporting", /\b(?:reports?|dashboards?|reporting|metrics)\b/i],
  ["reliability", /\b(?:on-call|incidents?|outage|uptime|downtime|reliability|monitoring|alerts?)\b/i], ["customers", /\b(?:customers?|clients?|patients?|merchants?|stakeholders?)\b/i],
  ["research", /\b(?:research|survey(?:s|ed)?|field work|interviews? with|user interviews)\b/i], ["compliance", /\b(?:compliance|audits?|gdpr|iso \d+|regulat)/i],
  ["process", /\b(?:process(?:es)?|workflow|procedures?)\b/i], ["training", /\b(?:trained|training|workshops?|taught|teaches)\b/i], ["api", /\bapis?\b/i],
];
export const tagsOf = (text) => TAGS.filter(([, re]) => re.test(text)).map(([t]) => t).slice(0, 3);

// ---- Projects ----
const NAMED = /\b(?:the |our |a )?((?:\p{Lu}[\p{L}\p{N}&'’-]*)(?: (?:\p{Lu}[\p{L}\p{N}&'’-]*|of|and|for|\d+(?:\.\d+)*)){0,3}) (?:project|platform|portal|app|application|system|programme|program|initiative|product|service|tool|website|campaign|module|dashboard|engine|console|pipeline)\b/gu;
const RUNS = /(?<=[\p{Ll}\d,;:)] )(\p{Lu}[\p{L}\p{N}'’-]+(?: \p{Lu}[\p{L}\p{N}'’-]+){0,3})/gu;
const TOO_PLAIN = /^(?:the|a|an|our|new|this|that|led|built|made|wrote|designed|developed|created|managed|i|we|q[1-4]|north|south|east|west|north america|europe|asia|january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|agile|scrum|ci|cd|api|sql|ios|android|web|java|python|english|hr|it|qa|crm|erp|ceo|cto|cfo|ui|ux|kpi|roi|b2b|b2c|saas|google|microsoft|amazon|apple|excel|word|powerpoint)$/i;
/** Names used more than once in a job's points, or beside a word like "platform": probably a project. */
function namesIn(points, avoid) {
  const seen = new Map();
  const bad = (n) => TOO_PLAIN.test(n) || n.length < 3 || n.length > 60 || avoid.has(lower(n)) || MONTHS.some((re) => re.test(n));
  points.forEach((p, i) => {
    const here = new Set();
    for (const m of p.text.matchAll(NAMED)) { const words = m[1].split(" "); if (m.index === 0 && words.length > 1 && /(?:ed|t)$/.test(words[0])) words.shift(); const n = words.join(" ").replace(/ (?:of|and|for)$/, ""); if (!(m.index === 0 && words.length === 1) && !bad(n)) here.add([n, 2]); }
    for (const m of p.text.matchAll(RUNS)) if (!bad(m[1])) here.add([m[1], 1]);
    for (const [n, w] of here) { const s = seen.get(lower(n)) || { name: n, in: new Set(), cue: false }; s.in.add(i); s.cue ||= w === 2; seen.set(lower(n), s); }
  });
  return [...seen.values()].filter((s) => s.cue || s.in.size > 1);
}

// ---- Companies already saved ----
const bare = (name) => lower(name).replace(/[.,'’&]/g, " ").replace(/\b(?:the|inc|incorporated|ltd|limited|llc|llp|plc|pvt|private|corp|corporation|co|company|gmbh|ag|sa|sas|bv|nv|ab|pty|pte|and|fz)\b/g, " ").replace(/\s+/g, " ").trim();
export const sameCompany = (a, b) => !!bare(a) && bare(a) === bare(b);
const LATE = "9999-12";
const overlap = (a, b) => (a.start || "0") <= (b.end || LATE) && (b.start || "0") <= (a.end || LATE);

// ---- Points already in the log ----
const tokens = (s) => new Set(lower(s).match(/[\p{L}\p{N}]{3,}/gu) || []);
export function alreadyIn(entries) {
  const exact = new Map(entries.map((e) => [lower(e.text).replace(/[.\s]+$/, ""), e.id])), sets = entries.map((e) => [tokens(e.text), e.id]);
  return (text) => {
    const hit = exact.get(lower(text).replace(/[.\s]+$/, ""));
    if (hit) return hit;
    const t = tokens(text);
    if (t.size < 5) return "";
    for (const [set, id] of sets) {
      if (Math.min(set.size, t.size) / Math.max(set.size, t.size) < 0.8) continue;
      let both = 0;
      for (const w of t) if (set.has(w)) both += 1;
      if (both / (t.size + set.size - both) >= 0.8) return id;
    }
    return "";
  };
}

const empty = { profile: {}, companies: [], projects: [], skills: [], entries: [] };
/**
 * The proposal. `read` is what readResume gave, `have` what the person already keeps. Ids ("j0", "p3") are
 * places in this proposal only. `on` is whether we would tick it: a thing already saved starts unticked.
 */
export function propose(read, have = {}) {
  const has = { ...empty, ...have }, v = (f) => f?.value ?? "";
  const known = new Set(has.skills.map((s) => lower(s.name)));
  const find = skillsIn([...has.skills.map((s) => s.name), ...read.skills.map(v), ...has.projects.flatMap((p) => p.tech || [])]);
  const dup = alreadyIn(has.entries);

  // Projects: those saved, those in the resume's own part, those named under a job.
  const projects = [], byName = new Map();
  const project = (name, more = {}) => {
    const key = lower(name);
    if (byName.has(key)) { const p = byName.get(key); if (more.job && !p.job && !p.own) p.job = more.job; for (const t of more.tech || []) if (!p.tech.some((x) => lower(x) === lower(t))) p.tech.push(t); return p; }
    const saved = has.projects.find((p) => lower(p.name) === key);
    const p = { id: `r${projects.length}`, name, sure: "sure", line: null, job: "", about: "", highlights: [], tech: [], links: [], start: "", end: "", savedId: saved?.id || "", on: !saved, ...more };
    projects.push(p);
    byName.set(key, p);
    return p;
  };
  for (const p of read.projects) project(v(p.name), { own: true, line: p.name.line, highlights: p.points.map((x) => x.text), tech: [...p.tech], links: p.links, start: v(p.start), end: v(p.end) });

  let n = 0;
  const avoid = new Set([...read.jobs.map((j) => lower(v(j.company))), ...read.jobs.map((j) => lower(v(j.place))), ...read.skills.map((s) => lower(v(s))), ...known, ...Object.keys(SKILL_ICONS), lower(v(read.name)), ...read.languages.map((l) => lower(v(l).replace(/\s*\(.*/, "")))]);
  const jobs = read.jobs.map((j, i) => {
    const id = `j${i}`, name = v(j.company), role = v(j.title), start = v(j.start), end = v(j.end);
    // The company this could be: the same name, best the same role, then the same time.
    const same = has.companies.filter((c) => sameCompany(c.name, name));
    const exact = same.find((c) => lower(c.role) === lower(role) && (!c.start || !start || c.start.slice(0, 4) === start.slice(0, 4))) || same.find((c) => !c.role) || same.find((c) => overlap(c, { start, end }) && !(c.role && role && lower(c.role) !== lower(role)));
    const groups = j.groups.map((g) => ({ ...g, ref: project(g.name, { job: id, line: g.line, tech: [...g.tech] }).id }));
    const guesses = namesIn(j.points, avoid);
    const points = j.points.map((p) => {
      const k = p.kind ? { kind: p.kind, sure: "sure" } : kindOf(p.text), skills = find(p.text).slice(0, 10), twin = dup(p.text);
      let ref = "", sure = "none", why = "";
      if (p.group >= 0 && groups[p.group]) { ref = groups[p.group].ref; sure = "sure"; why = "heading"; }
      else {
        const text = lower(p.text);
        const saved = has.projects.filter((x) => x.name.length > 2 && text.includes(lower(x.name))).sort((a, b) => b.name.length - a.name.length)[0];
        const own = !saved && projects.find((x) => x.name.length > 2 && !x.savedId && text.includes(lower(x.name)));
        const guess = !saved && !own && guesses.find((g) => text.includes(lower(g.name)));
        if (saved) { ref = project(saved.name).id; sure = "sure"; why = "saved"; } else if (own) { ref = own.id; sure = own.sure; why = own.sure === "check" ? "repeated" : "named"; }
        else if (guess) { ref = project(guess.name, { job: id, line: p.line, sure: "check" }).id; sure = "check"; why = guess.cue ? "named" : "repeated"; }
      }
      return { id: `p${n++}`, text: p.text, line: p.line, to: p.to ?? p.line, kind: k.kind, kindSure: k.sure, tags: tagsOf(p.text), skills, project: ref, projectSure: sure, projectWhy: why, twin, on: !twin };
    });
    return { id, title: j.title, company: j.company, place: j.place, start: j.start, end: j.end, current: j.current,
      savedId: exact?.id || "", near: same.filter((c) => c !== exact).map((c) => c.id), on: true, points, tech: j.tech };
  });
  for (const p of projects) {   // a project's time is the job's, when the resume gives it none of its own; its tech is what its points name
    if (!p.savedId && p.job) { const own = jobs.find((j) => j.id === p.job)?.points.filter((x) => x.project === p.id) || []; for (const s of own.flatMap((x) => x.skills)) if (!p.tech.some((t) => lower(t) === lower(s)) && p.tech.length < 12) p.tech.push(s); }
  }

  const listed = [...read.skills.map((s) => ({ name: v(s), line: s.line })), ...read.jobs.flatMap((j) => [...j.tech, ...j.groups.flatMap((g) => g.tech)]).map((name) => ({ name, line: null }))];
  const skills = [];
  for (const s of listed) if (s.name && s.name.length <= 40 && !skills.some((x) => lower(x.name) === lower(s.name))) skills.push({ ...s, have: known.has(lower(s.name)), on: !known.has(lower(s.name)) });
  const profile = has.profile || {};
  const field = (f, was) => ({ ...f, was: was || "", on: !!f.value && !was });
  const study = (e) => ({ school: v(e.school), degree: v(e.degree), start: v(e.start), end: v(e.end) });
  const haveStudy = (e) => (profile.education || []).some((x) => (e.school && lower(x.school) === lower(e.school) && (!x.degree || !e.degree || lower(x.degree) === lower(e.degree))));
  const lines = (list, was = []) => list.map((f) => { const have = was.some((w) => lower(w) === lower(v(f))); return { value: v(f), sure: f.sure, line: f.line, have, on: !have }; });
  return {
    lines: read.lines,
    profile: { name: field(read.name, profile.name), headline: field(read.headline, profile.headline), place: field(read.place, profile.place), about: field({ ...read.summary, value: v(read.summary).slice(0, 1000) }, profile.about) },
    links: lines(read.links, profile.links), jobs, projects, skills,
    education: read.education.map((e) => { const s = study(e); return { ...s, sure: [e.school, e.degree].some((f) => f.sure === "check") || !s.school || !s.degree ? "check" : "sure", line: e.school.line ?? e.degree.line, have: haveStudy(s), on: !haveStudy(s) }; }),
    certificates: lines(read.certificates, profile.certificates), languages: lines(read.languages, profile.languages),
    other: read.other,
  };
}
/** A title or a company we are unsure of is worth a look when it reads like the other one. */
export const looksSwapped = (title, company) => !!title && !!company && !TITLE.test(title) && TITLE.test(company) && ORG.test(title);
