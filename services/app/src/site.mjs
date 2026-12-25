// The website: one public page per person, at a handle they choose, holding only what they chose.
//
// How it is kept safe:
//   - The person's choices are a SITE row in their own space, like everything else of theirs.
//   - Who holds a handle, and the page anyone may read, is ONE row outside every person's space:
//     HANDLE#<handle> / SITE (scope.handleKey). A person's sign-in may only put and delete there, never
//     read. Each put carries the condition "nobody holds it, or I do", and each delete "I hold it", so a
//     handle is given once and only its holder can change or free it.
//   - The page in that row is a COPY, made here by `build` from the person's rows at the moment they save
//     or publish, already filtered. A stranger's request reads that one row by its exact key, as the
//     function itself (scope.publicTable), which cannot reach any person's rows. So nothing that was not
//     put on the page can be read through the public route, whatever it is asked.
//   - The copy is made again whenever a published person changes what it was made from (`refresh`), so
//     making an entry private or a company confidential takes it off the page in the same call. If the
//     copy cannot be made again, the page is taken down rather than left as it was.
// What is never on a page: a private entry, an entry of a confidential company, the name of a confidential
// company or of its projects, an email address, an id.
import { GetCommand, PutCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { LIMITS } from "./limits.mjs";
import { Refused, siteFields, THEMES, RESERVED, NOT_FREE } from "./check.mjs";
import { TABLE, HANDLE, handleKey } from "./scope.mjs";
import { get, patch, all } from "./store.mjs";
import { work, mayLeave } from "./log.mjs";
import { iconFor } from "./icons.mjs";

const taken = (err) => err?.name === "ConditionalCheckFailedException";
const FRESH = () => ({ about: { show: true }, links: { show: true }, experience: { show: true, items: "all" }, projects: { show: true, items: "all" },
  skills: { show: true, items: "all" }, log: { show: false, items: [] } });
export const siteWire = (r = {}) => ({ handle: r.handle || "", published: r.published === true && !!r.handle, publishedAt: r.publishedAt || "", theme: THEMES.includes(r.theme) ? r.theme : "paper",
  sections: { ...FRESH(), ...(r.sections || {}) }, updatedAt: r.updatedAt || "" });

// ---- The one row outside the person's space ----
/** Takes the handle, or writes over the row when this person already holds it. Throws when someone else does. */
const hold = (db, sub, handle, more) => db.send(new PutCommand({ TableName: TABLE, Item: { ...more, ...handleKey(handle), sub },
  ConditionExpression: "attribute_not_exists(pk) OR #holder = :me", ExpressionAttributeNames: { "#holder": "sub" }, ExpressionAttributeValues: { ":me": sub } }));
/** Frees the handle, only when this person holds it. Freeing one that is not theirs, or not there, does nothing. */
async function free(db, sub, handle) {
  try {
    await db.send(new DeleteCommand({ TableName: TABLE, Key: handleKey(handle), ConditionExpression: "#holder = :me", ExpressionAttributeNames: { "#holder": "sub" }, ExpressionAttributeValues: { ":me": sub } }));
  } catch (err) { if (!taken(err)) throw err; }
}

// ---- The page, as anyone may read it ----
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
const WEB = /^(?:https?:\/\/)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?:[/?#][^\s<>"'`]*)?$/i;
const hasEmail = (text) => text.replace(EMAIL, "") !== text;
const chosen = (part, rows) => {
  if (!part?.show) return [];
  if (part.items === "all" || part.items === undefined) return rows;
  const byId = new Map(rows.map((r) => [r.id, r]));
  return part.items.map((id) => byId.get(id)).filter(Boolean);
};

/** The public page for these choices, made from the person's rows as they are now. */
export async function build(ctx, site) {
  const { db, sub } = ctx, s = site.sections;
  const [profile = {}, w, skills, picked] = await Promise.all([get(db, sub, "PROFILE"), work(ctx), all(db, sub, "SKILL#"),
    Promise.all((s.log.show ? s.log.items : []).slice(0, LIMITS.siteEntries).map((id) => get(db, sub, `ENTRY#${id}`)))]);
  // every text goes through here: confidential names are replaced, and an email address is taken out
  const clean = (text) => (typeof text === "string" ? w.hide(text).replace(EMAIL, "").replace(/[ \t]{2,}/g, " ").trim() : "");
  // a link on a public page is an http(s) address, or a bare one ("github.com/ada"): never mailto, tel, javascript or data
  const web = (links) => (links || []).filter((l) => typeof l === "string" && WEB.test(l.trim()) && !hasEmail(l)).map(clean).filter(Boolean);
  const company = new Map(w.companies.map((c) => [c.id, c]));
  const alias = (c) => c.alias || "a confidential company";
  const project = (p) => {
    const c = company.get(p.companyId), hidden = c?.confidential === true;
    return { name: hidden ? `a project at ${alias(c)}` : clean(p.name), about: clean(p.about), tech: (p.tech || []).map(clean).filter(Boolean), links: hidden ? [] : web(p.links) };
  };
  const byStart = [...w.companies].sort((a, b) => (b.start || "").localeCompare(a.start || "") || a.name.localeCompare(b.name));
  const shownCompanies = chosen(s.experience, byStart);
  const shownProjects = chosen(s.projects, [...w.projects].sort((a, b) => a.name.localeCompare(b.name)));
  const under = new Set(shownCompanies.map((c) => c.id));
  const named = new Map(w.projects.map((p) => [p.id, p.name]));
  return {
    handle: site.handle, theme: site.theme,
    name: clean(profile.name), headline: clean(profile.headline), place: clean(profile.place),
    about: s.about.show ? clean(profile.about) : "",
    links: s.links.show ? web(profile.links) : [],
    experience: shownCompanies.map((c) => ({ company: c.confidential === true ? alias(c) : clean(c.name), role: clean(c.role), industry: clean(c.industry), place: clean(c.place), start: c.start || "", end: c.end || "",
      projects: shownProjects.filter((p) => p.companyId === c.id).map(project) })),
    projects: shownProjects.filter((p) => !under.has(p.companyId)).map(project),
    skills: chosen(s.skills, [...skills].sort((a, b) => a.name.localeCompare(b.name))).map((k) => ({ name: clean(k.name), level: k.level, icon: k.icon || iconFor(k.name) })),
    // the same rule as for a model: not a private entry, and not one whose company is confidential
    entries: picked.filter((e) => e && mayLeave(e, w)).map((e) => ({ date: e.date, text: clean(e.text), kind: e.kind, tags: e.tags || [], skills: (e.skills || []).map(clean).filter(Boolean),
      project: clean(e.projectId ? named.get(e.projectId) : e.project) || undefined })),
    publishedAt: new Date().toISOString(),
  };
}

/** Writes the copy anyone may read. */
async function copy(ctx, site) {
  const page = await build(ctx, site);
  await hold(ctx.db, ctx.sub, site.handle, { published: true, page, publishedAt: page.publishedAt });
  return page;
}
const takeDown = (ctx, handle) => hold(ctx.db, ctx.sub, handle, { published: false });

const answer = async (ctx, row, page) => { const site = siteWire(row); return { site, preview: page || await build(ctx, site) }; };

export async function siteRead(ctx) {
  return { ...(await answer(ctx, await get(ctx.db, ctx.sub, "SITE"))), themes: THEMES };
}

/** Ids that are not this person's are dropped, so a page can only ever name their own rows. */
async function own(ctx, sections) {
  const { db, sub } = ctx, w = await work(ctx), out = { ...sections };
  const keep = (part, ids) => (Array.isArray(part?.items) ? { ...part, items: part.items.filter((id) => ids.has(id)) } : part);
  if (out.experience) out.experience = keep(out.experience, new Set(w.companies.map((c) => c.id)));
  if (out.projects) out.projects = keep(out.projects, new Set(w.projects.map((p) => p.id)));
  if (Array.isArray(out.skills?.items)) out.skills = keep(out.skills, new Set((await all(db, sub, "SKILL#")).map((k) => k.id)));
  if (out.log) {
    const found = await Promise.all(out.log.items.map((id) => get(db, sub, `ENTRY#${id}`)));
    out.log = { ...out.log, items: out.log.items.filter((_, i) => found[i]) };
  }
  return out;
}

export async function siteWrite(ctx, body) {
  const { db, sub } = ctx, f = siteFields(body);
  const old = (await get(db, sub, "SITE")) || {}, was = old.handle || "";
  const next = { theme: f.theme };
  if (f.sections) next.sections = { ...siteWire(old).sections, ...(await own(ctx, f.sections)) };
  const moved = f.handle !== undefined && f.handle !== was;
  if (moved) {
    // the new handle is taken first: if someone holds it, nothing has changed yet
    if (f.handle) { try { await takeDown(ctx, f.handle); } catch (err) { if (taken(err)) throw new Refused(NOT_FREE); throw err; } }
    else { next.published = false; next.publishedAt = ""; }
    next.handle = f.handle;
  }
  const row = (await patch(db, sub, "SITE", Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)))) || {};
  if (moved && was) await free(db, sub, was);   // the old one is given up at once
  return answer(ctx, row, row.published === true && row.handle ? await copy(ctx, siteWire(row)) : null);
}

export async function sitePublish(ctx, body) {
  const { db, sub } = ctx;
  if (typeof body.published !== "boolean") throw new Refused("Published is yes or no.");
  const old = (await get(db, sub, "SITE")) || {};
  if (!old.handle) {
    if (body.published) throw new Refused("Choose a handle first.");
    return answer(ctx, old);
  }
  // the public row first: a page comes down before we say it is down, and goes up before we say it is up
  const page = body.published ? await copy(ctx, siteWire({ ...old, published: true })) : (await takeDown(ctx, old.handle), null);
  const row = await patch(db, sub, "SITE", { published: body.published, publishedAt: body.published ? page.publishedAt : "" });
  return answer(ctx, row, page);
}

/** Routes that change what a page is made from. An entry matters only when it is on the page. */
const FEEDS = new Set(["me", "entry", "entry-remove", "company", "company-remove", "project", "project-remove", "skill", "skill-remove", "resume-apply"]);
/**
 * After such a change by a published person, the copy is made again. Never throws. If it cannot be made,
 * the page is taken down: a page that may show what was just made private must not stay up.
 */
export async function refresh(ctx, route, body) {
  if (!FEEDS.has(route)) return;
  let site;
  try {
    const row = await get(ctx.db, ctx.sub, "SITE");
    if (row?.published !== true || !row.handle) return;
    site = siteWire(row);
    if ((route === "entry" || route === "entry-remove") && !(typeof body?.id === "string" && site.sections.log.items.includes(body.id))) return;
    ctx.work = undefined;   // companies and projects are read again: they may be what changed
    await copy(ctx, site);
  } catch (err) {
    console.error("site refresh error", err?.name || "error");
    if (!site) return;
    try { await takeDown(ctx, site.handle); await patch(ctx.db, ctx.sub, "SITE", { published: false, publishedAt: "" }); }
    catch (again) { console.error("site refresh error", again?.name || "error"); }
  }
}

/** For removing the account: the page comes down and the handle is free again. */
export async function siteForget({ db, sub }) {
  const row = await get(db, sub, "SITE");
  if (row?.handle && HANDLE.test(row.handle)) await free(db, sub, row.handle);
}

// ---- The public read: no person, no token ----
const NONE = "There is no page here.";
let minute = 0, reads = 0;
/** `table` is the function's own client (scope.publicTable): GetItem on HANDLE# rows and nothing else. */
export async function publicRead(table, query) {
  const handle = typeof query?.handle === "string" ? query.handle.trim().toLowerCase() : "";
  if (!HANDLE.test(handle) || RESERVED.has(handle)) throw new Refused(NONE, 400);
  const now = Math.floor(Date.now() / 60000);
  if (now !== minute) { minute = now; reads = 0; }
  if (++reads > LIMITS.publicPerMinute) throw new Refused("Too many readers just now. Try again in a minute.", 429);
  const row = (await table.send(new GetCommand({ TableName: TABLE, Key: handleKey(handle) }))).Item;
  if (row?.published !== true || !row.page || typeof row.page !== "object") throw new Refused(NONE, 400);
  return { page: row.page };
}
