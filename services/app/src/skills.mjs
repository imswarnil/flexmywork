// What the person's own rows say about their skills: how often an entry shows each one, when it was last
// seen, in which projects, and the lines that name it, word for word. Also skills the log names that are
// not in their list yet: only suggested, never added, and one set aside is not suggested again.
//
// Strengths, and what they work on, are here too. Those rows are the person's own notes: no published page,
// resume or tool reads them (mcp/gate.mjs lets a tool read only the rows it names, and these are not named).
import { helpedIn } from "./propose.mjs";
import { LIMITS } from "./limits.mjs";
import { Refused, strengthFields, oneLine } from "./check.mjs";
import { get, patch, all, today } from "./store.mjs";
import { iconFor } from "./icons.mjs";
import { kind } from "./work.mjs";
import { skillFinder } from "./plan.mjs";

const IGNORED = "SKILLIGNORE";
/** The sentence of a text that names the skill, else its first one. Cut with dots when it is long, never changed. */
function lineOf(text, key, finder) {
  const parts = String(text || "").split(/\n+|(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const line = parts.find((p) => finder.find(p).has(key)) || parts[0] || "";
  return line.length > LIMITS.evidenceLine ? `${line.slice(0, LIMITS.evidenceLine - 1).trimEnd()}\u2026` : line;
}

export async function evidenceRead({ db, sub }) {
  const [skills, projects, entries, row] = await Promise.all([all(db, sub, "SKILL#"), all(db, sub, "PROJECT#"), all(db, sub, "ENTRY#", LIMITS.searchScan), get(db, sub, IGNORED)]);
  const finder = skillFinder(skills, projects), now = today(), found = new Map(), byId = new Map(projects.map((p) => [p.id, p]));
  const at = (key, name) => { if (!found.has(key)) found.set(key, { name, count: 0, first: "", last: "", projects: new Map(), lines: [] }); return found.get(key); };
  for (const e of [...entries].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1))) {
    // a point read from a resume covers the time of its job, up to now when the job is still held (as in plan.mjs)
    const from = e.dateFrom ? `${e.dateFrom}-01-01`.slice(0, 10) : e.date, to = e.dateFrom && !e.dateTo ? now : e.date, project = byId.get(e.projectId);
    for (const [key, name] of finder.seen(e)) {
      const f = at(key, name);
      f.count += 1;
      if (!f.first || from < f.first) f.first = from;
      if (to > f.last) f.last = to;
      if (project) f.projects.set(project.id, project.name);
      if (f.lines.length < LIMITS.evidenceLines) f.lines.push({ from: "entry", id: e.id, date: e.dateFrom ? "" : e.date, text: lineOf(e.text, key, finder), project: project?.name || e.project || "" });
    }
  }
  for (const p of projects) {
    const says = [p.summary, ...(p.highlights || []), p.outcome, p.about].filter(Boolean).join("\n"), named = finder.find(says);
    for (const key of new Set([...(p.tech || []).map(finder.keyOf), ...named.keys()])) {
      const f = at(key, named.get(key) || finder.known.get(key)?.name);
      f.projects.set(p.id, p.name);
      if (named.has(key) && f.lines.length < LIMITS.evidenceLines) f.lines.push({ from: "project", id: p.id, date: "", text: lineOf(says, key, finder), project: p.name });
    }
  }
  const wire = (f) => ({ count: f.count, first: f.first, last: f.last, projects: [...f.projects].map(([id, name]) => ({ id, name })).slice(0, LIMITS.evidenceProjects), lines: f.lines });
  const none = { count: 0, first: "", last: "", projects: [], lines: [] };
  const listed = new Set(skills.map((s) => finder.keyOf(s.name))), ignored = row?.names || [], aside = new Set(ignored.map(finder.keyOf));
  const helped = entries.filter(helpedIn);
  return {
    skills: skills.map((s) => { const f = found.get(finder.keyOf(s.name)); return { id: s.id, ...(f ? wire(f) : none) }; }),
    found: [...found].filter(([key, f]) => !listed.has(key) && !aside.has(key) && f.name && f.count > 0).sort(([, a], [, b]) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, LIMITS.evidenceFound)
      .map(([, f]) => ({ name: f.name, icon: iconFor(f.name), ...wire(f) })),
    ignored,
    helped: { count: helped.length, lines: helped.slice(0, LIMITS.evidenceLines).map((e) => ({ from: "entry", id: e.id, date: e.dateFrom ? "" : e.date, text: lineOf(e.text, "", finder), project: byId.get(e.projectId)?.name || e.project || "" })) },
  };
}

/** Sets a suggestion aside, or takes it back. */
export async function skillIgnore({ db, sub }, body) {
  const name = oneLine(body.name ?? "", LIMITS.skillName, "The skill");
  if (!name || typeof body.ignore !== "boolean") throw new Refused("Invalid request.", 400);
  const rest = ((await get(db, sub, IGNORED))?.names || []).filter((n) => n.toLowerCase() !== name.toLowerCase());
  const names = body.ignore ? [...rest, name].slice(-LIMITS.skillsIgnored) : rest;
  await patch(db, sub, IGNORED, { names });
  return { ignored: names };
}

export const strengthWire = (r) => ({ id: r.id, kind: r.kind, title: r.title, text: r.text || "", doing: r.doing || "", skills: r.skills || [], proof: r.proof || [], createdAt: r.createdAt, updatedAt: r.updatedAt });
const strengths = kind({ prefix: "STRENGTH#", name: "line", max: LIMITS.strengths, fields: strengthFields, wire: strengthWire, sort: (a, b) => (a.id < b.id ? 1 : -1) });
export const strengthsRead = async (ctx) => ({ strengths: await strengths.list(ctx) });
export const strengthWrite = async (ctx, body) => ({ strength: await strengths.write(ctx, body) });
export const strengthRemove = async (ctx, body) => { await strengths.remove(ctx, body); return {}; };
export const ignoredOf = (row) => row?.names || [];
