// The plan of a project: a board of cards the person moves from Idea to Planned, Building and Done. One row a card, under
// TASK#<project>#<id>, so moving one card writes one small row however large the board is. It is the person's own: it is on no
// public page and no resume, and the connector has no way to it (mcp/gate.mjs names what it may read). What leaves the plan is
// only what the person puts on the case study, which is then an ordinary feature of the project (work.mjs).
import { LIMITS } from "./limits.mjs";
import { Refused, TASK_COLUMNS, taskFields } from "./check.mjs";
import { ID, all, count, del, get, newId, patch, put } from "./store.mjs";
import { dropFile, readyFile, urlOf } from "./files.mjs";

const NO_PROJECT = "That project is no longer here.", GONE = "That card is no longer here.", NO_PICTURE = "That picture is no longer here.";
const under = (projectId) => `TASK#${projectId}#`;
const idIn = (v, gone) => { if (typeof v !== "string" || !ID.test(v)) throw new Refused(gone, 400); return v; };
export const taskWire = (r) => ({ id: r.id, projectId: r.projectId, title: r.title, problem: r.problem || "", note: r.note || "", column: r.column, order: r.order ?? 0, size: r.size || "", due: r.due || "",
  pictures: (r.pictures || []).map((p) => ({ fileId: p.fileId, caption: p.caption || "" })), entryIds: r.entryIds || [], doneAt: r.doneAt || "", createdAt: r.createdAt, updatedAt: r.updatedAt });
const sorted = (rows) => [...rows].sort((a, b) => TASK_COLUMNS.indexOf(a.column) - TASK_COLUMNS.indexOf(b.column) || (a.order ?? 0) - (b.order ?? 0) || (a.id < b.id ? -1 : 1));

/** A card with an address for each of its pictures. The file rows are read once, and only when some card has one. */
async function withPictures(ctx, rows) {
  const files = rows.some((r) => r.pictures?.length) ? new Map((await all(ctx.db, ctx.sub, "FILE#")).map((f) => [f.id, f])) : new Map();
  return Promise.all(rows.map(async (r) => {
    const task = taskWire(r), pictures = await Promise.all(task.pictures.map(async (p) => ({ ...p, url: await urlOf(ctx, files.get(p.fileId)) })));
    return { ...task, pictures: pictures.filter((p) => p.url) };
  }));
}

export async function tasksRead(ctx, { projectId } = {}) {
  idIn(projectId, NO_PROJECT);
  const [project, rows] = await Promise.all([get(ctx.db, ctx.sub, `PROJECT#${projectId}`), all(ctx.db, ctx.sub, under(projectId))]);
  if (!project) throw new Refused(NO_PROJECT, 400);
  return { tasks: await withPictures(ctx, sorted(rows)), max: LIMITS.projectTasks };
}

/** Everything a card points at must be this person's own. */
async function check(ctx, f) {
  if (f.pictures && (await Promise.all(f.pictures.map((p) => readyFile(ctx, p.fileId, "project-image")))).some((x) => !x)) throw new Refused(NO_PICTURE);
  if (f.entryIds && (await Promise.all(f.entryIds.map((id) => get(ctx.db, ctx.sub, `ENTRY#${id}`)))).some((x) => !x)) throw new Refused("That entry is no longer here.");
}
const doneWhen = (column, was) => (column === undefined || column === was ? {} : { doneAt: column === "done" ? new Date().toISOString() : "" });
/** After the last card of its column. */
const last = (rows, column) => Math.max(0, ...rows.filter((r) => r.column === column).map((r) => r.order ?? 0)) + 1;

/** Makes a card, or changes the one with this id. */
export async function taskWrite(ctx, body) {
  const { db, sub } = ctx, projectId = idIn(body.projectId, NO_PROJECT), create = body.id === undefined, f = taskFields(body, { create });
  if (!create) {
    const sk = under(projectId) + idIn(body.id, GONE), was = await get(db, sub, sk);
    if (!was) throw new Refused(GONE, 400);
    await check(ctx, f);
    if (f.column !== undefined && f.column !== was.column && f.order === undefined) f.order = last(await all(db, sub, under(projectId)), f.column);
    const row = await patch(db, sub, sk, { ...f, ...doneWhen(f.column, was.column) }, { mustExist: true });
    if (!row) throw new Refused(GONE, 400);
    if (f.pictures) await dropUnused(ctx, (was.pictures || []).map((p) => p.fileId).filter((id) => !f.pictures.some((p) => p.fileId === id)));
    return { task: (await withPictures(ctx, [row]))[0] };
  }
  const [project, rows, every] = await Promise.all([get(db, sub, `PROJECT#${projectId}`), all(db, sub, under(projectId)), count(db, sub, "TASK#"), check(ctx, f)]);
  if (!project) throw new Refused(NO_PROJECT, 400);
  if (rows.length >= LIMITS.projectTasks) throw new Refused(`A project's plan holds up to ${LIMITS.projectTasks} cards. Remove one first.`);
  if (every >= LIMITS.tasks) throw new Refused(`You can keep up to ${LIMITS.tasks} cards in all your plans. Remove some first.`);
  return { task: (await withPictures(ctx, [await make(ctx, projectId, { ...f, order: f.order ?? last(rows, f.column) })]))[0] };
}
async function make({ db, sub }, projectId, f) {
  const now = new Date().toISOString(), full = Object.fromEntries(Object.entries({ ...f, ...doneWhen(f.column) }).filter(([, v]) => v !== "" && !(Array.isArray(v) && !v.length)));
  const row = { ...full, projectId, id: newId(now), createdAt: now, updatedAt: now };
  await put(db, sub, under(projectId) + row.id, row, { fresh: true });
  return row;
}
/** The first cards of a project that has just been made from an idea (ideas.mjs). */
export async function firstTasks(ctx, projectId, cards) {
  if ((await count(ctx.db, ctx.sub, "TASK#")) + cards.length > LIMITS.tasks) return [];   // the project is still made
  return (await Promise.all(cards.map((c, i) => make(ctx, projectId, { ...taskFields(c, { create: true }), order: i + 1 })))).map(taskWire);
}

/** A picture goes with its last card, unless the project or another card shows it too. */
async function dropUnused(ctx, ids) {
  if (!ids.length) return;
  const [projects, tasks] = await Promise.all([all(ctx.db, ctx.sub, "PROJECT#"), all(ctx.db, ctx.sub, "TASK#")]);
  const used = new Set([...projects.flatMap((p) => (p.images || []).map((i) => i.fileId)), ...tasks.flatMap((t) => (t.pictures || []).map((p) => p.fileId))]);
  await Promise.all([...new Set(ids)].filter((id) => !used.has(id)).map((id) => dropFile(ctx, id)));
}
// Removing twice is fine: the card is gone either way.
export async function taskRemove(ctx, body) {
  const sk = under(idIn(body.projectId, NO_PROJECT)) + idIn(body.id, GONE), row = await get(ctx.db, ctx.sub, sk);
  if (!row) return {};
  await del(ctx.db, ctx.sub, sk);
  await dropUnused(ctx, (row.pictures || []).map((p) => p.fileId));
  return {};
}
/** With the project goes its plan. */
export async function tasksForget(ctx, projectId) {
  const rows = await all(ctx.db, ctx.sub, under(projectId));
  for (let i = 0; i < rows.length; i += 25) await Promise.all(rows.slice(i, i + 25).map((r) => del(ctx.db, ctx.sub, r.sk)));
  await dropUnused(ctx, rows.flatMap((r) => (r.pictures || []).map((p) => p.fileId)));
}
/** For the copy of everything. Past the room there is, a card keeps its title and `note` is null; `GET tasks` gives it whole. */
export async function tasksAll({ db, sub }, room) {
  return sorted(await all(db, sub, "TASK#")).map((r) => { const t = taskWire(r); room -= Buffer.byteLength(JSON.stringify(t)); return room > 0 ? t : { ...t, note: t.note ? null : "" }; });
}
