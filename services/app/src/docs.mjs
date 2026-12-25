// Documents and the folders they sit in: names, notes, tags and links. No file is uploaded or stored in
// this round: `link` points at wherever the person keeps the file.
import { LIMITS } from "./limits.mjs";
import { Refused, folderFields, docFields } from "./check.mjs";
import { get, patch, all } from "./store.mjs";
import { kind, byName } from "./work.mjs";

export const folderWire = (r) => ({ id: r.id, name: r.name, parentId: r.parentId, createdAt: r.createdAt, updatedAt: r.updatedAt });
export const docWire = (r) => ({ id: r.id, name: r.name, folderId: r.folderId, kind: r.kind || "other", note: r.note || "", link: r.link || "", tags: r.tags || [],
  companyId: r.companyId, date: r.date || "", createdAt: r.createdAt, updatedAt: r.updatedAt });

const NO_FOLDER = "That folder is no longer here.";
const folders = kind({ prefix: "FOLDER#", name: "folder", max: LIMITS.folders, fields: folderFields, wire: folderWire, sort: byName,
  // two levels at most: a folder may sit in a folder that sits at the top, and one with folders inside stays at the top
  async before({ db, sub }, f, id) {
    if (!f.parentId) return;
    const parent = f.parentId === id ? null : await get(db, sub, `FOLDER#${f.parentId}`);
    if (!parent) throw new Refused(NO_FOLDER);
    if (parent.parentId) throw new Refused("A folder can sit one level deep, not two.");
    if (id && (await all(db, sub, "FOLDER#")).some((x) => x.parentId === id)) throw new Refused("A folder with folders inside stays at the top.");
  } });
const docs = kind({ prefix: "DOC#", name: "document", max: LIMITS.docs, fields: docFields, wire: docWire,
  async before({ db, sub }, f) {
    if (f.folderId && !(await get(db, sub, `FOLDER#${f.folderId}`))) throw new Refused(NO_FOLDER);
    if (f.companyId && !(await get(db, sub, `COMPANY#${f.companyId}`))) throw new Refused("That company is no longer here.");
  } });

export const docsRead = async (ctx) => ({ folders: await folders.list(ctx), docs: await docs.list(ctx) });
export const folderWrite = async (ctx, body) => ({ folder: await folders.write(ctx, body) });
/** No document is deleted: what was inside moves out. */
export async function folderRemove(ctx, body) {
  const { db, sub } = ctx;
  await folders.remove(ctx, body);
  const [inside, under] = await Promise.all([all(db, sub, "DOC#"), all(db, sub, "FOLDER#")]).then(([d, f]) => [d.filter((x) => x.folderId === body.id), f.filter((x) => x.parentId === body.id)]);
  for (const d of inside) await patch(db, sub, `DOC#${d.id}`, { folderId: "" }, { mustExist: true });
  for (const f of under) await patch(db, sub, `FOLDER#${f.id}`, { parentId: "" }, { mustExist: true });
  return { docs: inside.length, folders: under.length };
}
export const docWrite = async (ctx, body) => ({ doc: await docs.write(ctx, body) });
export const docRemove = async (ctx, body) => { await docs.remove(ctx, body); return {}; };
