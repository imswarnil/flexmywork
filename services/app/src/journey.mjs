// A plan to a job: from where the person is, to the role they want, by a day they choose. It is a goal (goals.mjs) whose steps have a
// part, a day and, where we can, a measure, so that it keeps itself: a step to log ten entries counts the entries.
//
// The steps come from fixed lists (journey-steps.mjs), one for each situation, filled with the person's own rows: the skills their saved jobs and
// openings ask for that their log does not show, and what they already have. No model is asked. `planDraft` answers a proposal
// and saves nothing; the person changes it and saves it as a goal.
import { LIMITS } from "./limits.mjs";
import { Refused, SITUATIONS } from "./check.mjs";
import { ID, all, get, today } from "./store.mjs";
import { asksOf, gather, jobWords } from "./plan.mjs";
import { goalWire, goalOrder } from "./goals.mjs";
import { propose, HOURS_A_SKILL } from "./journey-steps.mjs";

const DAY = 86400000;
const add = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);

/** What is asked for in the saved jobs and the openings that fit, against what the log and the skills list show. The most asked first. */
export function gaps({ jobs, watches, entries, skills, finder }) {
  const mine = new Set(skills.filter((s) => !s.wantToLearn).map((s) => finder.keyOf(s.name))), asked = new Map();
  for (const e of entries) for (const [k] of finder.seen(e)) mine.add(k);
  const ask = (k, name, where) => { const a = asked.get(k) || { name, where: [] }; if (!a.where.includes(where)) a.where.push(where); asked.set(k, a); };
  for (const j of jobs.filter((x) => (x.status || "saved") !== "closed")) for (const [k, n] of asksOf(finder, jobWords(j), j.company)) ask(k, n, [j.title, j.company].filter(Boolean).join(", "));
  for (const w of watches) for (const f of w.findings || []) for (const n of [...(f.have || []), ...(f.missing || [])]) ask(finder.keyOf(n), n, `${f.title}, ${w.company}`);
  const list = [...asked].sort((a, b) => b[1].where.length - a[1].where.length || a[1].name.localeCompare(b[1].name));
  return { mine, missing: list.filter(([k]) => !mine.has(k)).map(([, a]) => a), have: list.filter(([k]) => mine.has(k)).map(([, a]) => a) };
}

/** For each saved job still open: which of the skills its text names the person can show, and which not. */
export async function jobsFit(ctx) {
  const data = await gather(ctx), { mine } = gaps(data);
  return { fits: data.jobs.map((j) => {
    const asked = [...asksOf(data.finder, jobWords(j), j.company)], have = asked.filter(([k]) => mine.has(k)).map(([, n]) => n);
    return { id: j.id, have: have.slice(0, 20), missing: asked.filter(([k]) => !mine.has(k)).map(([, n]) => n).slice(0, 20), percent: asked.length ? Math.round((have.length / asked.length) * 100) : null };
  }) };
}

// ---- The proposal ----
/** What a plan for one job is about: the posting, or the company and its openings that fit. Nothing for the other plans. */
function aimOf(data, body) {
  if (body.situation !== "job") return null;
  const one = (list, id, gone) => { const row = typeof id === "string" && ID.test(id) ? list.find((x) => x.id === id) : null; if (!row) throw new Refused(gone, 400); return row; };
  if (body.jobId !== undefined) { const job = one(data.jobs, body.jobId, "That job is no longer here."); return { jobs: [{ ...job, status: "saved" }], watches: [], role: job.title, company: job.company || "", posting: true, text: [job.title, ...(job.requirements || []), job.text || ""].join("\n") }; }
  const watch = one(data.watches, body.watchId, "That company is no longer here."), fits = (watch.findings || []).filter((f) => f.match !== false);
  return { jobs: [], watches: [watch], role: watch.titles?.[0] || data.profile.targetRole || "", company: watch.company, posting: false, text: fits.slice(0, 12).map((f) => f.title).join("\n") };
}

export const planDraft = async (ctx, body) => { const { posting: _text, ...out } = await draftFor(ctx, body); return out; };
/** The proposal with the words of the posting it is for, which only a job that writes needs (writer-tasks.mjs). */
export async function draftFor(ctx, body) {
  if (!SITUATIONS.includes(body.situation)) throw new Refused("Say where you are starting from.");
  const now = today(), words = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const hours = Number.isInteger(body.hours) && body.hours >= 1 && body.hours <= 60 ? body.hours : 6;
  const target = typeof body.target === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.target) && !Number.isNaN(Date.parse(body.target)) ? body.target : "";
  if (target && target < add(now, 7)) throw new Refused("Give it at least a week from today.");
  if (target > add(now, 3 * 366)) throw new Refused("Plan up to three years ahead.");
  const data = await gather(ctx), aim = aimOf(data, body), { missing, have } = gaps(aim ? { ...data, jobs: aim.jobs, watches: aim.watches } : data), role = words(body.role, LIMITS.goalRole) || aim?.role || data.profile.targetRole || "";
  const chosen = (Array.isArray(body.learn) ? body.learn : []).map((s) => words(s, LIMITS.skillName)).filter(Boolean).slice(0, 6);
  const { draft, learn } = propose({ situation: body.situation, role, targetRole: data.profile.targetRole, jobs: data.jobs.length, missing, have, chosen, hours, now, target, company: aim?.company, posting: aim?.posting });
  const { jobs, watches } = aim || data;
  return { draft, posting: aim?.text || "", basis: { entries: data.entries.length, jobs: jobs.length, openings: watches.reduce((n, w) => n + (w.findings || []).filter((x) => x.match !== false).length, 0),
    missing: missing.slice(0, 12), have: have.slice(0, 12), later: missing.filter((m) => !learn.includes(m)).slice(0, 6).map((m) => m.name), hoursASkill: HOURS_A_SKILL } };
}

// ---- What the person's rows say about each step ----
const SENT = ["applied", "interview", "offer"];
function meter(data, goal) {
  const start = (goal.createdAt || "").slice(0, 10), since = (r) => (r.createdAt || "") >= (goal.createdAt || "");
  const shows = new Map();
  for (const e of data.entries.filter(since)) for (const [k] of data.finder.seen(e)) shows.set(k, (shows.get(k) || 0) + 1);
  return ({ by: what, of }) => {
    switch (what) {
      case "entries": return data.entries.filter(since).length;
      case "numbers": return data.entries.filter((e) => /\d/.test(e.text || "")).length;
      case "skill": return data.learned.has((of || "").toLowerCase()) ? 999 : shows.get(data.finder.keyOf(of || "")) || 0;
      case "learn-done": return data.learned.size;
      case "role": return data.profile.targetRole ? 1 : 0;
      case "resume": return data.resumes.length;
      case "resume-for-job": return data.resumes.filter((r) => r.jobId).length;
      case "follow": return data.watches.length;
      case "saved": return data.jobs.length;
      // a job closed after it was applied to still counts when we know the day it was sent
      case "applied": return data.jobs.filter((j) => SENT.includes(j.status) && (j.updatedAt || "").slice(0, 10) >= start).length;
      case "interview": return data.jobs.filter((j) => ["interview", "offer"].includes(j.status)).length;
      case "ready": return data.preps.reduce((n, p) => n + Object.keys(p.ready || {}).length, 0);
      case "projects": return data.projects.filter((p) => (p.problem || p.about || "").length > 40).length;
      case "site": return data.site?.published ? 1 : 0;
      default: return 0;
    }
  };
}

/** Every goal, with each measured step's count. A measured step is done when its number is reached, or when the person ticks it. */
export async function journeysRead(ctx) {
  const { db, sub } = ctx;
  const [data, resumes, preps, learns, site] = await Promise.all([gather(ctx), all(db, sub, "RDOC#", Infinity, { ProjectionExpression: "sk, jobId" }), all(db, sub, "PREP#"), all(db, sub, "LEARN#"), get(db, sub, "SITE")]);
  Object.assign(data, { resumes, preps, site, learned: new Set(learns.filter((l) => l.status === "done").map((l) => String(l.name).toLowerCase())) });
  const { missing } = gaps(data);
  return { goals: [...data.goals].sort(goalOrder).map((row) => {
    const read = meter(data, row), goal = goalWire(row);
    return { ...goal, steps: goal.steps.map((s) => { if (!s.measure) return s; const now = Math.min(read(s.measure), s.measure.need); return { ...s, now, done: s.done || now >= s.measure.need }; }) };
  }), missing: missing.slice(0, 12) };
}
