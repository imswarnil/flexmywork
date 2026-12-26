// Resume documents: what the resume editor saves to the account. The document is the editor's own JSON
// and is kept as it is given (check.mjs only makes sure it is an object of a sane size with no key in it).
// Two rows each, so that listing never reads the documents: RDOC#<id> says what it is (name, rev, size,
// dates) and RBODY#<id> holds the document as text, with the `rev` that guards it. A save names the rev
// it started from; when another tab saved first, nothing is written and the editor is told.
import { LIMITS } from "./limits.mjs";
import { Refused, resumeDoc, resumeDocName } from "./check.mjs";
import { ID, newId, get, put, patch, patchAtRev, del, all, count, bump } from "./store.mjs";
import { room as roomFor } from "./plan-gate.mjs";

const GONE = "That resume is no longer here.";
export const resumeMeta = (r) => ({ id: r.id, name: r.name || "Resume", rev: r.rev, bytes: r.bytes || 0, createdAt: r.createdAt, updatedAt: r.updatedAt });
const idOf = (v) => { if (typeof v?.id !== "string" || !ID.test(v.id)) throw new Refused(GONE, 400); return v.id; };
const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

export const resumesRead = async ({ db, sub }) => ({
  resumes: (await all(db, sub, "RDOC#")).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).map(resumeMeta), max: LIMITS.resumeDocs,
});

/** One resume whole. The body's row is the one that says which `rev` is saved. */
async function whole({ db, sub }, id) {
  const [meta, body] = await Promise.all([get(db, sub, `RDOC#${id}`), get(db, sub, `RBODY#${id}`)]);
  return meta && body ? { ...resumeMeta({ ...meta, rev: body.rev }), doc: parsed(body.body) } : null;
}
export async function resumeDocRead(ctx, query) {
  const resume = await whole(ctx, idOf(query));
  if (!resume) throw new Refused(GONE, 400);
  return { resume };
}

export async function resumeDocWrite(ctx, body) {
  const { db, sub } = ctx;
  const now = new Date().toISOString();
  const doc = body.doc === undefined ? null : resumeDoc(body.doc);
  const name = body.name === undefined ? undefined : resumeDocName(body.name) || "Resume";
  const counted = () => bump(db, sub, "rdocs", LIMITS.resumeDocSavesPerDay);
  const TOO_MANY = new Refused(`That is ${LIMITS.resumeDocSavesPerDay} saves today, which is the limit. Your resume is safe as last saved.`, 429);

  if (body.id === undefined) {
    if (!doc) throw new Refused("There is no resume to save.", 400);
    const have = await count(db, sub, "RDOC#");
    await roomFor(ctx, "resumes", have);   // only a new one: every resume already here can be changed
    if (have >= LIMITS.resumeDocs) throw new Refused(`You can keep up to ${LIMITS.resumeDocs} resumes. Remove one first.`);
    if (!(await counted())) throw TOO_MANY;
    const id = newId(now);
    const fromDoc = typeof body.doc.name === "string" ? resumeDocName(body.doc.name.slice(0, LIMITS.resumeName)) : "";   // the editor's own name for it, when none was sent
    const row = { id, name: name || fromDoc || "Resume", rev: 1, bytes: doc.bytes, createdAt: now, updatedAt: now };
    await put(db, sub, `RBODY#${id}`, { rev: 1, body: doc.body }, { fresh: true });
    await put(db, sub, `RDOC#${id}`, row, { fresh: true });
    return { resume: resumeMeta(row) };
  }

  const id = idOf(body);
  if (!Number.isInteger(body.rev) || body.rev < 1) throw new Refused("Invalid request.", 400);
  if (!doc && name === undefined) throw new Refused("Nothing to save.", 400);
  if (!(await counted())) throw TOO_MANY;
  const saved = await patchAtRev(db, sub, `RBODY#${id}`, doc ? { body: doc.body } : {}, body.rev);
  if (!saved) {
    const theirs = await get(db, sub, `RBODY#${id}`);
    if (!theirs) throw new Refused(GONE, 400);
    throw new Refused("This resume was changed somewhere else. Load it again, or save yours over it.", 409, { conflict: true, rev: theirs.rev });
  }
  const meta = await patch(db, sub, `RDOC#${id}`, { rev: saved.rev, ...(doc ? { bytes: doc.bytes } : {}), ...(name !== undefined ? { name } : {}) }, { mustExist: true });
  if (!meta) throw new Refused(GONE, 400);
  return { resume: resumeMeta(meta) };
}

// Removing twice is fine: the resume is gone either way.
export async function resumeDocRemove({ db, sub }, body) {
  const id = idOf(body);
  await del(db, sub, `RDOC#${id}`);
  await del(db, sub, `RBODY#${id}`);
  return {};
}

/** For the export: every resume, with its document while there is room in one answer (else `doc: null`, to be read on its own). */
export async function resumesAll(ctx, room) {
  const out = [];
  for (const meta of (await all(ctx.db, ctx.sub, "RDOC#")).sort((a, b) => (a.id < b.id ? 1 : -1))) {
    if (room < (meta.bytes || 0)) { out.push({ ...resumeMeta(meta), doc: null }); continue; }
    const one = await whole(ctx, meta.id);
    if (one) { out.push(one); room -= meta.bytes || 0; }
  }
  return out;
}
