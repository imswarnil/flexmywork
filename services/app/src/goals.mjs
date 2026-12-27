// Goals: what the person is working towards, in their own words, with steps they tick. Nothing is
// suggested or written for them. A goal may point at a saved job or a watch, and names skills from
// their skills list. The plan takes the first open goal as its goal when the profile names no role.
import { randomBytes } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused, goalFields, goalStepFields } from "./check.mjs";
import { get, patch } from "./store.mjs";
import { kind } from "./work.mjs";
import { linkSkills } from "./log.mjs";

/** What a step of a plan holds besides its words: its part of the plan, its day, a note, and what it is measured by (journey.mjs). */
const extras = (s) => ({ ...(s.phase !== undefined ? { phase: s.phase } : {}), ...(s.due ? { due: s.due } : {}), ...(s.note ? { note: s.note } : {}), ...(s.measure ? { measure: s.measure } : {}) });
export const goalWire = (r) => ({ id: r.id, title: r.title, why: r.why || "", target: r.target || "", status: r.status || "open",
  steps: (r.steps || []).map((s) => ({ id: s.id, text: s.text, done: s.done === true, doneAt: s.doneAt || "", ...extras(s) })), skills: r.skills || [],
  ...(r.situation ? { situation: r.situation, role: r.role || "", hours: r.hours || 0, phases: r.phases || [] } : {}), jobId: r.jobId, watchId: r.watchId, createdAt: r.createdAt, updatedAt: r.updatedAt });

/** Open first, then the nearest target date (none last), then the oldest. The first of these is the plan's goal. */
export const goalOrder = (a, b) => ((a.status || "open") === "open" ? 0 : 1) - ((b.status || "open") === "open" ? 0 : 1)
  || (a.target || "9999").localeCompare(b.target || "9999") || (a.id < b.id ? -1 : 1);

const goals = kind({ prefix: "GOAL#", name: "goal", max: LIMITS.goals, fields: goalFields, wire: goalWire, sort: goalOrder,
  async before(ctx, f, id) {
    const { db, sub } = ctx;
    if (f.jobId && !(await get(db, sub, `JOB#${f.jobId}`))) throw new Refused("That job is no longer here.");
    if (f.watchId && !(await get(db, sub, `WATCH#${f.watchId}`))) throw new Refused("That watch is no longer here.");
    if (f.skills?.length) f.skills = await linkSkills(ctx, f.skills, { learning: true });   // a skill a goal needs is not one they have
    if (f.steps) {
      // a step sent with the id it has keeps its tick unless a new one is sent; one without an id is new
      const old = new Map(((id && (await get(db, sub, `GOAL#${id}`))?.steps) || []).map((s) => [s.id, s]));
      const now = new Date().toISOString(), used = new Set();
      f.steps = f.steps.map((s) => {
        const was = s.id && !used.has(s.id) ? old.get(s.id) : null;
        const sid = was ? s.id : randomBytes(6).toString("hex");
        used.add(sid);
        const done = s.done ?? was?.done === true;
        return { id: sid, text: s.text, ...extras({ ...was, ...s }), done, ...(done ? { doneAt: was?.done === true && was.doneAt ? was.doneAt : now } : {}) };
      });
    }
  } });

export const goalsRead = async (ctx) => ({ goals: await goals.list(ctx) });
export const goalWrite = async (ctx, body) => ({ goal: await goals.write(ctx, body) });
export const goalRemove = async (ctx, body) => { await goals.remove(ctx, body); return {}; };

/** Ticks one step, or takes the tick off. */
export async function goalStep({ db, sub }, body) {
  const f = goalStepFields(body), row = await get(db, sub, `GOAL#${f.id}`);
  if (!row || !(row.steps || []).some((s) => s.id === f.stepId)) throw new Refused("That step is no longer here.", 400);
  const now = new Date().toISOString();
  const steps = row.steps.map((s) => (s.id !== f.stepId ? s : f.done ? { id: s.id, text: s.text, ...extras(s), done: true, doneAt: s.done === true && s.doneAt ? s.doneAt : now } : { id: s.id, text: s.text, ...extras(s), done: false }));
  return { goal: goalWire(await patch(db, sub, `GOAL#${f.id}`, { steps }, { mustExist: true })) };
}
