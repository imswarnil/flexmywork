// "Ask about <name>" on a published page. Plain functions with no imports and no way to read anything:
// what goes in is the published copy of the page and the prepared answers beside it, and what comes out
// is quotes from it, word for word, with their dates and projects. No wording is made up. When nothing
// matches, the answer says so. The app runs this same file for the try-it box, so what a person tries is
// what a recruiter gets.
//
// The order: a prepared answer first; then, for things only the person can say (pay, notice, a visa),
// nothing unless they prepared it; then what the question is about, by its words; then the plain
// questions (where, what now, which skills) from the page's own sections.

/** The parts of a page the answers may use, when the person leaves them on. */
export const USES = ["about", "experience", "projects", "skills", "log", "education"];
const MAX_ITEMS = 4;

const ALIAS = { nodejs: "node", postgresql: "postgres", k8s: "kubernetes", js: "javascript", ts: "typescript", golang: "go", reactjs: "react", vuejs: "vue", cv: "resume", apis: "api", databases: "database", db: "database",
  migrate: "migration", migrating: "migration", migrated: "migration", mentored: "mentoring", mentor: "mentoring", ui: "interface", ux: "design", ml: "machine", frontend: "frontend", "front-end": "frontend", backend: "backend", "back-end": "backend" };
/** Words with the endings off, so "migrations" finds "migration" and "shipped" finds "ship". */
function stem(raw) {
  let w = raw.replace(/['’]s$/, "").replace(/[.]/g, "");
  if (Object.hasOwn(ALIAS, w)) return ALIAS[w];
  if (w.length > 5 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && /(ss|x|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && /[^su]s$/.test(w)) w = w.slice(0, -1);
  if (Object.hasOwn(ALIAS, w)) return ALIAS[w];
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  if (w.length > 3 && w.at(-1) === w.at(-2) && !/[sl]$/.test(w)) w = w.slice(0, -1);
  return w.length > 4 && w.endsWith("e") ? w.slice(0, -1) : w;
}
const raws = (text) => String(text ?? "").normalize("NFKC").toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{N}][\p{L}\p{N}+#.'-]*/gu)?.map((w) => w.replace(/[.'-]+$/, "")).filter(Boolean) || [];
/** Every word, and the parts of one written with a dash. */
const terms = (text) => new Set(raws(text).flatMap((w) => (w.includes("-") ? [w, ...w.split("-")] : [w])).filter(Boolean).map(stem));

// Words that carry no subject: they say a question is being asked, not what about.
const STOP = new Set(("a an the and or of to in on at for from with without by as is are was were be been being am do does did done doing have has had having can could would will shall should may might must "
  + "i you he she they we it its his her hers their theirs them him me my your our this that these those there here what which who whom whose when where why how much many any some all "
  + "tell say show give list describe explain know see find please hi hello hey thanks thank kindly about more most other else ever yet still also just very really well good great best strong "
  + "work worked working works job jobs role roles build built building make made making use used using uses ship shipped create created experience experienced experiences project projects skill skills career background "
  + "person candidate someone people thing things something anything everything kind sort type lot example examples need want like get got take took involved ability able familiar knowledge "
  + "year years month months time long ago since recent recently latest lately current currently now today last new if not no yes one two soon early quickly main top key core primary").split(" ").map(stem));

// Things a page cannot answer for a person unless they wrote it down.
const TOPICS = {
  pay: ["salary", "pay", "compensation", "ctc", "rate", "wage", "package", "remuneration", "expectation", "expectations"],
  notice: ["notice", "join", "joining", "availability", "available", "start"],
  visa: ["visa", "sponsor", "sponsorship", "permit", "citizenship", "nationality", "authorization", "authorisation"],
  remote: ["remote", "remotely", "hybrid", "onsite", "on-site", "relocate", "relocation", "relocating", "office", "travel"],
  contract: ["contract", "freelance", "contractor", "full-time", "part-time", "permanent"],
};
for (const k of Object.keys(TOPICS)) TOPICS[k] = new Set(TOPICS[k].map(stem));
// words of those topics that also have an ordinary meaning ("a rate limit", "the start of a project") only count when little else is asked
const SOFT = new Set(["rate", "start", "package", "office", "contract", "join", "travel", "expectation"].map(stem));
const topicOf = (have, subject) => Object.keys(TOPICS).find((k) => [...TOPICS[k]].some((w) => have.has(w) && (!SOFT.has(w) || subject.filter((s) => !SOFT.has(s)).length === 0)));

const text = (v) => (typeof v === "string" ? v : "");
const list = (v) => (Array.isArray(v) ? v : []);
const year = (v) => text(v).slice(0, 4);
const span = (a, b) => (year(a) ? (year(b) === year(a) ? year(a) : `${year(a)} to ${year(b) || "now"}`) : "");

/** The page with the parts the person kept out of the answers taken off. */
export function usable(page, use = USES) {
  const on = new Set(list(use)), p = page && typeof page === "object" ? page : {};
  const jobs = on.has("experience") ? list(p.experience) : [];
  return {
    name: text(p.name), headline: text(p.headline), place: text(p.place), looking: text(p.open?.looking), open: !!p.open, links: list(p.links), resume: !!p.resume,
    about: on.has("about") ? text(p.about) : "",
    jobs,
    projects: on.has("projects") ? [...list(p.experience).flatMap((j) => list(j.projects).map((x) => ({ ...x, at: on.has("experience") ? text(j.company) : "" }))), ...list(p.projects)] : [],
    skills: on.has("skills") ? list(p.skills) : [],
    entries: on.has("log") ? list(p.entries) : [],
    education: on.has("education") ? [...list(p.education).map((e) => ({ text: [text(e.degree), text(e.school)].filter(Boolean).join(", "), when: span(e.start, e.end) })), ...list(p.certificates).map((c) => ({ text: text(c.name), when: year(c.date) }))] : [],
  };
}

export const firstName = (name) => text(name).trim().split(/\s+/)[0] || "this person";
const jobItem = (j) => ({ kind: "job", text: [text(j.role), text(j.company)].filter(Boolean).join(", "), when: span(j.start, j.end), where: text(j.place) });
const entryItem = (e) => ({ kind: "entry", text: text(e.text), date: text(e.date), where: text(e.project) });
const skillItem = (k) => ({ kind: "skill", text: text(k.name), when: text(k.level) });
const eduItem = (e) => ({ kind: "education", text: e.text, when: e.when });
const projectWords = (p) => text(p.summary) || text(p.about) || list(p.highlights)[0] || text(p.outcome) || text(p.name);
const projectItem = (p, line) => ({ kind: "project", text: line || projectWords(p), title: text(p.name), when: p.status === "shipped" && !p.end ? year(p.start) : span(p.start, p.end), where: text(p.at), slug: text(p.slug) || undefined });
const sentences = (v) => text(v).split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

const hits = (subject, have) => subject.filter((t) => have.has(t)).length;

function prepared(q, have, subject, topic, answers) {
  let best = null;
  for (const a of list(answers)) {
    const asked = terms(a.q), theirs = [...asked].filter((t) => !STOP.has(t));
    const same = raws(a.q).join(" ") === raws(q).join(" ");
    const about = topicOf(asked, theirs);
    // a word in common is not enough: most of the subject of one must be in the other
    const share = subject.length && theirs.length ? hits(subject, asked) / Math.min(subject.length, Math.max(theirs.length, 1)) : 0;
    const score = same ? 3 : about && about === topic ? 2 + share / 10 : share >= 0.6 && hits(subject, asked) >= Math.min(2, subject.length) ? share : 0;
    if (score && (!best || score > best.score)) best = { score, a };
  }
  return best?.a;
}

/** The figures of a project as lines, only when the page shows them. */
const figures = (x) => list(x.results).filter((r) => r && typeof r === "object" && r.label).map((r) => `${text(r.label)}: ${text(r.value) || [text(r.before), text(r.after)].filter(Boolean).join(" to ")}`);

/** Everything on the page that holds the words asked about, best first. */
function matching(p, subject, wantYear) {
  const found = [];
  const need = Math.max(1, Math.ceil(subject.length / 2));
  const add = (words, weight, item, date = "", from = "", to = "") => {
    if (wantYear && !(from ? from <= wantYear && (to || "9999") >= wantYear : date.startsWith(wantYear))) return;
    const n = subject.length ? hits(subject, terms(words)) : 1;
    if (n >= need || (!subject.length && wantYear)) found.push({ score: (subject.length ? n / subject.length : 1) * 10 + weight, date: date || to || from, item });
  };
  for (const e of p.entries) add([e.text, e.project, list(e.skills).join(" "), list(e.tags).join(" ")].join("\n"), 3, entryItem(e), text(e.date));
  for (const x of p.projects) {
    // the line of the project that says it best, not always its first one
    const lines = [text(x.summary), ...sentences(x.about), ...list(x.highlights), ...sentences(x.outcome), text(x.problem), ...figures(x)].filter(Boolean);
    const line = subject.length ? lines.map((l) => [hits(subject, terms(l)), l]).sort((a, b) => b[0] - a[0])[0] : null;
    // when it is found by what it was built with, that is said beside the quote
    const item = projectItem(x, line?.[0] ? line[1] : ""), tools = list(x.tech).filter((t) => hits(subject, terms(t)) && !hits([...terms(t)], terms(item.text))).join(", ");
    if (tools) item.with = tools;
    add([x.name, x.about, x.summary, x.role, list(x.highlights).join("\n"), x.outcome, x.problem, figures(x).join("\n"), list(x.tech).join(" ")].join("\n"), 2.5, item, "", year(x.start), year(x.end));
  }
  for (const j of p.jobs) add([j.role, j.company, j.industry, j.place].join("\n"), 2, jobItem(j), "", year(j.start), year(j.end));
  if (!wantYear) {
    for (const s of sentences(p.about)) add(s, 1.5, { kind: "about", text: s });
    if (p.looking) add(p.looking, 1.2, { kind: "looking", text: p.looking });
    if (p.headline) add(p.headline, 1, { kind: "about", text: p.headline });
    for (const k of p.skills) add(k.name, 1, skillItem(k));
  }
  for (const e of p.education) add(e.text, 1.4, eduItem(e), e.when, e.when.slice(0, 4), e.when.slice(-4));
  return found.sort((a, b) => b.score - a.score || (a.date < b.date ? 1 : -1)).map((f) => f.item);
}

const has = (q, re) => re.test(q);
/** Questions with no subject of their own, answered from a section as a whole. */
function plain(p, q) {
  if (has(q, /\b(cv|resume|résumé)\b/)) return p.resume ? [{ kind: "resume", text: "The resume is on this page." }] : [];
  if (has(q, /\b(where|city|country|located|location|based|live)\b/) && !has(q, /\bwork(ed|s|ing)?\b/)) return p.place ? [{ kind: "place", text: p.place }] : [];
  if (has(q, /\b(contact|reach|email|phone|linkedin|github|link|links|website|portfolio)\b/)) return p.links.map((l) => ({ kind: "link", text: text(l) }));
  if (has(q, /\b(study|studied|education|degree|university|college|school|certificates?|certifications?|qualifications?)\b/)) return p.education.map(eduItem);
  if (has(q, /\b(looking|open to|next role|next job|want|wants|interested|hire|hiring|opportunit)/)) return p.open ? [{ kind: "looking", text: p.looking || "Open to work." }] : [];
  if (has(q, /\b(skills?|technolog(y|ies)|tech|stack|tools?|languages?|good at|best at|strengths?|strong)\b/)) return p.skills.map(skillItem);
  if (has(q, /\b(recent|recently|latest|lately|these days|last)\b/) && p.entries.length) return [...p.entries].sort((a, b) => (text(a.date) < text(b.date) ? 1 : -1)).map(entryItem);
  if (has(q, /\b(now|current|currently|today)\b/)) return p.jobs.filter((j) => !j.end).map(jobItem);
  if (has(q, /\bprojects?\b|\b(built|build|made|shipped)\b/)) return p.projects.map((x) => projectItem(x));
  if (has(q, /\b(experience|work|worked|works|working|jobs?|roles?|career|compan(y|ies)|background|history|years?|employers?)\b/)) return p.jobs.map(jobItem);
  if (has(q, /\b(who|about|introduce|summary|overview|yourself|tell me|describe)\b/)) return [p.headline, ...sentences(p.about).slice(0, 3)].filter(Boolean).map((s) => ({ kind: "about", text: s }));
  return [];
}

/**
 * One question answered from the published copy. `kind` is "prepared" (the person's own answer), "quotes"
 * (up to four things from the page, and how many `more` there are) or "none".
 */
export function answer(page, chat, question) {
  const q = text(question).normalize("NFKC").trim(), p = usable(page, chat?.use);
  const mine = terms(p.name), have = terms(q);
  const wantYear = raws(q).find((w) => /^(19|20)\d\d$/.test(w)) || "";
  // "Go" and "C" are skills only when the page lists them and they are written with a capital
  const short = p.skills.map((k) => text(k.name)).filter((n) => n.length <= 2 && new RegExp(`(^|[^\\p{L}])${n.replace(/[^\p{L}\p{N}]/gu, "\\$&")}(?![\\p{L}\\p{N}+#])`, "u").test(q)).map((n) => stem(n.toLowerCase()));
  const subject = [...have].filter((t) => (!STOP.has(t) && !mine.has(t) && t !== wantYear && (t.length > 1 || short.includes(t)) && (t !== "go" || short.includes("go") || /golang/i.test(q))));
  const topic = topicOf(have, subject);

  const own = prepared(q, have, subject, topic, chat?.answers);
  if (own) return { kind: "prepared", items: [{ kind: "prepared", text: text(own.a), title: text(own.q) }], more: 0 };
  // these words decide which section is meant; what is left over is the subject
  const FRAME = new Set("where city country located location based live contact reach email phone linkedin github link website portfolio study studied education degree university college school certificate certification qualification looking open next interested hire hiring opportunity technology tech stack tool language strength who introduce summary overview yourself company background history employer cv resume career".split(" ").map(stem));
  const real = subject.filter((t) => !FRAME.has(t));
  const pick = (items) => ({ kind: items.length ? "quotes" : "none", items: items.slice(0, MAX_ITEMS), more: Math.max(0, items.length - MAX_ITEMS) });
  if (topic) {
    // where they would work may be in what they look for; pay, notice and visas are never guessed from other text
    const said = (topic === "remote" || topic === "contract") && p.looking && hits([...TOPICS[topic]].filter((t) => have.has(t)), terms(p.looking)) ? [{ kind: "looking", text: p.looking }] : [];
    return pick(said);
  }
  if (real.length || wantYear) {
    const found = matching(p, real, wantYear);
    // a skill by itself says little next to something done with it, so it goes last (the order above does that)
    return pick(found);
  }
  return pick(plain(p, q.toLowerCase()));
}

/**
 * What a question was about, for the count of topics: a name from a fixed list (TOPICS in sitestats.mjs), the project
 * the answer came from first, and the skills on this page it names. Never the question itself.
 */
export function subjectOf(page, chat, question, said = answer(page, chat, question)) {
  const q = text(question).normalize("NFKC"), have = terms(q), p = usable(page, chat?.use), first = said.items[0];
  const kinds = { entry: "recent", project: "projects", job: "experience", about: "about", skill: "skills", education: "education", looking: "looking", place: "about", link: "links", resume: "links" };
  const skills = p.skills.map((k) => text(k.name)).filter((n) => {
    if (n.length <= 2) return new RegExp(`(^|[^\\p{L}])${n.replace(/[^\p{L}\p{N}]/gu, "\\$&")}(?![\\p{L}\\p{N}+#])`, "u").test(q);
    const words = [...terms(n)];
    return words.length > 0 && words.every((w) => have.has(w));
  }).slice(0, 3);
  const subject = [...have].filter((t) => !STOP.has(t));
  return { topic: topicOf(have, subject) || (skills.length ? "skills" : kinds[first?.kind] || "other"), slug: first?.kind === "project" ? first.slug || "" : "", skills };
}

/** A few questions this page can answer, made from what is on it. The person's own prepared ones come first. */
export function suggest(page, chat, max = 6) {
  const p = usable(page, chat?.use), who = firstName(p.name), out = [];
  const add = (q) => { if (out.length < max && !out.includes(q) && answer(page, chat, q).kind !== "none") out.push(q); };
  for (const a of list(chat?.answers).slice(0, 3)) out.push(text(a.q));
  const seen = new Map();
  for (const x of [...p.entries.map((e) => list(e.skills)), ...p.projects.map((x) => list(x.tech))]) for (const s of x) seen.set(s, (seen.get(s) || 0) + 1);
  const top = [...seen].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s);
  if (top[0]) add(`What has ${who} built with ${top[0]}?`);
  if (p.projects[0]) add(`Tell me about ${text(p.projects[0].name)}`);
  add(`What is ${who} looking for?`);
  if (top[1]) add(`What has ${who} done with ${top[1]}?`);
  add(`What has ${who} worked on recently?`);
  add(`Where has ${who} worked?`);
  add(`What are ${who}'s main skills?`);
  return out.slice(0, max);
}
