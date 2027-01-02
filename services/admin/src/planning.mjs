// The owner's planning board: features, requests, bugs and tasks, grouped under epics, each with a priority. One `#issue#<number>`
// row each, and the next number in `#issues`. The token and group are checked in handler.mjs. Nothing of it is public: what people
// see is the roadmap (roadmap.mjs), which is written on its own. `scripts/plan.mjs` lists the same cards on a maintainer's machine.
import { bad, drop, line, no, ok, row, rowsOf, save, words } from "./kit.mjs";

export const TYPES = { epic: "Epic", feature: "Feature", request: "Request", bug: "Bug", task: "Task" };
export const STATUSES = { inbox: "Inbox", ready: "Ready", doing: "Doing", review: "To check", done: "Done" };
export const PRIORITIES = { urgent: "Urgent", high: "High", normal: "Normal", low: "Low" };
export const AREAS = { log: "Work log", companies: "Companies", projects: "Projects", skills: "Skills", prepare: "Prepare", jobs: "Next job", resumes: "Resumes", connector: "Claude and tools", signin: "Sign-in and account", site: "Public site", console: "Console", other: "Other" };
export const SIZES = { s: "Small", m: "Medium", l: "Large" };
const ID = /^[1-9]\d{0,6}$/, MAX = 1000, MAX_CHECKS = 20, MAX_NOTES = 100, MAX_AT_ONCE = 50;
const has = (list, v) => typeof v === "string" && Object.hasOwn(list, v);
const now = () => new Date().toISOString();

const shape = (r) => ({ id: String(r.id), key: `FMW-${r.id}`, title: r.title || "", type: has(TYPES, r.type) ? r.type : "feature", status: has(STATUSES, r.status) ? r.status : "inbox", priority: has(PRIORITIES, r.priority) ? r.priority : "normal",
  epic: r.epic || "", area: has(AREAS, r.area) ? r.area : "", size: has(SIZES, r.size) ? r.size : "", polish: r.polish === true, details: r.details || "", from: r.from || "", checks: Array.isArray(r.checks) ? r.checks : [],
  notes: Array.isArray(r.notes) ? r.notes : [], rank: Number.isFinite(r.rank) ? r.rank : Number(r.id), createdAt: r.createdAt || null, updatedAt: r.updatedAt || null, doneAt: r.doneAt || null });
/** Every card, in the order of the board. */
export const issueRows = async () => (await rowsOf("#issue#")).map(shape).sort((a, b) => a.rank - b.rank || Number(a.id) - Number(b.id));
const get = async (id) => { const r = ID.test(String(id ?? "")) ? await row(`#issue#${id}`) : null; return r ? shape({ ...r, id: String(id) }) : null; };
const note = (one, what, text) => [...(one?.notes || []), { at: now(), what, ...(text ? { text } : {}) }].slice(-MAX_NOTES);
/** When it was finished, kept once and taken away when it is opened again. */
const doneAt = (status, old) => (status === "done" ? old?.doneAt || now() : null);
const names = (list) => Object.entries(list).map(([id, name]) => ({ id, name }));

export async function planningRead() {
  return ok({ issues: await issueRows(), types: names(TYPES), statuses: names(STATUSES), priorities: names(PRIORITIES), areas: names(AREAS), sizes: names(SIZES) });
}

/** One card, new or changed. What is left out keeps the value it had. */
export async function issueWrite(body) {
  const old = body.id === undefined ? null : await get(body.id);
  if (body.id !== undefined && !old) return bad("Unknown card.");
  const have = (k, v, base) => (body[k] === undefined ? old?.[k] ?? base : v);
  const one = { title: have("title", line(body.title, 140), ""), type: have("type", body.type, "feature"), status: have("status", body.status, "inbox"), priority: have("priority", body.priority, "normal"), epic: have("epic", String(body.epic ?? ""), ""),
    area: have("area", body.area, ""), size: have("size", body.size, ""), polish: have("polish", body.polish === true, false), details: have("details", words(body.details, 6000), ""), from: have("from", line(body.from, 120), ""),
    checks: have("checks", (Array.isArray(body.checks) ? body.checks : []).map((c) => ({ text: line(c?.text, 200), done: c?.done === true })).filter((c) => c.text).slice(0, MAX_CHECKS), []) };
  if (one.title.length < 3) return bad("Say what it is, in a few words.");
  if (!has(TYPES, one.type)) return bad("Unknown type.");
  if (!has(STATUSES, one.status)) return bad("Unknown column.");
  if (!has(PRIORITIES, one.priority)) return bad("Unknown priority.");
  if (one.area && !has(AREAS, one.area)) return bad("Unknown part of the product.");
  if (one.size && !has(SIZES, one.size)) return bad("Unknown size.");
  const all = await issueRows();
  if (one.type === "epic") one.epic = "";   // an epic stands on its own
  if (one.epic && !all.some((i) => i.id === one.epic && i.type === "epic" && i.id !== old?.id)) return bad("That epic is no longer here.");
  if (old?.type === "epic" && one.type !== "epic" && all.some((i) => i.epic === old.id)) return no("This epic still has cards. Move them first.");
  if (!old && all.length >= MAX) return no(`Keep ${MAX} cards at most. Delete some that are done.`);
  const id = old?.id ?? String((await save("#issues", {}, { add: { n: 1 } })).n);
  const said = !old ? note(null, "Added") : old.status !== one.status ? note(old, `Moved to ${STATUSES[one.status]}`) : undefined;
  const kept = await save(`#issue#${id}`, { ...one, rank: old?.rank ?? Number(id), notes: said, doneAt: doneAt(one.status, old), createdAt: old?.createdAt || now(), updatedAt: now() });
  return ok({ issue: shape({ ...kept, id }) });
}

/** Many at once, one line each, straight into the inbox: for writing down everything first and sorting it after. */
export async function issuesAdd(body) {
  const lines = String(body.text ?? "").split(/\r?\n/).map((l) => line(l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ""), 140)).filter((l) => l.length >= 3);
  if (!lines.length) return bad("Write at least one line.");
  if (lines.length > MAX_AT_ONCE) return no(`Add ${MAX_AT_ONCE} lines at a time at most.`);
  const made = [];
  for (const title of lines) {
    const out = await issueWrite({ title, type: has(TYPES, body.type) && body.type !== "epic" ? body.type : "feature", priority: has(PRIORITIES, body.priority) ? body.priority : "normal", epic: body.epic ?? "" });
    const said = JSON.parse(out.body);
    if (out.statusCode !== 200) return made.length ? no(`${made.length} added, then: ${said.error}`, { issues: made }) : out;
    made.push(said.issue);
  }
  return ok({ issues: made });
}

/** To another column of the board, which is a status or a priority, and above the card `before` (or to the end). */
export async function issueMove(body) {
  const one = await get(body.id), by = body.priority !== undefined ? "priority" : "status", to = body[by];
  if (!one) return bad("Unknown card.");
  if (!has(by === "priority" ? PRIORITIES : STATUSES, to)) return bad("Unknown column.");
  const rest = (await issueRows()).filter((i) => i[by] === to && i.id !== one.id), at = body.before ? rest.findIndex((i) => i.id === String(body.before)) : -1, i = at < 0 ? rest.length : at;
  const above = rest[i - 1]?.rank, below = rest[i]?.rank;
  const rank = above === undefined ? (below === undefined ? one.rank : below - 1) : below === undefined ? Math.max(above + 1, one.rank) : (above + below) / 2;
  const moved = by === "status" && one.status !== to;
  const kept = await save(`#issue#${one.id}`, { [by]: to, rank, updatedAt: now(), ...(by === "status" ? { doneAt: doneAt(to, one) } : {}), ...(moved ? { notes: note(one, `Moved to ${STATUSES[to]}`) } : {}) }, { when: "attribute_exists(email)" });
  return ok({ issue: shape({ ...kept, id: one.id }) });
}

export async function issueNote(body) {
  const one = await get(body.id), text = words(body.text, 2000);
  if (!one) return bad("Unknown card.");
  if (!text) return bad("Write something first.");
  return ok({ issue: shape({ ...(await save(`#issue#${one.id}`, { notes: note(one, "Note", text), updatedAt: now() }, { when: "attribute_exists(email)" })), id: one.id }) });
}

/** Deleting an epic keeps its cards: they stand on their own again. */
export async function issueRemove(body) {
  const one = await get(body.id);
  if (!one) return bad("Unknown card.");
  const loose = one.type === "epic" ? (await issueRows()).filter((i) => i.epic === one.id) : [];
  for (const i of loose) await save(`#issue#${i.id}`, { epic: "", updatedAt: now() }, { when: "attribute_exists(email)" });
  await drop(`#issue#${one.id}`);
  return ok({ loose: loose.length });
}
