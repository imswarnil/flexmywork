// Companies, projects, skills and saved jobs: where the work in the log was done, and where it may go next.
import { LIMITS } from "./limits.mjs";
import { Refused, companyFields, projectFields, skillFields, jobFields } from "./check.mjs";
import { ID, newId, skillId, get, put, patch, del, all, count, bump } from "./store.mjs";
import { companyWire, projectWire, skillWire, jobWire } from "./wires.mjs";
import { checkUrl } from "./fetch.mjs";
import { readPage } from "./page.mjs";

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
  async before({ db, sub }, f) { if (f.companyId && !(await get(db, sub, `COMPANY#${f.companyId}`))) throw new Refused("That company is no longer here."); } });
const jobs = kind({ prefix: "JOB#", name: "job", max: LIMITS.jobs, fields: jobFields, wire: jobWire });

export const companiesRead = async (ctx) => ({ companies: await companies.list(ctx) });
export const companyWrite = async (ctx, body) => ({ company: await companies.write(ctx, body) });
/** No entry is deleted. The company's projects are kept as side projects, so entries keep pointing at them. */
export async function companyRemove(ctx, body) {
  const { db, sub } = ctx;
  await companies.remove(ctx, body);
  const theirs = (await all(db, sub, "PROJECT#")).filter((p) => p.companyId === body.id);
  for (const p of theirs) await patch(db, sub, `PROJECT#${p.id}`, { companyId: "" }, { mustExist: true });
  return { projects: theirs.length };
}

export const projectsRead = async (ctx) => ({ projects: await projects.list(ctx) });
export const projectWrite = async (ctx, body) => ({ project: await projects.write(ctx, body) });
/** No entry is deleted, and none is changed: an entry's projectId then names nothing, which reads as no project. */
export const projectRemove = async (ctx, body) => { await projects.remove(ctx, body); return {}; };

export const skillsRead = async ({ db, sub }) => ({ skills: (await all(db, sub, "SKILL#")).sort(byName).map(skillWire) });
export async function skillWrite({ db, sub }, body) {
  const f = skillFields(body), id = skillId(f.name);
  if (!(await get(db, sub, `SKILL#${id}`)) && (await count(db, sub, "SKILL#")) >= LIMITS.skills) throw new Refused(`You can keep up to ${LIMITS.skills} skills. Remove one first.`);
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
/** The notes made to prepare for it go with it. */
export const jobRemove = async (ctx, body) => { await jobs.remove(ctx, body); await del(ctx.db, ctx.sub, `PREP#${body.id}`); return {}; };

/** Reads the page behind a link and answers the parts that matter. Nothing is saved, and nothing of the page is logged. */
export async function link({ db, sub, deps }, body) {
  checkUrl(body.url);   // a bad address is refused before it is counted
  if (!(await bump(db, sub, "links", LIMITS.linksPerDay))) throw new Refused(`That is ${LIMITS.linksPerDay} links today, which is the limit. Paste the text instead, or add the link tomorrow.`, 429);
  const { url, html } = await deps.fetchPage(body.url);
  return { page: readPage(html, url) };
}
