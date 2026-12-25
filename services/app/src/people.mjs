// The person: their profile, their imported resume, a copy of everything they have, and removing it all.
import { createHash } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused, profileFields, resumeFields, companyFields, skillFields } from "./check.mjs";
import { ID, newId, today, get, put, patch, del, page, all, count } from "./store.mjs";
import { wire as entryWire } from "./log.mjs";
import { parseResume } from "./resume.mjs";

const profileWire = (p = {}) => ({ name: p.name || "", headline: p.headline || "", place: p.place || "", about: p.about || "", targetRole: p.targetRole || "", links: p.links || [] });
export const companyWire = (r) => ({ id: r.id, name: r.name, industry: r.industry || "", role: r.role || "", start: r.start || "", end: r.end || "", place: r.place || "",
  confidential: r.confidential === true, alias: r.alias || "", createdAt: r.createdAt, updatedAt: r.updatedAt });
export const projectWire = (r) => ({ id: r.id, name: r.name, companyId: r.companyId, about: r.about || "", links: r.links || [], tech: r.tech || [], createdAt: r.createdAt, updatedAt: r.updatedAt });
export const skillWire = (r) => ({ id: r.id, name: r.name, level: r.level, wantToLearn: r.wantToLearn === true, createdAt: r.createdAt, updatedAt: r.updatedAt });
export const jobWire = (r, withText = false) => ({ id: r.id, title: r.title, company: r.company || "", place: r.place || "", url: r.url || "", requirements: r.requirements || [],
  status: r.status || "saved", notes: r.notes || "", text: withText ? r.text || "" : undefined, hasText: !!r.text, createdAt: r.createdAt, updatedAt: r.updatedAt });
/** A skill is known by its name, whatever the capitals: its id is made from the name. */
export const skillId = (name) => createHash("sha256").update(name.toLowerCase()).digest("hex").slice(0, 16);

export async function meRead({ db, sub }) {
  const [profile, entries, counter] = await Promise.all([get(db, sub, "PROFILE"), count(db, sub, "ENTRY#"), get(db, sub, `COUNT#${today()}`)]);
  return { ...profileWire(profile), counts: { entries, today: counter?.n || 0, perDay: LIMITS.entriesPerDay } };
}
export async function meWrite({ db, sub }, body) {
  return profileWire(await patch(db, sub, "PROFILE", profileFields(body)));
}

// ---- Resume: the text the app read from a PDF or DOCX. One per person; a new one replaces the old. ----
export async function resumeWrite({ db, sub }, body) {
  const f = resumeFields(body), savedAt = new Date().toISOString();
  await put(db, sub, "RESUME", { name: f.name, text: f.text, savedAt });
  return { resume: { name: f.name, savedAt, chars: f.text.length }, parsed: parseResume(f.text) };
}
export async function resumeRead({ db, sub }) {
  const r = await get(db, sub, "RESUME");
  return r ? { resume: { name: r.name || "", text: r.text, savedAt: r.savedAt }, parsed: parseResume(r.text) } : { resume: null, parsed: null };
}
/** Makes the companies and skills the person ticked in their parsed resume. What is already there is left alone. */
export async function resumeApply({ db, sub }, body) {
  const asked = (v, max, what) => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.length > max) throw new Refused(`${what}: a list of up to ${max}.`);
    return v;
  };
  const companies = asked(body.companies, LIMITS.applyCompanies, "Companies").map((c) => companyFields(c && typeof c === "object" ? c : {}, { create: true }));
  const skills = asked(body.skills, LIMITS.applySkills, "Skills").map((name) => skillFields({ name }));
  const [haveCompanies, haveSkills] = await Promise.all([all(db, sub, "COMPANY#"), all(db, sub, "SKILL#")]);
  const same = (c) => `${c.name}|${c.role || ""}|${c.start || ""}`.toLowerCase();
  const seen = new Set(haveCompanies.map(same)), known = new Set(haveSkills.map((s) => s.id));
  const newCompanies = companies.filter((c) => !seen.has(same(c)) && seen.add(same(c)));
  const newSkills = skills.filter((s) => !known.has(skillId(s.name)) && known.add(skillId(s.name)));
  if (haveCompanies.length + newCompanies.length > LIMITS.companies) throw new Refused(`You can keep up to ${LIMITS.companies} companies.`);
  if (haveSkills.length + newSkills.length > LIMITS.skills) throw new Refused(`You can keep up to ${LIMITS.skills} skills.`);
  const now = new Date().toISOString(), made = { companies: [], skills: [] };
  for (const c of newCompanies) {
    const row = { ...c, id: newId(), createdAt: now, updatedAt: now };
    await put(db, sub, `COMPANY#${row.id}`, row, { fresh: true });
    made.companies.push(companyWire(row));
  }
  for (const s of newSkills) {
    const row = { id: skillId(s.name), name: s.name, wantToLearn: false, createdAt: now, updatedAt: now };
    await put(db, sub, `SKILL#${row.id}`, row);
    made.skills.push(skillWire(row));
  }
  return { ...made, skipped: companies.length + skills.length - newCompanies.length - newSkills.length };
}

// ---- A copy of everything ----
const bytes = (v) => Buffer.byteLength(JSON.stringify(v));
export async function exportAll({ db, sub }, { before } = {}) {
  if (before !== undefined && (typeof before !== "string" || !ID.test(before))) throw new Refused("Invalid request.", 400);
  let rest = {}, room = LIMITS.exportChars;
  if (before === undefined) {
    const [profile, companies, projects, skills, jobs, resume] = await Promise.all([get(db, sub, "PROFILE"), all(db, sub, "COMPANY#"), all(db, sub, "PROJECT#"), all(db, sub, "SKILL#"), all(db, sub, "JOB#"), get(db, sub, "RESUME")]);
    rest = { exportedAt: new Date().toISOString(), profile: profileWire(profile), companies: companies.map(companyWire), projects: projects.map(projectWire), skills: skills.map(skillWire),
      jobs: jobs.map((j) => jobWire(j, true)), resume: resume ? { name: resume.name || "", text: resume.text, savedAt: resume.savedAt } : null };
    room -= bytes(rest);
  }
  // entries a page at a time, until the answer is as large as one answer may be
  const entries = [];
  let next = null, from = before ? `ENTRY#${before}` : undefined;
  for (;;) {
    const { items, more } = await page(db, sub, "ENTRY#", { limit: LIMITS.exportPage, before: from });
    const part = items.map(entryWire);
    entries.push(...part);
    room -= bytes(part);
    if (!more || !items.length) break;
    if (room < 0) { next = items.at(-1).id; break; }
    from = `ENTRY#${items.at(-1).id}`;
  }
  return { ...rest, entries, next };
}

// ---- Removing the account's data ----
export async function accountRemove({ db, sub }, body) {
  if (body.confirm !== "delete my account") throw new Refused('Type "delete my account" to confirm.');
  const until = Date.now() + LIMITS.removeMs;
  for (;;) {
    const { items } = await page(db, sub, "", { limit: 100 });   // every row of this person, whatever it is
    if (!items.length) return { done: true, next: "sign-out" };
    for (let i = 0; i < items.length; i += 25) await Promise.all(items.slice(i, i + 25).map((r) => del(db, sub, r.sk)));
    if (Date.now() > until) return { done: false, next: "again" };
  }
}
