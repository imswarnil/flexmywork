// Getting ready for an interview for one saved job. The themes are the job's own words (the skills it
// names and its requirement lines); under each are the person's own log entries that answer it, found by
// shared words; a theme with none is a gap. The questions are fixed forms around the job's words, and the
// checklist is a fixed list. A model is asked only when the person presses for questions written for the job (`prepareQuestions`).
import { createHash } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused, prepFields } from "./check.mjs";
import { ID, all, get, patch, bump, today } from "./store.mjs";
import { wire as entryWire } from "./log.mjs";
import { projectWire } from "./wires.mjs";
import { asksOf, gather, jobWords } from "./plan.mjs";
import { write } from "./writer.mjs";
import { daysOf } from "./prepare-days.mjs";
import { COMMON, mainWords } from "./prepare-words.mjs";

const GONE = "That job is no longer here.";
const hash = (text, n) => createHash("sha256").update(text).digest("hex").slice(0, n);

/** The lines of a job that say what the work is: its requirements, else the list items of its text. */
export function duties(job) {
  const lines = (job.requirements || []).length ? job.requirements : String(job.text || "").split("\n").map((l) => l.match(/^\s*(?:-|\d+\.)\s+(.{12,})$/)?.[1]).filter(Boolean);
  const out = [];
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, " ").trim().slice(0, LIMITS.requirementLength);
    if (mainWords(line).length >= 2 && !out.includes(line)) out.push(line);
    if (out.length >= LIMITS.prepareDuties) break;
  }
  return out;
}

/** Projects to tell as a story: the ones that say what was wrong and what changed, and that were built with something the job names. */
function stories(job, projects, finder) {
  const asked = new Set(asksOf(finder, jobWords(job), job.company).keys());
  return projects.filter((p) => p.problem && (p.outcome || p.results?.length)).map((p) => ({ p, skills: (p.tech || []).filter((t) => asked.has(finder.keyOf(t))) })).filter((x) => x.skills.length)
    .sort((a, b) => b.skills.length - a.skills.length || (a.p.id < b.p.id ? 1 : -1)).slice(0, LIMITS.prepareStories)
    .map(({ p, skills }) => { const w = projectWire(p); return { id: w.id, name: w.name, problem: w.problem, highlights: w.highlights.slice(0, 3), outcome: w.outcome, results: w.results, skills }; });
}

export function make(job, prep, { entries, projects = [], finder }) {
  const notes = prep?.notes || {}, checks = prep?.checks || {}, ready = prep?.ready || {};
  const newest = (a, b) => b.score - a.score || (a.entry.id < b.entry.id ? 1 : -1);
  const top = (list) => list.sort(newest).slice(0, LIMITS.prepareEvidence).map(({ entry, score }) => ({ entry: entryWire(entry), score }));
  const shows = entries.map((e) => ({ e, seen: finder.seen(e), words: new Set(mainWords([e.text, (e.tags || []).join(" "), e.project, (e.skills || []).join(" ")].filter(Boolean).join("\n"))) }));
  const themes = [];
  for (const [key, name] of [...asksOf(finder, jobWords(job), job.company)].slice(0, LIMITS.prepareSkills)) {
    const named = (e) => (e.skills || []).some((s) => finder.keyOf(s) === key);
    themes.push({ id: `skill:${hash(key, 16)}`, kind: "skill", title: name, question: `Tell me about a time you used ${name}.`,
      evidence: top(shows.filter((x) => x.seen.has(key)).map((x) => ({ entry: x.e, score: named(x.e) ? 1 : 0.8 }))) });
  }
  for (const line of duties(job)) {
    const asked = mainWords(line), found = [];
    for (const x of shows) {
      const hit = asked.filter((w) => x.words.has(w)).length;
      if (hit >= Math.min(2, asked.length) && hit / asked.length >= 0.34) found.push({ entry: x.e, score: Math.round((hit / asked.length) * 100) / 100 });
    }
    themes.push({ id: `duty:${hash(line.toLowerCase(), 12)}`, kind: "duty", title: line, question: `Tell me about your experience with this: "${line}"`, evidence: top(found) });
  }
  // written for this job and this log by the help with writing, when the person asked for it: they come before the ones made by rule
  const byId = new Map(entries.map((e) => [e.id, e]));
  const written = (prep?.written || []).map((x) => ({ id: `asked:${hash(x.q.toLowerCase(), 12)}`, question: x.q, why: x.why || "", tip: x.tip || "", evidence: (x.from || []).flatMap((id) => (byId.has(id) ? [{ entry: entryWire(byId.get(id)), score: 1 }] : [])) }));
  for (const t of [...themes, ...written]) { t.note = typeof notes[t.id] === "string" ? notes[t.id] : ""; t.ready = ready[t.id] === true; }
  const gaps = themes.filter((t) => !t.evidence.length).map((t) => t.id), covered = themes.length - gaps.length;
  const list = [
    gaps.length ? ["gaps", `Think of an answer for each of the ${gaps.length === 1 ? "one theme" : `${gaps.length} themes`} your log does not cover.`] : null,
    covered ? ["stories", `Pick one entry to tell as a story for each of the ${covered === 1 ? "one theme" : `${covered} themes`} your log covers.`] : null,
    job.company ? ["company", `Read about ${job.company}: what it makes and who uses it.`] : null,
    ["questions", "Write three questions to ask them."],
    job.url ? ["link", "Open the posting again and check that nothing changed."] : null,
    ["notes", "Read your notes once more before the call."],
  ].filter(Boolean);
  const checklist = list.map(([id, text]) => ({ id, text, done: checks[id] === true }));
  return { date: prep?.date || "", days: daysOf(prep?.date, themes, checklist, today()), job: { id: job.id, title: job.title, company: job.company || "", status: job.status || "saved", hasText: !!job.text }, themes, gaps,
    written, checklist, stories: stories(job, projects, finder), note: typeof notes.general === "string" ? notes.general : "",
    common: COMMON.map((c) => ({ ...c, note: notes[c.id] || "", ready: ready[c.id] === true })), ask: notes.ask || "", after: notes.after || "" };
}

export const jobOf = async ({ db, sub }, jobId) => {
  const job = typeof jobId === "string" && ID.test(jobId) ? await get(db, sub, `JOB#${jobId}`) : null;
  if (!job) throw new Refused(GONE, 400);
  return job;
};

export async function prepareRead(ctx, { jobId } = {}) {
  const job = await jobOf(ctx, jobId);
  if (!(await bump(ctx.db, ctx.sub, "searches", LIMITS.searchesPerDay))) throw new Refused(`That is ${LIMITS.searchesPerDay} searches today, which is the limit. Search again tomorrow.`, 429);
  const [data, prep] = await Promise.all([gather(ctx), get(ctx.db, ctx.sub, `PREP#${job.id}`)]);
  return { prepare: make(job, prep, data) };
}

/** Questions for this job, written from its posting and the log (writer-tasks.mjs, `questions`). They take the place of the ones before; notes stay. */
export async function prepareQuestions(ctx, body) {
  const job = await jobOf(ctx, body.jobId), out = await write(ctx, { task: "questions", job: { title: job.title, company: job.company || "", text: job.text || (job.requirements || []).join("\n") } });
  const saved = await patch(ctx.db, ctx.sub, `PREP#${job.id}`, { written: out.questions });
  return { prepare: make(job, saved, await gather(ctx)), credits: out.credits, left: out.left };
}

/** The days of the interviews that have one, so that the page can open on the next: { jobId: "2027-01-05" }. */
export const prepDates = async ({ db, sub }) => ({ dates: Object.fromEntries((await all(db, sub, "PREP#")).filter((p) => p.date).map((p) => [p.sk.slice(5), p.date])) });

/** Keeps the person's own answer for one theme, or a tick on the checklist. */
export async function prepareNote(ctx, body) {
  const { db, sub } = ctx, f = prepFields(body);
  const job = await jobOf(ctx, f.jobId);
  const prep = (await get(db, sub, `PREP#${job.id}`)) || {};
  const notes = { ...(prep.notes || {}) }, checks = { ...(prep.checks || {}) };
  if (f.date !== undefined) return { prepare: make(job, await patch(db, sub, `PREP#${job.id}`, { date: f.date }), await gather(ctx)) };
  if (f.ready !== undefined) {
    const ready = { ...(prep.ready || {}) };
    if (f.ready && Object.keys(ready).length < LIMITS.prepNotes) ready[f.themeId] = true; else delete ready[f.themeId];
    return { prepare: make(job, await patch(db, sub, `PREP#${job.id}`, { ready }), await gather(ctx)) };
  }
  if (f.check) { if (f.done) checks[f.check] = true; else delete checks[f.check]; }
  else if (f.note) {
    if (!Object.hasOwn(notes, f.themeId) && Object.keys(notes).length >= LIMITS.prepNotes) throw new Refused(`You can keep up to ${LIMITS.prepNotes} notes for one job.`);
    notes[f.themeId] = f.note;
  } else delete notes[f.themeId];
  const saved = await patch(db, sub, `PREP#${job.id}`, { notes, checks });
  return { prepare: make(job, saved, await gather(ctx)) };
}
