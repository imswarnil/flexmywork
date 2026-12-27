// Companies, projects, skills and saved jobs: where the work in the log was done, and where it may go next.
import { LIMITS } from "./limits.mjs";
import { Refused, companyFields, projectFields, skillFields, jobFields } from "./check.mjs";
import { mayRead, didRead } from "./plan-gate.mjs";
import { ID, newId, skillId, get, put, patch, del, all, count, bump } from "./store.mjs";
import { companyWire, projectWire, skillWire, jobWire } from "./wires.mjs";
import { checkUrl } from "./fetch.mjs";
import { countedFavicon } from "./favicon.mjs";
import { jobAt } from "./boards.mjs";
import { readPage } from "./page.mjs";
import { linkSkills, wire as entryWire } from "./log.mjs";
import { readyFile, urlOf, fileWire } from "./files.mjs";
import { holdsFigure } from "./results.mjs";
import { tasksForget } from "./project-plan.mjs";

export const byName = (a, b) => a.name.localeCompare(b.name);
export const idOf = (body, gone) => {
  if (typeof body.id !== "string" || !ID.test(body.id)) throw new Refused(gone, 400);
  return body.id;
};

/** List, write and remove for one kind of row. `before(ctx, fields, id)` checks what a row points at (no id: a new row). */
export function kind({ prefix, name, max, fields, wire, before = async () => {}, sort }) {
  const gone = `That ${name} is no longer here.`;
  return {
    async list({ db, sub }) { return (await all(db, sub, prefix)).sort(sort || (() => 0)).map((r) => wire(r)); },
    async write(ctx, body) {
      const { db, sub } = ctx, now = new Date().toISOString();
      if (body.id === undefined) {
        const f = fields(body, { create: true });
        await before(ctx, f);
        if ((await count(db, sub, prefix)) >= max) throw new Refused(`You can keep up to ${max} here. Remove one first.`);
        const row = { ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== "")), id: newId(now), createdAt: now, updatedAt: now };
        await put(db, sub, prefix + row.id, row, { fresh: true });
        return wire(row, true);
      }
      const id = idOf(body, gone), f = fields(body, { create: false });
      await before(ctx, f, id);
      const row = await patch(db, sub, prefix + id, f, { mustExist: true });
      if (!row) throw new Refused(gone, 400);
      return wire(row, true);
    },
    async remove({ db, sub }, body) { await del(db, sub, prefix + idOf(body, gone)); },
  };
}

const companies = kind({ prefix: "COMPANY#", name: "company", max: LIMITS.companies, fields: companyFields, wire: companyWire,
  sort: (a, b) => (b.start || "").localeCompare(a.start || "") || byName(a, b) });
const projects = kind({ prefix: "PROJECT#", name: "project", max: LIMITS.projects, fields: projectFields, wire: projectWire, sort: byName,
  async before(ctx, f, id) {
    const { db, sub } = ctx;
    if (f.companyId && !(await get(db, sub, `COMPANY#${f.companyId}`))) throw new Refused("That company is no longer here.");
    // every picture must be a file of this person's, of the right kind, that finished uploading
    if (f.images && (await Promise.all(f.images.map((i) => readyFile(ctx, i.fileId, "project-image")))).some((x) => !x)) throw new Refused(NO_PICTURE);
    if (f.cover !== undefined || (f.images && id)) {
      const old = id && (f.images === undefined || f.cover === undefined) ? await get(db, sub, `PROJECT#${id}`) : null;
      const images = f.images ?? old?.images ?? [], cover = f.cover ?? old?.cover ?? "";
      if (f.cover && !images.some((i) => i.fileId === f.cover)) throw new Refused("The cover is one of the project's pictures.");
      if (f.cover === undefined && cover && !images.some((i) => i.fileId === cover)) f.cover = "";   // the cover was taken out of the pictures
    }
    if (f.iconImage || (f.images && id)) {   // the same rule for a picture used as the icon
      const old = id ? await get(db, sub, `PROJECT#${id}`) : null, images = f.images ?? old?.images ?? [], mark = f.iconImage ?? old?.iconImage ?? "";
      if (mark && !images.some((i) => i.fileId === mark)) { if (f.iconImage) throw new Refused("The icon is one of the project's pictures."); f.iconImage = ""; }
    }
    if (f.results) {   // the entry behind a figure must be theirs; one already there whose entry has since been removed just loses the link
      const kept = new Set(id ? ((await get(db, sub, `PROJECT#${id}`))?.results || []).map((r) => r.entryId) : []);
      f.results = await Promise.all(f.results.map(async ({ entryId, ...r }) => {
        if (!entryId || (await get(db, sub, `ENTRY#${entryId}`))) return entryId ? { ...r, entryId } : r;
        if (!kept.has(entryId)) throw new Refused("That entry is no longer here.");
        return r;
      }));
    }
    if (f.featureList || (f.images && id)) {   // and for the picture beside a feature
      const old = id ? await get(db, sub, `PROJECT#${id}`) : null, images = new Set((f.images ?? old?.images ?? []).map((i) => i.fileId)), was = new Map((old?.featureList || []).map((x) => [x.text.toLowerCase(), x]));
      if (f.featureList?.some((x) => x.fileId && !images.has(x.fileId))) throw new Refused("A feature's picture is one of the project's pictures.");
      const list = f.featureList ? f.featureList.map((x) => (x.fileId === undefined ? { ...was.get(x.text.toLowerCase()), text: x.text } : x)) : old?.featureList;
      if (list) f.featureList = list.map((x) => ({ text: x.text, ...(images.has(x.fileId) ? { fileId: x.fileId } : {}), ...(x.taskId ? { taskId: x.taskId } : {}) }));
    }
    if (f.tech?.length) f.tech = await linkSkills(ctx, f.tech);   // written as the skills list has them; new ones join the list
  } });
const jobs = kind({ prefix: "JOB#", name: "job", max: LIMITS.jobs, fields: jobFields, wire: jobWire,
  async before({ db, sub }, f, id) {
    if (f.resumeId && !(await get(db, sub, `RDOC#${f.resumeId}`))) throw new Refused("That resume is no longer here.");
    // The day they applied is ours to note: when the job first moves on from Saved to Applied. Back to Saved takes it off.
    if (f.status === "applied" && !(id && (await get(db, sub, `JOB#${id}`))?.appliedAt)) f.appliedAt = new Date().toISOString();
    if (f.status === "saved" && id) f.appliedAt = "";
  } });

export const companiesRead = async (ctx) => ({ companies: await companies.list(ctx) });
/** The company is saved first. Its site is then asked for its icon when the address is new; that can fail in silence, and never undoes the save. */
export async function companyWrite(ctx, body) {
  const f = companyFields(body, { create: body.id === undefined });
  const was = f.website !== undefined && body.id !== undefined ? await get(ctx.db, ctx.sub, `COMPANY#${idOf(body, NO_COMPANY)}`) : null;
  const company = await companies.write(ctx, body);
  if (f.website === undefined || f.website === (was?.website || "")) return { company };
  return { company: await setIcon(ctx, company, company.website ? await countedFavicon(ctx, company.website) : "") };
}
const NO_COMPANY = "That company is no longer here.";
async function setIcon(ctx, company, icon) {
  if (icon === company.icon) return company;
  try { return companyWire(await patch(ctx.db, ctx.sub, `COMPANY#${company.id}`, { icon }, { mustExist: true }) || company); }
  catch (err) { console.error("icon error", err?.name || "error"); return company; }
}
/** Reads the icon again, or takes it off. The request never brings a picture. */
export async function companyIcon(ctx, body) {
  const id = idOf(body, NO_COMPANY), row = await get(ctx.db, ctx.sub, `COMPANY#${id}`);
  if (!row) throw new Refused(NO_COMPANY, 400);
  if (body.remove === true) return { company: await setIcon(ctx, companyWire(row), "") };
  if (!row.website) throw new Refused("Add the company's website first.");
  const icon = await countedFavicon(ctx, row.website);
  if (!icon) throw new Refused("We could not read an icon from that site.");
  return { company: await setIcon(ctx, companyWire(row), icon) };
}
/** No entry is deleted. The company's projects are kept as side projects, so entries keep pointing at them. */
export async function companyRemove(ctx, body) {
  const { db, sub } = ctx;
  await companies.remove(ctx, body);
  const theirs = (await all(db, sub, "PROJECT#")).filter((p) => p.companyId === body.id);
  for (const p of theirs) await patch(db, sub, `PROJECT#${p.id}`, { companyId: "" }, { mustExist: true });
  return { projects: theirs.length };
}

const NO_PICTURE = "That picture is no longer here.";
/** Each project with a cover, or a picture as its icon, gets an address for it. The file rows are read once, and only when some project has one. */
export async function projectsRead(ctx) {
  const list = await projects.list(ctx);
  if (!list.some((p) => p.cover || p.iconImage)) return { projects: list };
  const files = new Map((await all(ctx.db, ctx.sub, "FILE#")).map((f) => [f.id, f]));
  return { projects: await Promise.all(list.map(async (p) => ({ ...p, ...(p.cover ? { coverUrl: await urlOf(ctx, files.get(p.cover)) } : {}), ...(p.iconImage ? { iconUrl: await urlOf(ctx, files.get(p.iconImage)) } : {}) }))) };
}
/** One project in full: its pictures with addresses to read them, its company, and the entries filed under it. */
export async function projectRead(ctx, { id } = {}) {
  const { db, sub } = ctx;
  const row = typeof id === "string" && ID.test(id) ? await get(db, sub, `PROJECT#${id}`) : null;
  if (!row) throw new Refused("That project is no longer here.", 400);
  const [company, files, entries] = await Promise.all([row.companyId ? get(db, sub, `COMPANY#${row.companyId}`) : null,
    Promise.all((row.images || []).map((i) => readyFile(ctx, i.fileId, "project-image"))), all(db, sub, "ENTRY#", LIMITS.searchScan)]);
  const images = [];
  for (const [n, i] of (row.images || []).entries()) {
    if (files[n]) images.push({ fileId: i.fileId, caption: i.caption || "", url: await urlOf(ctx, files[n]), name: fileWire(files[n]).name, type: files[n].type, size: files[n].size });
  }
  const filed = entries.filter((e) => e.projectId === row.id || (!e.projectId && e.project && e.project.toLowerCase() === row.name.toLowerCase()));
  const figures = filed.filter((e) => holdsFigure(e.text)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, LIMITS.projectLatest).map(entryWire);   // for the person to look at when they write a result
  const days = filed.filter((e) => !e.dateFrom).map((e) => e.date).sort();   // a point read from a resume has no day of its own
  return { project: { ...projectWire(row), images, coverUrl: images.find((i) => i.fileId === row.cover)?.url || "", iconUrl: images.find((i) => i.fileId === row.iconImage)?.url || "" }, company: company ? companyWire(company) : null,
    entries: { figures, count: filed.length, firstDate: days[0] || "", lastDate: days.at(-1) || "", latest: filed.sort((a, b) => (a.date < b.date || (a.date === b.date && a.id < b.id) ? 1 : -1)).slice(0, LIMITS.projectLatest).map(entryWire) },
    expiresIn: LIMITS.fileUrlSeconds };
}
export const projectWrite = async (ctx, body) => ({ project: await projects.write(ctx, body) });
/** No entry is deleted, and none is changed: an entry's projectId then names nothing, which reads as no project. Its plan goes with it. */
export const projectRemove = async (ctx, body) => { await projects.remove(ctx, body); await tasksForget(ctx, body.id); return {}; };

export const skillsRead = async ({ db, sub }) => ({ skills: (await all(db, sub, "SKILL#")).sort(byName).map(skillWire) });
export async function skillWrite({ db, sub }, body) {
  const f = skillFields(body), id = skillId(f.name);
  const old = await get(db, sub, `SKILL#${id}`);
  // a skill the person is learning has no level yet, whoever writes it: the app, Claude or another tool
  if (f.wantToLearn ?? old?.wantToLearn) {
    if (f.level) throw new Refused("A skill you are learning has no level yet. Take it off learning first.");
    f.level = "";
  }
  if (!old && (await count(db, sub, "SKILL#")) >= LIMITS.skills) throw new Refused(`You can keep up to ${LIMITS.skills} skills. Remove one first.`);
  return { skill: skillWire(await patch(db, sub, `SKILL#${id}`, { ...f, id })) };
}
export async function skillRemove({ db, sub }, body) {
  if (typeof body.id !== "string" || !/^[0-9a-f]{16}$/.test(body.id)) throw new Refused("That skill is no longer here.", 400);
  await del(db, sub, `SKILL#${body.id}`);
  return {};
}

export const jobsRead = async (ctx) => ({ jobs: await jobs.list(ctx) });
export async function jobRead({ db, sub }, { id } = {}) {
  const row = typeof id === "string" && ID.test(id) ? await get(db, sub, `JOB#${id}`) : null;
  if (!row) throw new Refused("That job is no longer here.", 400);
  return { job: jobWire(row, true) };
}
export const jobWrite = async (ctx, body) => ({ job: await jobs.write(ctx, body) });
/** The notes made to prepare for it, and an offer written down for it, go with it. */
export const jobRemove = async (ctx, body) => { await jobs.remove(ctx, body); await del(ctx.db, ctx.sub, `PREP#${body.id}`); await del(ctx.db, ctx.sub, `PAYJOB#${body.id}`); return {}; };

/** Reads the page behind a link and answers the parts that matter. Nothing is saved, and nothing of the page is logged. */
export async function link(ctx, body) {
  const { db, sub, deps } = ctx;
  checkUrl(body.url);   // a bad address is refused before it is counted
  await mayRead(ctx);
  if (!(await bump(db, sub, "links", LIMITS.linksPerDay))) throw new Refused(`That is ${LIMITS.linksPerDay} links today, which is the limit. Paste the text instead, or add the link tomorrow.`, 429);
  const address = checkUrl(body.url).href, job = jobAt(address);   // some hiring systems draw the job with scripts, and give the same words openly
  const open = job ? job.page((await deps.fetchBoard(job.at).catch(() => ({ text: "" }))).text) : "";
  if (open) { await didRead(ctx); return { page: readPage(open, address) }; }
  const { url, html } = await deps.fetchPage(body.url);
  await didRead(ctx);
  return { page: readPage(html, url) };
}
