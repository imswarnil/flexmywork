// Files: each person's own private folder (docs/architecture.md). A FILE#<id> row says what a file is;
// its bytes sit in the files bucket under users/<their id>/<kind>/<id>.<ending> and never pass through
// this function. The app asks to upload (`file-start`), PUTs the bytes to a signed address, then says so
// (`file-done`), and the stored object is looked at before the file counts as ready. Nothing is public:
// reading takes a signed address too. Every address is signed with the person's narrowed sign-in.
import { LIMITS } from "./limits.mjs";
import { Refused, fileFields } from "./check.mjs";
import { FILE_KINDS } from "./scope.mjs";
import { ID, newId, get, put, patch, del, all, bump } from "./store.mjs";
import { measure } from "./usage.mjs";
import { room, limitFor } from "./plan-gate.mjs";

const GONE = "That file is no longer here.", OFF = "Files are not switched on yet.";
export const fileWire = (r) => ({ id: r.id, kind: r.kind, name: r.name, type: r.type, size: r.size, status: r.status === "ready" ? "ready" : "pending", createdAt: r.createdAt });
const idOf = (v) => { if (typeof v?.id !== "string" || !ID.test(v.id)) throw new Refused(GONE, 400); return v.id; };

/** The bucket as this person, or null while files are off. Asked for once per request. */
export const bucket = (ctx) => (ctx.files ? ctx.files() : null);
async function on(ctx) {
  const files = await bucket(ctx);
  if (!files) throw new Refused(OFF);
  return files;
}

/** A ready file of this kind, by its id, or null. For whatever points at a file: a project's pictures, the avatar, a document. */
export async function readyFile({ db, sub }, id, kind) {
  const row = typeof id === "string" && ID.test(id) ? await get(db, sub, `FILE#${id}`) : null;
  return row && row.status === "ready" && row.kind === kind ? row : null;
}
/** A signed address to read a ready file, or "" when files are off. Made here, asked of no one. */
export async function urlOf(ctx, row) {
  const files = row && row.status === "ready" ? await bucket(ctx) : null;
  return files ? files.getUrl(row) : "";
}

/** The bytes, then the row. Answers false when storage could not be reached, and then the row stays so nothing is lost track of. */
async function drop(ctx, row) {
  try {
    const files = await bucket(ctx);
    if (!files) return false;
    await files.remove(row);
    await del(ctx.db, ctx.sub, `FILE#${row.id}`);
    return true;
  } catch (err) {
    console.error("file error", err?.name || "error");
    return false;
  }
}
/** Removes a file something stopped pointing at (an old avatar, a removed document's file). Never in the way. */
export async function dropFile(ctx, id) {
  const row = typeof id === "string" && ID.test(id) ? await get(ctx.db, ctx.sub, `FILE#${id}`) : null;
  if (row) await drop(ctx, row);
}

/** The person's file rows, after removing uploads that were asked for and never confirmed. */
async function rowsOf(ctx) {
  const rows = await all(ctx.db, ctx.sub, "FILE#");
  const old = new Date(Date.now() - LIMITS.filePendingMs).toISOString();
  const stale = rows.filter((r) => r.status !== "ready" && r.createdAt < old).slice(0, 20);
  const gone = new Set();
  for (const r of stale) if (await drop(ctx, r)) gone.add(r.id);
  return rows.filter((r) => !gone.has(r.id));
}
const used = (rows) => ({ count: rows.length, bytes: rows.reduce((n, r) => n + (r.size || 0), 0) });

export async function filesRead(ctx, { kind } = {}) {
  if (kind !== undefined && !FILE_KINDS.includes(kind)) throw new Refused("Unknown kind of file.", 400);
  const isOn = !!(await bucket(ctx)), rows = await rowsOf(ctx);
  return { on: isOn, files: rows.filter((r) => !kind || r.kind === kind).map(fileWire), used: used(rows),
    max: { count: LIMITS.files, bytes: await limitFor(ctx, "fileBytes", LIMITS.fileBytes), perKind: LIMITS.fileBytesFor } };
}

export async function fileStart(ctx, body) {
  const { db, sub } = ctx, f = fileFields(body), files = await on(ctx);
  const have = used(await rowsOf(ctx));
  if (have.count >= LIMITS.files) throw new Refused(`You can keep up to ${LIMITS.files} files. Remove one first.`);
  await room(ctx, "fileBytes", have.bytes, f.size);
  const most = await limitFor(ctx, "fileBytes", LIMITS.fileBytes);
  if (have.bytes + f.size > most) throw new Refused(`That would go past your ${Math.round(most / 1024 / 1024)} MB of files. Remove some first.`);
  if (!(await bump(db, sub, "files", LIMITS.fileStartsPerDay))) throw new Refused(`That is ${LIMITS.fileStartsPerDay} uploads today, which is the limit. Add the next one tomorrow.`, 429);
  const now = new Date().toISOString(), row = { ...f, id: newId(now), status: "pending", createdAt: now };
  await put(db, sub, `FILE#${row.id}`, row, { fresh: true });
  return { file: fileWire(row), upload: { url: files.putUrl(row), method: "PUT", headers: { "content-type": row.type }, expiresIn: LIMITS.fileUrlSeconds } };
}

export async function fileDone(ctx, body) {
  const { db, sub } = ctx, id = idOf(body), files = await on(ctx);
  const row = await get(db, sub, `FILE#${id}`);
  if (!row) throw new Refused(GONE, 400);
  if (row.status === "ready") return { file: fileWire(row) };
  const size = await files.size(row);
  if (size === null) throw new Refused("That upload did not arrive. Try again.");
  if (size !== row.size) {   // the signed address should make this impossible; if it happens the object is not kept
    await drop(ctx, row);
    throw new Refused("That upload is not the file that was asked for. Try again.");
  }
  const ready = await patch(db, sub, `FILE#${id}`, { status: "ready", readyAt: new Date().toISOString() }, { mustExist: true, touch: false });
  if (!ready) throw new Refused(GONE, 400);
  measure("FilesReady", { Kind: row.kind });
  measure("FileBytes", { Kind: row.kind }, row.size, "Bytes");
  return { file: fileWire(ready) };
}

export async function fileRead(ctx, query) {
  const id = idOf(query), files = await on(ctx);
  const row = await get(ctx.db, ctx.sub, `FILE#${id}`);
  if (!row || row.status !== "ready") throw new Refused(GONE, 400);
  return { file: fileWire(row), url: files.getUrl(row), expiresIn: LIMITS.fileUrlSeconds };
}

/** Takes a file off everything that pointed at it: a project's pictures and cover, the cards of its plan, the avatar, a document. */
async function unlink({ db, sub }, row) {
  if (row.kind === "project-image") {
    for (const p of (await all(db, sub, "PROJECT#")).filter((x) => (x.images || []).some((i) => i.fileId === row.id) || x.cover === row.id)) {
      await patch(db, sub, `PROJECT#${p.id}`, { images: (p.images || []).filter((i) => i.fileId !== row.id), cover: p.cover === row.id ? "" : p.cover, ...(p.iconImage === row.id ? { iconImage: "" } : {}),
        ...(p.featureList ? { featureList: p.featureList.map(({ fileId, ...f }) => (fileId && fileId !== row.id ? { ...f, fileId } : f)) } : {}) }, { mustExist: true });
    }
    for (const t of (await all(db, sub, "TASK#")).filter((x) => (x.pictures || []).some((i) => i.fileId === row.id))) await patch(db, sub, t.sk, { pictures: t.pictures.filter((i) => i.fileId !== row.id) }, { mustExist: true });
  } else if (row.kind === "avatar") {
    if ((await get(db, sub, "PROFILE"))?.avatar === row.id) await patch(db, sub, "PROFILE", { avatar: "" }, { mustExist: true });
  } else if (row.kind === "page-cover") {
    const site = await get(db, sub, "SITE");
    if (site?.sections?.cover?.fileId === row.id) await patch(db, sub, "SITE", { sections: { ...site.sections, cover: { show: false, fileId: "" } } }, { mustExist: true });
  } else {
    for (const d of (await all(db, sub, "DOC#")).filter((x) => x.fileId === row.id)) await patch(db, sub, `DOC#${d.id}`, { fileId: "" }, { mustExist: true });
  }
}

// Removing twice is fine: the file is gone either way.
export async function fileRemove(ctx, body) {
  const id = idOf(body), row = await get(ctx.db, ctx.sub, `FILE#${id}`);
  if (!row) return {};
  await on(ctx);
  if (!(await drop(ctx, row))) throw new Refused("That file could not be removed just now. Try again.");
  await unlink(ctx, row);
  return {};
}

/** For removing the account: every file's bytes, then its row. False when some could not be removed (the call is to be made again). */
export async function filesForget(ctx, until = Infinity) {
  const rows = await all(ctx.db, ctx.sub, "FILE#");
  let cleared = true;
  for (let i = 0; i < rows.length && cleared; i += 10) {
    if (Date.now() > until) return false;
    cleared = (await Promise.all(rows.slice(i, i + 10).map((r) => drop(ctx, r)))).every(Boolean);
  }
  return cleared;
}
