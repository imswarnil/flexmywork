// "Ideas for you" on Projects: the person's own rows, handed to `choose`, and what they did with each idea (one small row, IDEAS).
// Private to them, like everything they plan.
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";
import { all, get, patch } from "./store.mjs";
import { gather } from "./plan.mjs";
import { gaps } from "./journey.mjs";
import { projectWrite } from "./work.mjs";
import { firstTasks } from "./project-plan.mjs";
import { firstCards, suggest } from "./project-ideas.mjs";

const ROW = "IDEAS";

/**
 * Which ideas, and why each. Today: the fixed list and fixed rules of project-ideas.mjs; no model is asked.
 *
 * A model goes here, and only here. It must be given what `outbound` in recall.mjs lets out and never `facts` itself: no private
 * entry, nothing of a confidential company and its name nowhere, the names of jobs and industries here included (`work(ctx).hide`).
 * It answers in the shape of `suggest`; a reason that names nothing of the person's own is dropped, not shown.
 */
async function choose(facts, _ctx) { return suggest(facts); }

/**
 * What the ideas are for: `watch` is the id of a company they want to work at, `role` another role than the one on their profile. With
 * neither, everything they have counts. The company's openings that fit then stand for the jobs, with the ones they saved there.
 */
export function aimOf({ watches = [], jobs = [] }, { watch, role } = {}) {
  if (watch !== undefined && watch !== "") {
    const one = watches.find((w) => w.id === watch);
    if (!one) throw new Refused("That company is no longer here.", 400);
    const there = (j) => (j.company || "").trim().toLowerCase() === one.company.trim().toLowerCase();
    return { role: one.titles?.[0] || "", company: one.company, watches: [{ ...one, findings: (one.findings || []).filter((f) => f.match !== false) }], jobs: jobs.filter(there) };
  }
  const words = typeof role === "string" ? role.replace(/\s+/g, " ").trim().slice(0, LIMITS.goalRole) : "";
  return words ? { role: words, company: "", watches: [], jobs: [] } : null;
}

async function facts(ctx, query) {
  const { db, sub } = ctx, [data, learns, companies, row] = await Promise.all([gather(ctx), all(db, sub, "LEARN#"), all(db, sub, "COMPANY#"), get(db, sub, ROW)]), aim = aimOf(data, query);
  const counts = new Map();
  for (const s of data.skills.filter((x) => x.wantToLearn !== true)) counts.set(data.finder.keyOf(s.name), { name: s.name, count: 0 });
  for (const e of data.entries) for (const [k, name] of data.finder.seen(e)) { const c = counts.get(k) || { name, count: 0 }; c.count++; counts.set(k, c); }
  const learning = [...learns.filter((r) => r.kind === "skill" && r.status !== "done").map((r) => r.name), ...data.skills.filter((s) => s.wantToLearn === true).map((s) => s.name)];
  const newest = [...companies].sort((a, b) => (b.start || "").localeCompare(a.start || ""));
  return {
    row, basis: { entries: data.entries.length, skills: data.skills.length, jobs: data.jobs.length },
    given: { shown: [...counts.values()], missing: gaps(aim ? { ...data, jobs: aim.jobs, watches: aim.watches } : data).missing.map((m) => ({ name: m.name, from: m.where })), learning, aimed: !!aim, role: (aim ? aim.role : data.profile.targetRole) || "", projects: data.projects.map((p) => p.name),
      industries: [...newest.filter((c) => c.industry).map((c) => ({ name: c.industry, from: c.name })), ...data.projects.filter((p) => p.industry).map((p) => ({ name: p.industry, from: p.name })), ...(data.profile.industries || []).map((name) => ({ name, from: "" }))],
      skip: [...(row?.hidden || []), ...(row?.started || [])], max: LIMITS.projectIdeas },
  };
}

export async function ideasRead(ctx, query) {
  const { given, basis, row } = await facts(ctx, query);
  return { ideas: await choose(given, ctx), basis, hidden: (row?.hidden || []).length };
}

const idOf = (body) => { if (typeof body.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(body.id)) throw new Refused("That idea is no longer here.", 400); return body.id; };
const noted = (list, id) => [...new Set([...(list || []), id])].slice(-LIMITS.ideasNoted);

/** "Not for me", or with `all: true` every hidden one is back. */
export async function ideaHide(ctx, body) {
  if (body.all === true) { await patch(ctx.db, ctx.sub, ROW, { hidden: "" }); return {}; }
  const id = idOf(body), row = await get(ctx.db, ctx.sub, ROW);
  await patch(ctx.db, ctx.sub, ROW, { hidden: noted(row?.hidden, id) });
  return {};
}

/** A project with its first cards. Only skills the person already shows are written on it: what it would teach them is not theirs yet. */
export async function ideaStart(ctx, body) {
  const id = idOf(body), { given, row } = await facts(ctx, body), idea = (await choose({ ...given, max: Infinity }, ctx)).find((i) => i.id === id);
  if (!idea) throw new Refused("That idea is no longer here.", 400);
  const { project } = await projectWrite(ctx, { name: idea.name, summary: idea.about, kind: idea.kind, status: "idea", tech: idea.uses.slice(0, LIMITS.tech) });
  const tasks = await firstTasks(ctx, project.id, firstCards(idea));
  await patch(ctx.db, ctx.sub, ROW, { started: noted(row?.started, id) });
  return { project, tasks };
}
export const ideasExport = (row) => ({ hidden: row?.hidden || [], started: row?.started || [] });
