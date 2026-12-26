// Bringing in a resume, in two steps, so that nothing is saved before the person has looked at it:
//
//   POST import-read   the resume's text in, a proposal out (resume.mjs reads it, propose.mjs says what it
//                      could become). Nothing is written but two counters.
//   POST import-save   what the person confirmed, in one call. A row IMPORT#<id> is written first with the key
//                      of every row this import makes, then the rows, each carrying `importId`. Ids are made
//                      from the import's id and the row's place in it, so sending it again makes nothing twice.
//   POST import-undo   takes away exactly the rows that carry the import's id, and gives the profile back
//                      what it held, where it still holds what the import wrote.
//   GET  imports       the imports so far: name, day, counts and whether each can still be undone.
//
// A point of a resume has no day of its own. Its entry keeps the span of the job (`dateFrom`, `dateTo`; ""
// is "now") and `date` is only a place to sort it by, at the edge of that span: nothing shows it as a day.
import { createHash } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused, KINDS, entryFields, profileFields, companyFields, projectFields, skillFields, resumeFields, spanFields, oneLine } from "./check.mjs";
import { ID, newId, skillId, get, put, patch, del, all, bump } from "./store.mjs";
import { readResume } from "./resume.mjs";
import { propose } from "./propose.mjs";
import { work } from "./log.mjs";
import { profileWire } from "./wires.mjs";
import { entriesChanged, profileChanged } from "./person.mjs";
import { room, usedThisMonth, countMonth } from "./plan-gate.mjs";

/**
 * THE SEAM. Reading is done by our own rules and no model is asked. If one is ever used to improve the
 * reading, it goes here and nowhere else: a function (text, read) => read, answering the same shape, given
 * to the handler as `deps.improveReading`. Nothing sets it today, so the text stays in this function.
 */
async function reading(ctx, text) {
  const read = readResume(text), better = ctx.deps?.improveReading;
  if (!better) return read;
  try { return (await better(text, read)) || read; }
  catch (err) { console.error("import error", err?.name || "error"); return read; }
}

export async function importRead(ctx, body) {
  const { db, sub } = ctx, f = resumeFields(body);
  if (!(await bump(db, sub, "importReads", LIMITS.importReadsPerDay))) throw new Refused(`That is ${LIMITS.importReadsPerDay} resumes read today, which is the limit. Try again tomorrow.`, 429);
  await room(ctx, "imports", await usedThisMonth(ctx, "imports"));
  const [read, profile, companies, projects, skills, entries] = await Promise.all([reading(ctx, f.text), get(db, sub, "PROFILE"), all(db, sub, "COMPANY#"), all(db, sub, "PROJECT#"), all(db, sub, "SKILL#"), all(db, sub, "ENTRY#", LIMITS.searchScan)]);
  return { importId: newId(), name: f.name, proposal: propose(read, { profile: profileWire(profile), companies, projects, skills, entries }) };
}

const asked = (v, max, what) => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > max || !v.every((x) => x && typeof x === "object" && !Array.isArray(x))) throw new Refused(`${what}: a list of up to ${max}.`);
  return v;
};
const KEY = /^[a-z0-9]{1,8}$/;
const hex = (importId, what) => createHash("sha256").update(`${importId}|${what}`).digest("hex").slice(0, 12);
const filled = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined));
/** An id that sorts by `day`, and is the same every time for the same import and place. */
const placedId = (importId, what, day, n) => `${day.replace(/-/g, "")}T${String(n % 1e9).padStart(9, "0")}Z-${hex(importId, what)}`;
const lastDay = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7) || 12), 0)).toISOString().slice(0, 10);
/** Where an entry of a span is put among the others: the end of a job that ended, the start of one still held. Never after today. */
export function anchorOf({ dateFrom, dateTo }) {
  const day = dateTo ? lastDay(dateTo.length > 4 ? dateTo : `${dateTo}-12`) : `${dateFrom.length > 4 ? dateFrom : `${dateFrom}-01`}-01`, now = new Date().toISOString().slice(0, 10);
  return day > now ? now : day;
}

/** What was sent, checked whole before anything is written. */
function checked(body) {
  if (typeof body.importId !== "string" || !ID.test(body.importId)) throw new Refused("Read the resume again first.", 400);
  const key = (v, what) => { if (typeof v !== "string" || !KEY.test(v)) throw new Refused(`${what}: something is missing. Read the resume again.`, 400); return v; };
  const where = (v) => { if (v === undefined || v === "") return ""; if (typeof v !== "string" || !ID.test(v)) throw new Refused("That company is no longer here."); return v; };
  const jobs = asked(body.jobs, LIMITS.importJobs, "Jobs").map((j) => ({ key: key(j.key, "Jobs"), savedId: where(j.savedId), fields: j.savedId ? {} : companyFields({ name: j.name, role: j.role ?? "", place: j.place ?? "", start: j.start ?? "", end: j.end ?? "" }, { create: true }) }));
  const projects = asked(body.projects, LIMITS.importProjects, "Projects").map((p) => ({ key: key(p.key, "Projects"), savedId: where(p.savedId), job: p.job ? key(p.job, "Projects") : "",
    fields: p.savedId ? {} : projectFields({ name: p.name, about: p.about ?? "", highlights: p.highlights ?? [], tech: p.tech ?? [], links: p.links ?? [], start: p.start ?? "", end: p.end ?? "" }, { create: true }) }));
  const skills = asked(body.skills, LIMITS.importSkills, "Skills").map((s) => skillFields({ name: s.name }));
  const entries = asked(body.entries, LIMITS.importEntries, "Points").map((e) => {
    const f = entryFields({ text: e.text, kind: e.kind, tags: e.tags ?? [], skills: e.skills ?? [], links: e.links ?? [] }, { create: true });
    if (!KINDS.includes(f.kind)) throw new Refused("Unknown kind of entry.");
    return { ...f, ...spanFields(e), job: e.job ? key(e.job, "Points") : "", project: e.project ? key(e.project, "Points") : "" };
  });
  const profile = body.profile === undefined ? null : profileFields(body.profile);
  if (!profile && !jobs.length && !projects.length && !skills.length && !entries.length) throw new Refused("Nothing to save.", 400);
  for (const [list, what] of [[jobs, "Jobs"], [projects, "Projects"]]) if (new Set(list.map((x) => x.key)).size !== list.length) throw new Refused(`${what}: the same one twice. Read the resume again.`, 400);
  return { importId: body.importId, name: oneLine(body.name ?? "", LIMITS.resumeName, "The file name"), jobs, projects, skills, entries, profile };
}

const importWire = (r) => ({ id: r.id, name: r.name || "", createdAt: r.createdAt, status: r.status, counts: r.counts, undoneAt: r.undoneAt || "" });
/** A few at a time: quick, and never hundreds of calls at once. */
async function each(list, fn, size = 25) { for (let i = 0; i < list.length; i += size) await Promise.all(list.slice(i, i + size).map(fn)); }
/** Writes a row that is not there yet. One that is there is from an earlier try of this same import. */
const once = async (db, sub, sk, row) => { try { await put(db, sub, sk, row, { fresh: true }); return true; } catch (err) { if (err?.name === "ConditionalCheckFailedException") return false; throw err; } };

export async function importSave(ctx, body) {
  const { db, sub } = ctx, f = checked(body), now = new Date().toISOString(), { importId } = f, sk = `IMPORT#${importId}`;
  const old = await get(db, sub, sk);
  if (old?.status === "undone") throw new Refused("That import was undone. Read the resume again to bring it back.");
  if (old?.status === "saved") return { import: importWire(old), again: true };

  const [companies, projects, skills, was] = await Promise.all([all(db, sub, "COMPANY#"), all(db, sub, "PROJECT#"), all(db, sub, "SKILL#"), get(db, sub, "PROFILE")]);
  // On a second try, what the first one already wrote is not counted against the limits again.
  const mine = (r) => r.importId === importId, wide = (n, have, max, what) => { if (have.filter((r) => !mine(r)).length + n > max) throw new Refused(`You can keep up to ${max} ${what}. Untick some and confirm again.`); };
  const newJobs = f.jobs.filter((j) => !j.savedId), newProjects = f.projects.filter((p) => !p.savedId);
  if (f.jobs.some((j) => j.savedId && !companies.some((c) => c.id === j.savedId)) || f.projects.some((p) => p.savedId && !projects.some((x) => x.id === p.savedId))) throw new Refused("A company or a project you chose is no longer here. Choose another and confirm again.");
  const known = new Map(skills.filter((s) => !mine(s)).map((s) => [s.id, s.name])), newSkills = new Map();
  const skill = (name) => { const id = skillId(name); if (!known.has(id) && !newSkills.has(id)) newSkills.set(id, name); return known.get(id) || newSkills.get(id); };
  f.skills.forEach((s) => skill(s.name));
  const ticked = newSkills.size, named = f.entries.map((e) => [...new Set(e.skills.map(skill))]);
  if (known.size + newSkills.size > LIMITS.skills) {   // those only named on an entry stay on the entry, as when one is written by hand
    if (known.size + ticked > LIMITS.skills) wide(ticked, skills, LIMITS.skills, "skills");
    for (const id of [...newSkills.keys()].slice(ticked + Math.max(0, LIMITS.skills - known.size - ticked))) newSkills.delete(id);
  }
  wide(newJobs.length, companies, LIMITS.companies, "companies");
  wide(newProjects.length, projects, LIMITS.projects, "projects");

  const jobId = new Map(f.jobs.map((j, i) => [j.key, j.savedId || placedId(importId, `job${i}`, now.slice(0, 10), i)]));
  const projectId = new Map(f.projects.map((p, i) => [p.key, p.savedId || placedId(importId, `project${i}`, now.slice(0, 10), i)]));
  const made = { importId, source: "resume", createdAt: now, updatedAt: now }, rows = [];
  for (const j of newJobs) rows.push([`COMPANY#${jobId.get(j.key)}`, { ...filled(j.fields), id: jobId.get(j.key), ...made }]);
  for (const p of newProjects) rows.push([`PROJECT#${projectId.get(p.key)}`, { ...filled(p.fields), companyId: jobId.get(p.job) || undefined, id: projectId.get(p.key), ...made }]);
  for (const [id, name] of newSkills) rows.push([`SKILL#${id}`, { id, name, wantToLearn: false, ...made }]);

  // Work at a confidential company is never sent to the model that makes embeddings, imported or not.
  const { secret } = await work(ctx), hidden = (e, company, project) => secret.has(company) || secret.has(project);
  f.entries.forEach((e, i) => {
    const project = projectId.get(e.project), saved = projects.find((p) => p.id === project), company = jobId.get(e.job) || saved?.companyId, date = anchorOf(e);
    const id = placedId(importId, `entry${i}`, date, 1e9 - 1 - i);   // within one job, in the order of the resume
    rows.push([`ENTRY#${id}`, { id, date, dateFrom: e.dateFrom, dateTo: e.dateTo, text: e.text, kind: e.kind, tags: e.tags, links: e.links || [], projectId: project, companyId: company, skills: named[i], private: false, ...made, embed: hidden(e, company, project) ? undefined : "todo" }]);
  });
  const counts = { companies: newJobs.length, projects: newProjects.length, skills: newSkills.size, entries: f.entries.length, profile: f.profile ? Object.keys(f.profile).length : 0 };
  const before = f.profile ? Object.fromEntries(Object.keys(f.profile).map((k) => [k, old?.before?.[k] ?? was?.[k] ?? ""])) : undefined;

  if (!old) {
    await room(ctx, "imports", await usedThisMonth(ctx, "imports"));
    if (!(await bump(db, sub, "imports", LIMITS.importsPerDay))) throw new Refused(`That is ${LIMITS.importsPerDay} imports today, which is the limit. Try again tomorrow.`, 429);
    await countMonth(ctx, "imports");
  }
  const keys = [...new Set([...(old?.rows || []), ...rows.map(([k]) => k)])];
  await put(db, sub, sk, { id: importId, name: f.name, status: "saving", rows: keys, before, after: f.profile || undefined, counts, createdAt: old?.createdAt || now });
  let added = 0;
  await each(rows, async ([key, row]) => { if ((await once(db, sub, key, row)) && key.startsWith("ENTRY#")) added += 1; });
  if (f.profile) { await patch(db, sub, "PROFILE", f.profile); profileChanged(ctx); }
  if (added) await entriesChanged(ctx, added);
  return { import: importWire(await patch(db, sub, sk, { status: "saved" }, { touch: false })), profile: f.profile ? profileWire(await get(db, sub, "PROFILE")) : null };
}

const same = (a, b) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");
/** Takes an import back. Rows made since, or by hand, are not touched; doing it twice is fine. */
export async function importUndo(ctx, body) {
  const { db, sub } = ctx, id = body.importId ?? body.id;
  const row = typeof id === "string" && ID.test(id) ? await get(db, sub, `IMPORT#${id}`) : null;
  if (!row) throw new Refused("That import is no longer here.", 400);
  if (row.status === "undone") return { import: importWire(row), removed: { companies: 0, projects: 0, skills: 0, entries: 0 } };
  const listed = new Set(row.rows || []), removed = {};
  const profile = await get(db, sub, "PROFILE");
  // Projects the person made since, under a company that goes, become side projects, as when a company is removed by hand.
  const kept = (await all(db, sub, "PROJECT#")).filter((p) => p.importId !== id && p.companyId && listed.has(`COMPANY#${p.companyId}`));
  await each(kept, (p) => patch(db, sub, `PROJECT#${p.id}`, { companyId: "" }, { mustExist: true }));
  for (const [what, prefix] of [["entries", "ENTRY#"], ["projects", "PROJECT#"], ["companies", "COMPANY#"], ["skills", "SKILL#"]]) {
    const theirs = (await all(db, sub, prefix)).filter((r) => r.importId === id && listed.has(r.sk));
    let n = 0;
    await each(theirs, async (r) => { if (await del(db, sub, r.sk)) n += 1; });
    removed[what] = n;
  }
  const back = Object.fromEntries(Object.keys(row.after || {}).filter((k) => same(profile?.[k], row.after[k])).map((k) => [k, row.before?.[k] ?? ""]));
  if (Object.keys(back).length) { await patch(db, sub, "PROFILE", back); profileChanged(ctx); }
  if (removed.entries) await entriesChanged(ctx, -removed.entries);
  const done = await patch(db, sub, `IMPORT#${id}`, { status: "undone", undoneAt: new Date().toISOString(), rows: "", before: "", after: "" }, { touch: false });
  return { import: importWire(done), removed, profile: Object.keys(back).length ? profileWire(await get(db, sub, "PROFILE")) : null };
}

export const importsRead = async ({ db, sub }) => ({ imports: (await all(db, sub, "IMPORT#")).slice(0, 20).map(importWire) });
