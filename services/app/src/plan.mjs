// The roadmap: a career plan made from the person's own rows and nothing else. No model is asked: skills
// are found by their names in the log and in the jobs the person saved, counted, and turned into ordered
// steps by fixed rules, each with the count or date it came from. The same rows always give the same plan.
// It is the person's own view of their own data, so private entries count and nothing is renamed.
import { createHash } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";
import { get, patch, all, today } from "./store.mjs";
import { SKILL_ICONS, PROPER, PLAIN, iconFor } from "./icons.mjs";

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hash = (text, n = 16) => createHash("sha256").update(text).digest("hex").slice(0, n);
/** Two spellings of one technology ("Postgres", "PostgreSQL") are one skill; any other name is itself. */
const keyOf = (name) => (iconFor(name) ? `i:${iconFor(name)}` : `n:${name.trim().toLowerCase()}`);
const whole = (alts, flags) => (alts.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join("|")})(?![\\p{L}\\p{N}+#]|\\.[\\p{L}\\p{N}])`, flags) : null);

/** A single letter that is no language: "Series C", "C-level", "R&D", "Maria C. Lopez". */
const notOne = (text, at) => /\b(?:series|round|class|type|grade|tier|level|plan|section|schedule|appendix|option|exhibit|vitamin|hepatitis|building|block|part)\s+(?:[A-Z]\s*(?:,|and|or|to|&)\s*)*$/i.test(text.slice(Math.max(0, at - 40), at)) || /^.(?:-(?:level|suite)|\s*&\s*[A-Z]\b|\.\s+[A-Z][a-z]|\s+suite\b)/.test(text.slice(at, at + 12));
/**
 * Finds skills in text by name. The names looked for: the person's skills, their projects' tech, and the
 * built-in list of technology names. A name must stand as a whole word. A built-in name is found only as
 * the technology is written ("Go", "REST", "Excel"), so a plain word is not read as a skill.
 */
export function skillFinder(skills, projects) {
  const known = new Map();   // key -> { key, name, own, skill }
  const loose = new Map(), exact = new Map();   // the text to find -> key
  const own = (name, skill) => {
    const key = keyOf(name);
    if (!known.has(key)) known.set(key, { key, name, own: true, skill });
    else if (skill && !known.get(key).skill) known.get(key).skill = skill;
    // a name that is also a plain word ("Go", "C", "Excel") is found only as the person wrote it; any other whatever the capitals
    if (name.length <= 2 || PLAIN.has(name.toLowerCase())) exact.set(name, key); else loose.set(name.toLowerCase(), key);
  };
  for (const s of skills) own(s.name, s);
  for (const p of projects) for (const t of p.tech || []) own(t);
  for (const name of Object.keys(SKILL_ICONS)) {
    const key = keyOf(name);
    if (!known.has(key)) known.set(key, { key, name: PROPER[name] || name, own: false });
    if (PLAIN.has(name)) { if (!exact.has(PROPER[name])) exact.set(PROPER[name], key); }
    else if (!loose.has(name)) loose.set(name, key);
  }
  const tagged = new Map();   // a tag -> key: "react-native" for React Native
  for (const [text, key] of loose) tagged.set(text.replace(/\s+/g, "-"), key);
  for (const [text, key] of exact) if (!tagged.has(text.toLowerCase())) tagged.set(text.toLowerCase(), key);
  const longest = (m) => [...m.keys()].sort((a, b) => b.length - a.length).map(literal);
  const looseRe = whole(longest(loose), "giu"), exactRe = whole(longest(exact), "gu");
  /** The skills named in `text`: key -> the name to show (the person's own spelling, else as the text has it). */
  const find = (text) => {
    const out = new Map();
    if (typeof text !== "string" || !text) return out;
    const hit = (key, as) => { if (!out.has(key)) out.set(key, known.get(key).own ? known.get(key).name : as); };
    const hits = [];
    if (looseRe) for (const m of text.matchAll(looseRe)) hits.push([m.index, loose.get(m[0].toLowerCase()), m[0]]);
    if (exactRe) for (const m of text.matchAll(exactRe)) if (m[0].length > 1 || !notOne(text, m.index)) hits.push([m.index, exact.get(m[0]), m[0]]);
    let end = -1;   // "React Native" is React Native, not also React: a name inside a longer one is not counted
    for (const [at, key, as] of hits.sort((a, b) => a[0] - b[0] || b[2].length - a[2].length)) {
      if (at < end || !key) continue;
      end = at + as.length;
      hit(key, as);
    }
    return out;
  };
  /** The skills an entry shows: named on it, one of its tags, or named in its text. */
  const seen = (entry) => {
    const out = find(entry.text);
    for (const name of entry.skills || []) { const key = keyOf(name); if (!known.has(key)) known.set(key, { key, name, own: true }); out.set(key, known.get(key).own ? known.get(key).name : name); }
    for (const tag of entry.tags || []) { const key = tagged.get(tag); if (key && !out.has(key)) out.set(key, known.get(key).name); }
    return out;
  };
  return { find, seen, known, keyOf };
}

/** Whole months from one day to another. */
function monthsBetween(from, to) {
  const [y1, m1, d1] = from.split("-").map(Number), [y2, m2, d2] = to.split("-").map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}
const daysBetween = (from, to) => Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000));
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Everything the plan and the interview preparation read, in one go. */
export async function gather({ db, sub }) {
  const [profile = {}, skills, projects, jobs, watches, entries, goals] = await Promise.all([get(db, sub, "PROFILE"), all(db, sub, "SKILL#"), all(db, sub, "PROJECT#"),
    all(db, sub, "JOB#"), all(db, sub, "WATCH#"), all(db, sub, "ENTRY#", LIMITS.searchScan), all(db, sub, "GOAL#")]);
  return { profile, skills, projects, jobs, watches, entries, goals, finder: skillFinder(skills, projects) };
}
/** The skills an employer asks for, without its own name: an opening at GitLab says GitLab in every line, which is no skill to learn. */
export function asksOf(finder, text, company = "") {
  const bare = company.replace(/[,.]?\s+(inc|ltd|llc|limited|gmbh|corp|corporation|pvt ltd|private limited)\.?$/i, "").trim(), own = bare && finder.keyOf(bare);
  return new Map([...finder.find(text)].filter(([key]) => key !== own));
}
export const jobWords = (j) => [j.title, ...(j.requirements || []), j.text].filter(Boolean).join("\n");

function make({ profile, skills, jobs, watches, entries, goals = [], finder }, done = {}) {
  const now = today();
  // what the log shows
  const have = new Map();
  for (const e of entries) {
    // a point read from a resume covers the time of its job, up to now when the job is still held
    const from = e.dateFrom ? `${e.dateFrom}-01-01`.slice(0, 10) : e.date, to = e.dateFrom && !e.dateTo ? now : e.date;
    for (const [key, name] of finder.seen(e)) {
      const h = have.get(key) || { key, name, count: 0, firstUsed: from, lastUsed: to };
      h.count += 1;
      if (from < h.firstUsed) h.firstUsed = from;
      if (to > h.lastUsed) h.lastUsed = to;
      have.set(key, h);
    }
  }
  // what the saved jobs and the watches ask for
  const open = jobs.filter((j) => (j.status || "saved") !== "closed");
  const asked = new Map(), perJob = new Map();
  const ask = (key, name, where, id) => { const a = asked.get(key) || { key, name, jobs: new Set(), watches: new Set() }; a[where].add(id); asked.set(key, a); };
  for (const j of open) { const found = asksOf(finder, jobWords(j), j.company); perJob.set(j.id, found); for (const [key, name] of found) ask(key, name, "jobs", j.id); }
  for (const w of watches) for (const [key, name] of finder.find([...(w.titles || []), ...(w.keywords || [])].join("\n"))) ask(key, name, "watches", w.id);
  const total = (a) => a.jobs.size + a.watches.size;
  const byAsk = (a, b) => total(b) - total(a) || a.name.localeCompare(b.name);
  const where = (a) => `Asked for in ${[a.jobs.size ? count(a.jobs.size, "saved job") : "", a.watches.size ? count(a.watches.size, "watch", "watches") : ""].filter(Boolean).join(" and ")}.`;
  const listed = new Map(skills.map((s) => [finder.keyOf(s.name), s]));
  const icon = (key, name) => listed.get(key)?.icon || iconFor(name) || (key.startsWith("i:") ? key.slice(2) : undefined);

  // the goal
  const watch = watches.find((w) => (w.titles || []).length), job = open[0];
  // the person's own first open goal: the nearest target date, then the oldest (the order goals.mjs lists them in)
  const own = goals.filter((g) => (g.status || "open") === "open").sort((a, b) => (a.target || "9999").localeCompare(b.target || "9999") || (a.id < b.id ? -1 : 1))[0];
  const goal = profile.targetRole ? { title: profile.targetRole, company: "", from: "profile" }
    : own ? { title: own.title, company: jobs.find((j) => j.id === own.jobId)?.company || watches.find((w) => w.id === own.watchId)?.company || "", from: "goal", goalId: own.id, target: own.target || "",
      steps: { done: (own.steps || []).filter((x) => x.done === true).length, total: (own.steps || []).length } }
    : watch ? { title: watch.titles[0], company: watch.company, from: "watch" }
    : job ? { title: job.title, company: job.company || "", from: "job" } : { title: "", company: "", from: "" };

  const steps = [];
  const step = (id, kind, title, reason, more = {}) => steps.push({ id, kind, title, reason, ...more, done: typeof done[id] === "string", doneAt: typeof done[id] === "string" ? done[id] : "" });
  if (!goal.from) step("goal", "goal", "Set the role you want", "No role is set on your profile, and there is no watch or saved job to take one from.");
  const wanted = [...asked.values()].sort(byAsk);
  for (const a of wanted.filter((x) => !have.has(x.key)).slice(0, 4)) step(`learn:${hash(a.key)}`, "learn", `Learn ${a.name}`, `${where(a)} Nothing in your log shows it yet.`, { skill: a.name });
  for (const a of wanted.filter((x) => have.has(x.key) && monthsBetween(have.get(x.key).lastUsed, now) > LIMITS.planStaleMonths).slice(0, 2)) {
    step(`refresh:${hash(a.key)}`, "refresh", `Use ${have.get(a.key).name} again`, `${where(a)} Last in your log ${count(monthsBetween(have.get(a.key).lastUsed, now), "month")} ago.`, { skill: have.get(a.key).name });
  }
  for (const a of wanted.filter((x) => have.has(x.key) && have.get(x.key).count < LIMITS.planThin && monthsBetween(have.get(x.key).lastUsed, now) <= LIMITS.planStaleMonths).slice(0, 2)) {
    const h = have.get(a.key);
    step(`prove:${hash(a.key)}`, "prove", `Log more ${h.name} work`, `${where(a)} ${count(h.count, "entry", "entries")} in your log ${h.count === 1 ? "shows" : "show"} it.`, { skill: h.name });
  }
  const toLearn = skills.filter((s) => s.wantToLearn === true && !have.has(finder.keyOf(s.name))).sort((a, b) => a.name.localeCompare(b.name));
  for (const s of toLearn.filter((x) => !asked.has(finder.keyOf(x.name))).slice(0, 2)) step(`learn:${hash(finder.keyOf(s.name))}`, "learn", `Start on ${s.name}`, "You marked it as one to learn. Nothing in your log shows it yet.", { skill: s.name });
  const last = entries.reduce((d, e) => (e.date > d ? e.date : d), ""), first = entries.reduce((d, e) => (!d || e.date < d ? e.date : d), "");
  if (!last) step("log", "log", "Write your first entry", "Your log is empty, so there is nothing yet to build a plan from.");
  else if (daysBetween(last, now) > LIMITS.planQuietDays) step("log", "log", "Write down what you did lately", `Your last entry is ${count(daysBetween(last, now), "day")} old.`);
  for (const j of open.filter((x) => (x.status || "saved") === "saved")) {
    const names = perJob.get(j.id);
    if (!names.size || ![...names.keys()].every((key) => have.has(key))) continue;
    if (steps.filter((s) => s.kind === "apply").length >= 2) break;
    step(`apply:${j.id}`, "apply", `Apply to ${j.title}${j.company ? ` at ${j.company}` : ""}`, `Your log shows ${names.size === 1 ? "the one skill" : `all ${names.size} skills`} its text names.`, { jobId: j.id });
  }

  return {
    goal,
    have: [...have.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 100)
      .map((h) => ({ name: h.name, icon: icon(h.key, h.name), count: h.count, firstUsed: h.firstUsed, lastUsed: h.lastUsed, level: listed.get(h.key)?.level, asked: asked.has(h.key) ? total(asked.get(h.key)) : 0 })),
    missing: [...wanted.filter((a) => !have.has(a.key)).map((a) => ({ name: a.name, icon: icon(a.key, a.name), jobs: a.jobs.size, watches: a.watches.size, wantToLearn: listed.get(a.key)?.wantToLearn === true })),
      ...toLearn.filter((s) => !asked.has(finder.keyOf(s.name))).map((s) => ({ name: s.name, icon: s.icon || iconFor(s.name), jobs: 0, watches: 0, wantToLearn: true }))].slice(0, 100),
    steps: steps.slice(0, LIMITS.planSteps),
    basis: { entries: entries.length, jobs: open.length, watches: watches.length, firstEntry: first, lastEntry: last },
  };
}

export async function planRead(ctx) {
  const [data, row] = await Promise.all([gather(ctx), get(ctx.db, ctx.sub, "PLAN")]);
  return { plan: make(data, row?.done) };
}

/** Ticks a step, or takes the tick off. Ticks of steps the plan no longer holds are dropped here. */
export async function planStep(ctx, body) {
  const { db, sub } = ctx;
  if (typeof body.id !== "string" || body.id.length > 60 || typeof body.done !== "boolean") throw new Refused("Invalid request.", 400);
  const [data, row] = await Promise.all([gather(ctx), get(db, sub, "PLAN")]);
  const ids = new Set(make(data).steps.map((s) => s.id));
  if (!ids.has(body.id)) throw new Refused("That step is no longer in your plan.", 400);
  const done = Object.fromEntries(Object.entries(row?.done || {}).filter(([id, at]) => ids.has(id) && typeof at === "string"));
  if (body.done) done[body.id] ||= new Date().toISOString(); else delete done[body.id];
  await patch(db, sub, "PLAN", { done });
  return { plan: make(data, done) };
}
