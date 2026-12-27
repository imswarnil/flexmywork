// Upskill: what the person is learning or getting certified in, and why. Every item keeps its reasons (the
// saved job, dream role or goal that asks for it, or the person's own wish), so the same skill asked for in
// three jobs is one item with three reasons. The ideas are names counted in their own rows: nothing here
// knows what an exam holds, what it costs or how long anything takes, and nothing is started for them.
import { randomBytes } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused, upskillFields } from "./check.mjs";
import { newId, skillId, get, put, patch, del, all, today } from "./store.mjs";
import { idOf } from "./work.mjs";
import { iconFor } from "./icons.mjs";
import { asksOf, gather, jobWords } from "./plan.mjs";

const GONE = "That is no longer in your upskill list.";
const ticks = (list) => (list || []).map((s) => ({ id: s.id, text: s.text, done: s.done === true, doneAt: s.doneAt || "" }));
export const upskillWire = (r) => ({ id: r.id, kind: r.kind, name: r.name, icon: r.kind === "skill" ? iconFor(r.name) : undefined, skillId: r.skillId || (r.kind === "skill" ? skillId(r.name) : undefined),
  reasons: r.reasons || [], status: r.status || "planned", target: r.target || "", steps: ticks(r.steps), topics: ticks(r.topics), links: r.links || [], provider: r.provider || "",
  examDate: r.examDate || "", result: r.result || "", hours: r.hours ?? null, practice: r.practice || [], notes: r.notes || "", startedAt: r.startedAt || "", doneAt: r.doneAt || "", createdAt: r.createdAt, updatedAt: r.updatedAt });

/** What is being done first, then planned, then done; in each the nearest date first. */
const RANK = { doing: 0, planned: 1, done: 2 };
const dateOf = (r) => r.examDate || r.target || "9999";
const order = (a, b) => RANK[a.status || "planned"] - RANK[b.status || "planned"]
  || (a.status === "done" ? (b.doneAt || "").localeCompare(a.doneAt || "") : dateOf(a).localeCompare(dateOf(b))) || (a.id < b.id ? 1 : -1);

/** "Postgres" and "PostgreSQL" are one skill. A certificate is known by its whole name. */
const keyOf = (kind, name) => (kind === "skill" && iconFor(name) ? `i:${iconFor(name)}` : `${kind}:${name.toLowerCase()}`);
const sameReason = (a, b) => a.kind === b.kind && (a.id || b.id ? a.id === b.id : a.label.toLowerCase() === b.label.toLowerCase());
const joined = (have = [], more = []) => { const out = [...have]; for (const r of more) if (out.length < LIMITS.upskillReasons && !out.some((o) => sameReason(o, r))) out.push(r); return out; };

/** A line sent with the id it has keeps its tick unless a new one is sent; one without is new. */
function ticked(list, was) {
  const old = new Map((was || []).map((s) => [s.id, s])), used = new Set(), now = new Date().toISOString();
  return list.map((s) => {
    const o = s.id && !used.has(s.id) ? old.get(s.id) : null, id = o ? s.id : randomBytes(6).toString("hex"), done = s.done ?? o?.done === true;
    used.add(id);
    return { id, text: s.text, done, ...(done ? { doneAt: (o?.done === true && o.doneAt) || now } : {}) };
  });
}
/** When it was started and done follows from the status. */
function dated(f, was) {
  if (f.status === undefined || f.status === was?.status) return f;
  const day = today();
  if (f.status === "doing") return { ...f, startedAt: was?.startedAt || day, doneAt: "" };
  if (f.status === "done") return { ...f, doneAt: day };
  return { ...f, doneAt: "" };
}
const full = (f) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== "" && v !== undefined && v !== null));

export const upskillRead = async ({ db, sub }) => ({ items: (await all(db, sub, "LEARN#")).sort(order).map(upskillWire) });

/**
 * Makes one, or changes the one with this id. A new one with a name that is already there is not made twice:
 * the one there gets the new reasons, and what was sent for a field it has empty. `merged` says so.
 */
export async function upskillWrite({ db, sub }, body) {
  const create = body.id === undefined, now = new Date().toISOString();
  if (create) {
    const f = upskillFields(body, { create: true }), rows = await all(db, sub, "LEARN#");
    const twin = rows.find((r) => keyOf(r.kind, r.name) === keyOf(f.kind, f.name));
    if (twin) {
      const { name, kind, status, reasons, ...rest } = f, add = {};
      for (const [k, v] of Object.entries(rest)) if (twin[k] === undefined || (Array.isArray(twin[k]) && !twin[k].length)) add[k] = k === "steps" || k === "topics" ? ticked(v) : v;
      const row = await patch(db, sub, `LEARN#${twin.id}`, { ...add, reasons: joined(twin.reasons, reasons) }, { mustExist: true });
      if (row) return { item: upskillWire(row), merged: true };
    }
    if (rows.length >= LIMITS.upskill) throw new Refused(`You can keep up to ${LIMITS.upskill} here. Remove one first.`);
    const row = full(dated({ ...f, steps: ticked(f.steps || []), topics: ticked(f.topics || []), reasons: joined([], f.reasons), status: f.status || "planned", id: newId(now), createdAt: now, updatedAt: now }));
    await put(db, sub, `LEARN#${row.id}`, row, { fresh: true });
    return { item: upskillWire(row), merged: false };
  }
  const id = idOf(body, GONE), f = upskillFields(body, { create: false }), was = await get(db, sub, `LEARN#${id}`);
  if (!was) throw new Refused(GONE, 400);
  if (f.name !== undefined || f.kind !== undefined) {
    const key = keyOf(f.kind ?? was.kind, f.name ?? was.name);
    if (key !== keyOf(was.kind, was.name) && (await all(db, sub, "LEARN#")).some((r) => r.id !== id && keyOf(r.kind, r.name) === key)) throw new Refused("That is already in your upskill list.");
  }
  if (f.steps) f.steps = ticked(f.steps, was.steps);
  if (f.topics) f.topics = ticked(f.topics, was.topics);
  if (f.reasons) f.reasons = joined([], f.reasons);
  const row = await patch(db, sub, `LEARN#${id}`, dated(f, was), { mustExist: true });
  if (!row) throw new Refused(GONE, 400);
  return { item: upskillWire(row), merged: false };
}
export async function upskillRemove({ db, sub }, body) { await del(db, sub, `LEARN#${idOf(body, GONE)}`); return {}; }

const jobLabel = (j) => `${j.title}${j.company ? ` at ${j.company}` : ""}`.slice(0, LIMITS.upskillReason);
const watchLabel = (w) => `${w.titles?.[0] ? `${w.titles[0]} at ` : ""}${w.company}`.slice(0, LIMITS.upskillReason);

/**
 * What to look at next, and why: skills that open saved jobs, dream roles or goals name and the log does not
 * show, each with the rows that name it, and the ones the person marked as learning. A skill they gave a
 * level, or that is already in the list, is left out.
 */
export async function ideasRead(ctx) {
  const [{ skills, jobs, watches, entries, goals, finder }, items] = await Promise.all([gather(ctx), all(ctx.db, ctx.sub, "LEARN#")]);
  const shown = new Set(entries.flatMap((e) => [...finder.seen(e).keys()]));
  const listed = new Map(skills.map((s) => [finder.keyOf(s.name), s])), taken = new Set(items.filter((r) => r.kind === "skill").map((r) => finder.keyOf(r.name)));
  const ideas = new Map();
  const ask = (key, name, reason) => {
    const mine = listed.get(key);
    if (shown.has(key) || taken.has(key) || (mine?.level && mine.wantToLearn !== true)) return;
    const idea = ideas.get(key) || { name: mine?.name || name, icon: mine?.icon || iconFor(name), learning: mine?.wantToLearn === true, reasons: [] };
    idea.reasons = joined(idea.reasons, [reason]); ideas.set(key, idea);
  };
  for (const j of jobs.filter((x) => (x.status || "saved") !== "closed")) for (const [key, name] of asksOf(finder, jobWords(j), j.company)) ask(key, name, { kind: "job", id: j.id, label: jobLabel(j) });
  for (const w of watches) for (const [key, name] of finder.find([...(w.titles || []), ...(w.keywords || [])].join("\n"))) ask(key, name, { kind: "watch", id: w.id, label: watchLabel(w) });
  for (const g of goals.filter((x) => (x.status || "open") === "open")) for (const name of g.skills || []) ask(finder.keyOf(name), name, { kind: "goal", id: g.id, label: g.title });
  for (const s of skills) if (s.wantToLearn === true && !ideas.has(finder.keyOf(s.name))) ask(finder.keyOf(s.name), s.name, { kind: "self", label: "You marked it as learning" });
  return { ideas: [...ideas.values()].sort((a, b) => b.reasons.length - a.reasons.length || a.name.localeCompare(b.name)).slice(0, LIMITS.upskillIdeas), basis: { entries: entries.length, jobs: jobs.length, watches: watches.length, goals: goals.length } };
}
