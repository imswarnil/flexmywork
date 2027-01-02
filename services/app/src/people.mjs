// The person: their profile, their imported resume, a copy of everything they have, and removing it all.
import { applyWire } from "./apply.mjs";
import { LIMITS } from "./limits.mjs";
import { Refused, oneLine, profileFields, resumeFields, companyFields, projectFields, skillFields } from "./check.mjs";
import { ID, newId, skillId, today, get, put, patch, del, page, all, count } from "./store.mjs";
import { wire as entryWire } from "./log.mjs";
import { parseResume } from "./resume.mjs";
import { profileWire, companyWire, projectWire, skillWire, jobWire } from "./wires.mjs";
import { note } from "./notes.mjs";
import { folderWire, docWire } from "./docs.mjs";
import { siteWire, siteForget } from "./site.mjs";
import { watchWire } from "./watch.mjs";
import { alertWire } from "./alerts.mjs";
import { supportAll, supportForget } from "./support.mjs";
import { talksAll, talksForget } from "./sitechat.mjs";
import { fileWire, readyFile, urlOf, dropFile, filesForget } from "./files.mjs";
import { resumesAll } from "./rdocs.mjs";
import { goalWire } from "./goals.mjs";
import { chatsAll } from "./chats.mjs";
import { interviewsAll } from "./interview.mjs";
import { upskillWire } from "./upskill.mjs";
import { strengthWire, ignoredOf } from "./skills.mjs";
import { payAll } from "./pay.mjs";
import { settingsExport } from "./mcp/settings.mjs";
import { letIn, shutAll } from "./grants.mjs";
import { room, usedThisMonth, countMonth, nothingCharging } from "./plan-gate.mjs";
import { personForget, profileChanged } from "./person.mjs";
import { tasksAll } from "./project-plan.mjs";
import { ideasExport } from "./ideas.mjs";
import { listingsAll, listingsForget } from "./listings.mjs";

export { profileWire, companyWire, projectWire, skillWire, jobWire, skillId };

/** The profile picture's address: signed, short-lived, and "" when there is none or files are off. Never in the way of the profile. */
async function avatarUrl(ctx, profile) {
  try { return profile?.avatar ? await urlOf(ctx, await readyFile(ctx, profile.avatar, "avatar")) : ""; }
  catch (err) { console.error("file error", err?.name || "error"); return ""; }
}
export async function meRead(ctx) {
  const { db, sub } = ctx;
  const [profile, entries, counter] = await Promise.all([get(db, sub, "PROFILE"), count(db, sub, "ENTRY#"), get(db, sub, `COUNT#${today()}`)]);
  return { ...profileWire(profile), avatarUrl: await avatarUrl(ctx, profile), counts: { entries, today: counter?.n || 0, perDay: LIMITS.entriesPerDay } };
}
export async function meWrite(ctx, body) {
  const { db, sub } = ctx, f = profileFields(body);
  let old;
  if (f.avatar !== undefined) {
    if (f.avatar && !(await readyFile(ctx, f.avatar, "avatar"))) throw new Refused("That picture is no longer here.");
    old = (await get(db, sub, "PROFILE"))?.avatar;
  }
  const profile = await patch(db, sub, "PROFILE", f);
  profileChanged(ctx);
  if (old && old !== profile.avatar) await dropFile(ctx, old);   // the picture it replaced is not kept
  return { ...profileWire(profile), avatarUrl: await avatarUrl(ctx, profile) };
}

// ---- Resume: the text the app read from a PDF or DOCX. One per person; a new one replaces the old. ----
export async function resumeWrite(ctx, body) {
  const { db, sub } = ctx, f = resumeFields(body), savedAt = new Date().toISOString();
  // the same text again (a second try) is not another import
  const again = (await get(db, sub, "RESUME"))?.text === f.text;
  if (!again) await room(ctx, "imports", await usedThisMonth(ctx, "imports"));
  await put(db, sub, "RESUME", { name: f.name, text: f.text, savedAt });
  if (!again) await countMonth(ctx, "imports");
  const parsed = parseResume(f.text);
  const n = (list, one, many) => `${list.length} ${list.length === 1 ? one : many}`;
  await note({ db, sub }, { kind: "resume", title: "Your resume was read", screen: "resume",
    body: `We found ${n(parsed.experience, "role", "roles")}, ${n(parsed.education, "school", "schools")}, ${n(parsed.projects, "project", "projects")} and ${n(parsed.skills, "skill", "skills")}. Tick what to add to your profile.` });
  return { resume: { name: f.name, savedAt, chars: f.text.length }, parsed };
}
export async function resumeRead({ db, sub }) {
  const r = await get(db, sub, "RESUME");
  return r ? { resume: { name: r.name || "", text: r.text, savedAt: r.savedAt }, parsed: parseResume(r.text) } : { resume: null, parsed: null };
}
/**
 * Fills the profile and makes the companies, projects and skills the person ticked in their parsed resume.
 * Only what was sent is taken. A company, project or skill that is already there is left alone.
 */
export async function resumeApply(ctx, body) {
  const { db, sub } = ctx;
  const asked = (v, max, what) => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.length > max) throw new Refused(`${what}: a list of up to ${max}.`);
    return v;
  };
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  if (body.profile !== undefined && (!body.profile || typeof body.profile !== "object" || Array.isArray(body.profile))) throw new Refused("The profile: the fields to fill.");
  const profile = body.profile === undefined ? null : profileFields(body.profile);
  const companies = asked(body.companies, LIMITS.applyCompanies, "Companies").map((c) => companyFields(obj(c), { create: true }));
  const projects = asked(body.projects, LIMITS.applyProjects, "Projects").map((p) => ({ ...projectFields({ name: obj(p).name, about: obj(p).about, tech: obj(p).tech, links: obj(p).links }, { create: true }),
    company: obj(p).company === undefined ? "" : oneLine(obj(p).company, LIMITS.companyName, "The company name") }));
  const skills = asked(body.skills, LIMITS.applySkills, "Skills").map((name) => skillFields({ name }));
  if (!profile && !companies.length && !projects.length && !skills.length) throw new Refused("Nothing to save.", 400);

  const [haveCompanies, haveProjects, haveSkills] = await Promise.all([all(db, sub, "COMPANY#"), all(db, sub, "PROJECT#"), all(db, sub, "SKILL#")]);
  const same = (c) => `${c.name}|${c.role || ""}|${c.start || ""}`.toLowerCase();
  const seen = new Set(haveCompanies.map(same)), named = new Set(haveProjects.map((p) => p.name.toLowerCase())), known = new Set(haveSkills.map((s) => s.id));
  const newCompanies = companies.filter((c) => !seen.has(same(c)) && seen.add(same(c)));
  const newProjects = projects.filter((p) => !named.has(p.name.toLowerCase()) && named.add(p.name.toLowerCase()));
  const newSkills = skills.filter((s) => !known.has(skillId(s.name)) && known.add(skillId(s.name)));
  if (haveCompanies.length + newCompanies.length > LIMITS.companies) throw new Refused(`You can keep up to ${LIMITS.companies} companies.`);
  if (haveProjects.length + newProjects.length > LIMITS.projects) throw new Refused(`You can keep up to ${LIMITS.projects} projects.`);
  if (haveSkills.length + newSkills.length > LIMITS.skills) throw new Refused(`You can keep up to ${LIMITS.skills} skills.`);

  const now = new Date().toISOString(), made = { profile: null, companies: [], projects: [], skills: [] };
  const filled = (f) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ""));
  if (profile) { made.profile = profileWire(await patch(db, sub, "PROFILE", profile)); profileChanged(ctx); }
  const rows = [...haveCompanies];
  for (const c of newCompanies) {
    const row = { ...filled(c), id: newId(), createdAt: now, updatedAt: now };
    await put(db, sub, `COMPANY#${row.id}`, row, { fresh: true });
    rows.push(row);
    made.companies.push(companyWire(row));
  }
  // a project is tied to the person's company of that name: the one that started last, when there are several
  const at = (name) => rows.filter((c) => c.name.toLowerCase() === name.toLowerCase()).sort((a, b) => (b.start || "").localeCompare(a.start || ""))[0]?.id;
  for (const { company, ...p } of newProjects) {
    const row = { ...filled(p), companyId: (company && at(company)) || undefined, id: newId(), createdAt: now, updatedAt: now };
    await put(db, sub, `PROJECT#${row.id}`, row, { fresh: true });
    made.projects.push(projectWire(row));
  }
  for (const s of newSkills) {
    const row = { id: skillId(s.name), name: s.name, wantToLearn: false, createdAt: now, updatedAt: now };
    await put(db, sub, `SKILL#${row.id}`, row);
    made.skills.push(skillWire(row));
  }
  return { ...made, skipped: companies.length + projects.length + skills.length - newCompanies.length - newProjects.length - newSkills.length };
}

// ---- A copy of everything ----
const bytes = (v) => Buffer.byteLength(JSON.stringify(v));
export async function exportAll(ctx, { before } = {}) {
  const { db, sub } = ctx;
  if (before !== undefined && (typeof before !== "string" || !ID.test(before))) throw new Refused("Invalid request.", 400);
  let rest = {}, room = LIMITS.exportChars;
  if (before === undefined) {
    const [profile, companies, projects, skills, jobs, resume, folders, docs, site, watches, plan, prep, files, goals, claude] = await Promise.all([get(db, sub, "PROFILE"), all(db, sub, "COMPANY#"), all(db, sub, "PROJECT#"),
      all(db, sub, "SKILL#"), all(db, sub, "JOB#"), get(db, sub, "RESUME"), all(db, sub, "FOLDER#"), all(db, sub, "DOC#"), get(db, sub, "SITE"), all(db, sub, "WATCH#"), get(db, sub, "PLAN"), all(db, sub, "PREP#"),
      all(db, sub, "FILE#"), all(db, sub, "GOAL#"), get(db, sub, "CLAUDE")]);
    const [alerts, learning, strengths, ignored, apply] = await Promise.all([all(db, sub, "ALERT#"), all(db, sub, "LEARN#"), all(db, sub, "STRENGTH#"), get(db, sub, "SKILLIGNORE"), get(db, sub, "APPLY")]);
    // the support chat is in its own table, which may not be there yet: the copy is still given without it
    const support = await supportAll({ db, sub }).catch((err) => { console.error("export error", err?.name || "error"); return []; });
    const talks = await talksAll(ctx).catch((err) => { console.error("export error", err?.name || "error"); return []; });
    rest = { exportedAt: new Date().toISOString(), profile: profileWire(profile), companies: companies.map((c) => ({ ...companyWire(c), icon: undefined })), projects: projects.map(projectWire), skills: skills.map(skillWire),   // a company's icon is a picture of its site, not something they wrote
      jobs: jobs.map((j) => jobWire(j, true)), resume: resume ? { name: resume.name || "", text: resume.text, savedAt: resume.savedAt } : null,
      folders: folders.map(folderWire), docs: docs.map(docWire), site: siteWire(site), watches: watches.map(watchWire), alerts: alerts.map(alertWire), planDone: plan?.done || {},
      prepare: prep.map((p) => ({ jobId: p.sk.slice(5), notes: p.notes || {}, checks: p.checks || {} })), support, talks,
      files: files.map(fileWire),   // what each file is, never its bytes
      listings: await listingsAll(ctx), goals: goals.map(goalWire), upskill: learning.map(upskillWire), strengths: strengths.map(strengthWire), skillsIgnored: ignoredOf(ignored), pay: await payAll(ctx), apply: applyWire(apply), claude: settingsExport(claude),
      access: await letIn({ db, sub }) };   // connected tools, API keys and own apps: what they are, never a secret or its hash
    room -= bytes(rest);
    // resume documents, whole while they fit in half of one answer; one that does not fit has `doc: null` and is read on its own
    rest.resumes = await resumesAll(ctx, Math.min(room, LIMITS.exportChars / 2));
    room -= bytes(rest.resumes);
    // chats with the log, the same way: one there is no room for has `messages: null`
    rest.chats = await chatsAll({ db, sub }, Math.min(room, LIMITS.exportChars / 4));
    room -= bytes(rest.chats);
    rest.interviews = await interviewsAll({ db, sub }, Math.min(room, LIMITS.exportChars / 8));
    room -= bytes(rest.interviews);
    rest.projectPlans = await tasksAll({ db, sub }, Math.min(room, LIMITS.exportChars / 4));
    rest.projectIdeas = ideasExport(await get(db, sub, "IDEAS"));
    room -= bytes([rest.projectPlans, rest.projectIdeas]);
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
export async function accountRemove(ctx, body) {
  const { db, sub } = ctx;
  if (body.confirm !== "delete my account") throw new Refused('Type "delete my account" to confirm.');
  await nothingCharging(ctx);   // nobody is left paying for an account that is gone
  const until = Date.now() + LIMITS.removeMs;
  await shutAll({ db, sub });   // no tool can read or write from here on
  // Files first: a file's row is what says where its bytes are, so no row goes before the bytes it names.
  if (!(await filesForget(ctx, until))) return { done: false, next: "again" };
  // Then the page, while the row that names its handle is still there: it comes down with its pictures, and the handle is free.
  if (!(await siteForget(ctx))) return { done: false, next: "again" };
  // The talks from their page, on both sides: nobody's private link opens anything after this.
  try { if (!(await talksForget(ctx, until))) return { done: false, next: "again" }; }
  catch (err) {
    console.error("remove error", err?.name || "error");
    if (!["ResourceNotFoundException", "AccessDeniedException"].includes(err?.name)) return { done: false, next: "again" };
  }
  // Their cards on the project board, while the rows that name them are still here.
  if (!(await listingsForget(ctx, until))) return { done: false, next: "again" };
  // The support chat too. If its table cannot be reached, the rest is still removed and the call is to be made again.
  let cleared = true;
  try { cleared = await supportForget({ db, sub }, until); }
  catch (err) {
    console.error("remove error", err?.name || "error");
    cleared = ["ResourceNotFoundException", "AccessDeniedException"].includes(err?.name);   // no such table, or no way into it: this person never wrote there
  }
  // What the app wrote on their row in the master table, and the journeys tied to it: before SEEN, which names them, goes.
  if (!(await personForget(ctx, until))) return { done: false, next: "again" };
  for (;;) {
    const { items } = await page(db, sub, "", { limit: 100 });   // every row of this person, whatever it is
    if (!items.length) return cleared ? { done: true, next: "sign-out" } : { done: false, next: "again" };
    for (let i = 0; i < items.length; i += 25) await Promise.all(items.slice(i, i + 25).map((r) => del(db, sub, r.sk)));
    if (Date.now() > until) return { done: false, next: "again" };
  }
}
