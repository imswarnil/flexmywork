// Documents and the folders they sit in: names, notes, tags and links. A document may hold one file of
// the person's own (`fileId`, files.mjs), or `link` may point at wherever they keep it. A folder may sit
// inside another, LIMITS.folderDepth levels in all, and never inside itself.
import { LIMITS } from "./limits.mjs";
import { Refused, folderFields, docFields } from "./check.mjs";
import { get, patch, all } from "./store.mjs";
import { kind, byName } from "./work.mjs";
import { ID } from "./store.mjs";
import { readyFile, dropFile } from "./files.mjs";

export const folderWire = (r) => ({ id: r.id, name: r.name, parentId: r.parentId, createdAt: r.createdAt, updatedAt: r.updatedAt });
export const docWire = (r) => ({ id: r.id, name: r.name, folderId: r.folderId, kind: r.kind || "other", note: r.note || "", link: r.link || "", tags: r.tags || [],
  companyId: r.companyId, fileId: r.fileId, date: r.date || "", expires: r.expires || "", createdAt: r.createdAt, updatedAt: r.updatedAt });

const NO_FOLDER = "That folder is no longer here.";
/** The folders above this one, nearest first. Stops at a folder seen already, so a loop left by two moves at once cannot hang us. */
function above(byId, id) {
  const out = [];
  for (let at = byId.get(id)?.parentId; at && byId.has(at) && !out.includes(at); at = byId.get(at).parentId) out.push(at);
  return out;
}
/** How many levels a folder and everything under it take up: 1 when nothing is inside. */
const levels = (byId, id) => 1 + Math.max(0, ...[...byId.keys()].map((x) => above(byId, x).indexOf(id) + 1));

const folders = kind({ prefix: "FOLDER#", name: "folder", max: LIMITS.folders, fields: folderFields, wire: folderWire, sort: byName,
  async before({ db, sub }, f, id) {
    if (!f.parentId) return;
    const byId = new Map((await all(db, sub, "FOLDER#")).map((x) => [x.id, x]));
    if (!byId.has(f.parentId)) throw new Refused(NO_FOLDER);
    const over = [f.parentId, ...above(byId, f.parentId)];
    if (id && over.includes(id)) throw new Refused("A folder cannot go inside itself.");
    if (over.length + (id ? levels(byId, id) : 1) > LIMITS.folderDepth) throw new Refused(`Folders can go ${LIMITS.folderDepth} levels deep, not more.`);
  } });

/** The day a passport, a visa or a certificate runs out: a real day, or "" to take it off. */
function lastDay(v) {
  const real = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).getTime() > 0 && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
  if (v !== "" && (!real || v > "2199-12-31")) throw new Refused("That date is not one we can use.");
  return v;
}
function fields({ expires, ...body }, how) {
  if (expires === undefined) return docFields(body, how);
  const day = { expires: lastDay(expires) };
  const alone = !how.create && Object.keys(body).every((k) => k === "id" || body[k] === undefined);   // docFields refuses a change of nothing
  return alone ? day : { ...docFields(body, how), ...day };
}
const docs = kind({ prefix: "DOC#", name: "document", max: LIMITS.docs, fields, wire: docWire,
  async before({ db, sub }, f) {
    if (f.folderId && !(await get(db, sub, `FOLDER#${f.folderId}`))) throw new Refused(NO_FOLDER);
    if (f.companyId && !(await get(db, sub, `COMPANY#${f.companyId}`))) throw new Refused("That company is no longer here.");
    if (f.fileId && !(await readyFile({ db, sub }, f.fileId, "document"))) throw new Refused("That file is no longer here.");
  } });

export const docsRead = async (ctx) => ({ folders: await folders.list(ctx), docs: await docs.list(ctx) });
export const folderWrite = async (ctx, body) => ({ folder: await folders.write(ctx, body) });
/** No document is deleted: what was inside, documents and folders, moves up to where the folder was. */
export async function folderRemove(ctx, body) {
  const { db, sub } = ctx;
  const byId = new Map((await all(db, sub, "FOLDER#")).map((x) => [x.id, x]));
  const up = above(byId, body.id).find((x) => x !== body.id) || "";
  await folders.remove(ctx, body);
  const inside = (await all(db, sub, "DOC#")).filter((x) => x.folderId === body.id), under = [...byId.values()].filter((x) => x.parentId === body.id && x.id !== body.id);
  for (const d of inside) await patch(db, sub, `DOC#${d.id}`, { folderId: up }, { mustExist: true });
  for (const f of under) await patch(db, sub, `FOLDER#${f.id}`, { parentId: up === f.id ? "" : up }, { mustExist: true });
  return { docs: inside.length, folders: under.length };
}
export const docWrite = async (ctx, body) => ({ doc: await docs.write(ctx, body) });
/** The document's file goes with it. */
export async function docRemove(ctx, body) {
  const row = typeof body.id === "string" && ID.test(body.id) ? await get(ctx.db, ctx.sub, `DOC#${body.id}`) : null;
  await docs.remove(ctx, body);
  if (row?.fileId) await dropFile(ctx, row.fileId);
  return {};
}
