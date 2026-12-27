// Does an opening fit this person? Decided from its title, and from its text when the list gives one, against what
// they want and what their own log shows. Fixed rules, no model: the same opening always gets the same answer, with
// the words that decided it. Only openings that fit are kept, so nobody has to read a company's whole list.
import { wordsOf } from "./careers.mjs";
import { asksOf } from "./plan.mjs";

// What a job is, by the noun of its title. Two different nouns are two different jobs: a designer is no manager.
const NOUNS = { engineer: "engineer", developer: "engineer", programmer: "engineer", sde: "engineer", swe: "engineer", coder: "engineer", manager: "manager", designer: "designer", analyst: "analyst", scientist: "scientist",
  researcher: "scientist", architect: "architect", consultant: "consultant", administrator: "administrator", admin: "administrator", recruiter: "recruiter", accountant: "accountant", writer: "writer", editor: "writer",
  executive: "executive", representative: "executive", nurse: "nurse", doctor: "doctor", physician: "doctor", teacher: "teacher", lecturer: "teacher", tutor: "teacher", lawyer: "counsel", counsel: "counsel",
  marketer: "marketer", specialist: "specialist", coordinator: "coordinator", technician: "technician", tester: "tester", director: "director", officer: "officer" };
const NEAR = [["engineer", "architect"], ["engineer", "administrator"], ["engineer", "consultant"], ["engineer", "tester"], ["specialist", "consultant"], ["specialist", "coordinator"], ["specialist", "executive"], ["specialist", "marketer"]];
// How senior it is says nothing about what the work is.
const LEVEL = new Set(["senior", "sr", "junior", "jr", "staff", "principal", "lead", "head", "chief", "associate", "assistant", "intern", "internship", "trainee", "graduate", "fresher", "entry", "mid", "level", "vp", "vice", "president", "i", "ii", "iii", "iv", "1", "2", "3", "4", "l3", "l4", "l5", "l6"]);
const SAME = { "front-end": "frontend", "back-end": "backend", "full-stack": "fullstack", js: "javascript", ts: "typescript", ml: "machine", qa: "quality", hr: "human", ux: "design", ui: "design", sre: "reliability", engineering: "engineer", development: "engineer" };
const SOFTWARE = new Set(["backend", "frontend", "fullstack", "web", "mobile", "ios", "android", "platform", "devops", "reliability", "infrastructure", "cloud", "api", "javascript", "typescript", "java", "python", "golang", "react", "node.js", "php", "ruby"]);

const tidy = (title) => String(title).replace(/\bfront[\s-]end\b/gi, "frontend").replace(/\bback[\s-]end\b/gi, "backend").replace(/\bfull[\s-]stack\b/gi, "fullstack");
/** A title in parts: the noun it turns on, and the words that say which kind. */
export function titleParts(title) {
  const words = wordsOf(tidy(title).replace(/[-/]/g, " ")).map((w) => SAME[w] || w);
  const first = wordsOf(tidy(title).split(/,|\(| - | \| /)[0].replace(/[-/]/g, " ")).map((w) => SAME[w] || w);
  const noun = NOUNS[first.findLast((w) => NOUNS[w])] || NOUNS[words.find((w) => NOUNS[w])] || "";
  const kinds = [...new Set(words.filter((w) => !NOUNS[w] && !LEVEL.has(w)))];
  return { noun, kinds, words };
}

/** How near an opening's title is to one wanted title, 0 to 1, and the words they share. */
export function titleFit(title, wanted) {
  const a = titleParts(title), b = titleParts(wanted);
  if (!b.words.length) return { part: 0, shared: [] };
  const has = new Set(a.kinds);
  if (a.noun === "engineer" && a.kinds.some((k) => SOFTWARE.has(k))) has.add("software");   // a backend engineer is a software engineer
  const wantSoftware = b.noun === "engineer" && b.kinds.some((k) => SOFTWARE.has(k));
  let hit = 0;
  const shared = [];
  for (const k of b.kinds) {
    if (has.has(k)) { hit += 1; shared.push(k); }
    else if (wantSoftware && has.has("software") && SOFTWARE.has(k) && !a.kinds.some((x) => SOFTWARE.has(x))) hit += 0.5;   // "Software Engineer" may well be the backend one: half
  }
  let noun = 0;
  if (b.noun && a.noun === b.noun) { noun = 1; shared.push(b.words.find((w) => NOUNS[w] === b.noun)); }
  else if (b.noun && NEAR.some((p) => p.includes(a.noun) && p.includes(b.noun))) noun = 0.6;
  if (!b.kinds.length) return { part: noun === 1 ? 0.8 : noun ? 0.4 : 0, shared };   // "Engineer" alone says little: a closer title comes first
  const part = b.noun ? 0.25 * noun + 0.75 * (hit / b.kinds.length) : hit / b.kinds.length;
  return { part: b.noun && a.noun && !noun ? Math.min(part, 0.35) : part, shared };
}

const holds = (text, words) => words.some((w) => text.includes(w.toLowerCase()));

/**
 * What the person wants, from the row they made, else from who they are: the role on their profile, then the one they
 * hold. `from` says which, so the page can too.
 */
export function wants(row, { profile = {}, companies = [] } = {}) {
  const now = companies.find((c) => c.role && !c.end)?.role;
  const [titles, from] = (row.titles || []).length ? [row.titles, "asked"] : profile.targetRole ? [[profile.targetRole], "target"] : now ? [[now], "work"] : profile.headline ? [[profile.headline], "headline"] : [[], ""];
  return { titles, from, keywords: row.keywords || [], exclude: row.exclude || [], place: row.place || "" };
}

/**
 * One opening against that: { score 0 to 100, match, matched, have, missing }. `finder` and `mine` (keys of the skills their log or
 * list shows) are used when the opening came with text. With nothing known about the person every opening fits, with no score.
 */
export function score(opening, want, { finder, mine = new Set(), from = 50, company = "" } = {}) {
  const title = opening.title.toLowerCase(), text = `${title}\n${(opening.text || "").toLowerCase()}`, place = (opening.place || "").toLowerCase();
  const none = { score: 0, match: false, matched: [], have: [], missing: [] };
  if (want.exclude.length && holds(title, want.exclude)) return none;
  const places = want.place.toLowerCase().split(/,|\bor\b/).map((p) => p.trim()).filter(Boolean);
  if (places.length && place && !holds(place, places)) return none;   // an opening that does not say where stays
  let best = { part: 0, shared: [] };
  for (const t of want.titles) { const f = titleFit(opening.title, t); if (f.part > best.part) best = f; }
  const keys = want.keywords.filter((k) => text.includes(k.toLowerCase()));
  const asked = finder && opening.text ? [...asksOf(finder, `${opening.title}\n${opening.text}`, company)] : [];
  const have = asked.filter(([k]) => mine.has(k)).map(([, n]) => n), missing = asked.filter(([k]) => !mine.has(k)).map(([, n]) => n);
  const out = { matched: [...new Set([...best.shared.filter(Boolean), ...keys.map((k) => k.toLowerCase())])].slice(0, 8), have: have.slice(0, 8), missing: missing.slice(0, 8) };
  if (!want.titles.length && !want.keywords.length) return { ...out, score: 0, match: true };
  let points = best.part * 100;
  if (!want.titles.length) points = (keys.length / want.keywords.length) * 100;
  else {
    if (asked.length >= 3) points = points * 0.75 + (have.length / asked.length) * 25;   // what they can already show moves it, the title decides
    points += Math.min(15, keys.length * 5);
  }
  const total = Math.round(Math.min(100, points));
  return { ...out, score: total, match: total >= from || (!want.titles.length && keys.length > 0) };
}
