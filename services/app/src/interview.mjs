// Practice interviews for one saved job. In the person's own rows, and only ever shown to them:
//   INTERVIEW#<id>              the job, the resume that was used, the questions, and the day it goes
//   INTERVIEWSAID#<id>#<q>      what they answered to one question, and to the one asked after it
// Text only: the browser reads the questions aloud and turns speech into text, and no sound ever reaches us. Neither row is
// in the connector (mcp/gate.mjs names what is), on a public page or in a resume. Entries are kept by id and never copied.
//
// What is asked, asked further and said about an answer is interview-words.mjs: fixed rules, nothing written by a model.
// The questions may have been written for the job by a model before (prepare.mjs, `written`). What a person answers here never goes to one.
// `compose` and `further` below are the two places where one could go. It must get only what may leave us: no private
// entry and nothing of a confidential company (`mayLeave` and `hide` in log.mjs, the way `outbound` in recall.mjs does it).
//
// The newest LIMITS.interviews are kept, each for as many days as the plan keeps an unused chat. DynamoDB deletes a row some
// time after its `expiresAt`; a row past it is treated as gone already.
import { LIMITS } from "./limits.mjs";
import { Refused, interviewFields, saidFields, kindNow } from "./check.mjs";
import { ID, all, bump, del, get, newId, put } from "./store.mjs";
import { chatLimits } from "./plan-gate.mjs";
import { wire as entryWire } from "./log.mjs";
import { gather } from "./plan.mjs";
import { jobOf, make } from "./prepare.mjs";
import { again, ask, look, readResume } from "./interview-words.mjs";

const GONE = "That practice interview is no longer here.", DAY = 86400;
const now = () => Math.floor(Date.now() / 1000), alive = (r) => !!r && r.expiresAt > now(), saidOf = (id) => `INTERVIEWSAID#${id}#`;
const idOf = (v) => { if (typeof v?.id !== "string" || !ID.test(v.id)) throw new Refused(GONE, 400); return v.id; };
const meta = (r) => ({ id: r.id, job: r.job, resume: r.resume || null, kind: r.kind, count: r.questions.length, createdAt: r.createdAt, goesAt: new Date(r.expiresAt * 1000).toISOString() });
const newest = (a, b) => (a.id < b.id ? 1 : -1);

const compose = (from) => ask(from);   // the ones written for the job come in as `written`
const further = (question, answer) => again(question, answer);

/** One question with its answer and what was in it. `entries` are those behind the questions, as they are today. */
function turn(q, said, entries) {
  const backing = q.backing.map((id) => entries.get(id)).filter(Boolean);
  const answer = said ? { text: said.text, again: said.again || "", more: said.more || "", at: said.at } : null;
  return { ...q, backing: backing.map((e) => e.id), answer, look: answer ? look(q, [said.text, said.more].filter(Boolean).join("\n"), backing) : null };
}
async function entriesOf({ db, sub }, questions) {
  const rows = await Promise.all([...new Set(questions.flatMap((q) => q.backing))].map((id) => get(db, sub, `ENTRY#${id}`)));
  return new Map(rows.filter(Boolean).map((r) => [r.id, entryWire(r)]));
}
async function sureOf({ db, sub }, id) { const row = await get(db, sub, `INTERVIEW#${id}`); if (!alive(row)) throw new Refused(GONE, 400); return row; }
async function drop({ db, sub }, id) {
  for (const r of await all(db, sub, saidOf(id))) await del(db, sub, r.sk);
  await del(db, sub, `INTERVIEW#${id}`);
}

export const interviewsRead = async ({ db, sub }) => ({ interviews: (await all(db, sub, "INTERVIEW#")).filter(alive).sort(newest).map(meta), max: LIMITS.interviews });

export async function interviewRead(ctx, query) {
  const row = await sureOf(ctx, idOf(query)), [entries, said] = await Promise.all([entriesOf(ctx, row.questions), all(ctx.db, ctx.sub, saidOf(row.id))]);
  const by = new Map(said.map((s) => [s.q, s]));
  return { interview: { ...meta(row), questions: row.questions.map((q) => turn(q, by.get(q.id), entries)), entries: [...entries.values()] } };
}

/** The resume that was named, else the one sent with the job, else the one changed last. One that is gone is passed over. */
async function resumeFor({ db, sub }, job, asked) {
  if (asked === "") return null;
  const docs = (await all(db, sub, "RDOC#")).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const one = docs.find((d) => d.id === asked) || docs.find((d) => d.id === job.resumeId) || docs[0];
  if (!one) return null;
  const body = await get(db, sub, `RBODY#${one.id}`);
  try { return { id: one.id, name: one.name || "Resume", doc: JSON.parse(body.body) }; } catch { return null; }
}

export async function interviewStart(ctx, body) {
  const { db, sub } = ctx, f = interviewFields(body), job = await jobOf(ctx, f.jobId);
  if (!(await bump(db, sub, "interviews", LIMITS.interviewsPerDay))) throw new Refused(`That is ${LIMITS.interviewsPerDay} practice interviews today, which is the limit. Rest a little, and go on tomorrow.`, 429);
  const [data, prep, resume, before, lim] = await Promise.all([gather(ctx), get(db, sub, `PREP#${job.id}`), resumeFor(ctx, job, f.resumeId), all(db, sub, "INTERVIEW#"), chatLimits(ctx)]);
  const at = new Date().toISOString(), id = newId(at), latest = [...data.entries].sort(newest);
  const questions = compose({
    job: { title: job.title, company: job.company || "" }, themes: make(job, prep, data).themes, written: prep?.written || [], resume: resume ? readResume(resume.doc) : undefined, profile: { targetRole: data.profile?.targetRole || "" },
    projects: data.projects.map((p) => ({ name: p.name, entries: latest.filter((e) => e.projectId === p.id).slice(0, 3).map((e) => e.id) })).filter((p) => p.entries.length),
    recent: latest.filter((e) => kindNow(e.kind) === "worked").slice(0, 3).map((e) => e.id), kind: f.kind, count: f.count, seed: id,
  });
  const row = { id, job: { id: job.id, title: job.title, company: job.company || "" }, resume: resume ? { id: resume.id, name: resume.name } : null, kind: f.kind, questions, createdAt: at, expiresAt: now() + lim.days * DAY };
  await put(db, sub, `INTERVIEW#${id}`, row, { fresh: true });
  for (const old of before.sort(newest).slice(LIMITS.interviews - 1)) await drop(ctx, old.id);
  return interviewRead(ctx, { id });
}

/** An answer, or `more`: the answer to what was asked after it. Answering again writes over the one before. */
export async function interviewAnswer(ctx, body) {
  const { db, sub } = ctx, f = saidFields(body), row = await sureOf(ctx, f.id), q = row.questions.find((x) => x.id === f.question), sk = `${saidOf(row.id)}${f.question}`;
  if (!q) throw new Refused(GONE, 400);
  const had = f.more === undefined ? null : await get(db, sub, sk);
  if (f.more !== undefined && !had?.again) throw new Refused("Answer the question first.", 400);
  if (!(await bump(db, sub, "answers", LIMITS.interviewAnswersPerDay))) throw new Refused(`That is ${LIMITS.interviewAnswersPerDay} answers today, which is the limit. What you said so far is kept.`, 429);
  const said = had ? { q: q.id, text: had.text, again: had.again, more: f.more } : { q: q.id, text: f.text, again: further(q, f.text) || "" };
  Object.assign(said, { at: new Date().toISOString(), expiresAt: row.expiresAt });
  await put(db, sub, sk, said);
  return { question: turn(q, said, await entriesOf(ctx, [q])) };
}

// Removing twice is fine: it is gone either way.
export async function interviewRemove(ctx, body) { await drop(ctx, idOf(body)); return {}; }

/** For the export: every one with its answers, while there is room (else `said: null`, to be read on its own). */
export async function interviewsAll({ db, sub }, room) {
  const out = [];
  for (const r of (await all(db, sub, "INTERVIEW#")).filter(alive)) {
    const by = new Map((await all(db, sub, saidOf(r.id))).map((s) => [s.q, s]));
    const said = r.questions.map((q) => { const s = by.get(q.id); return { question: q.q, answer: s?.text || "", again: s?.again || "", more: s?.more || "" }; });
    room -= Buffer.byteLength(JSON.stringify(said));
    out.push({ ...meta(r), said: room > 0 ? said : null });
  }
  return out;
}
