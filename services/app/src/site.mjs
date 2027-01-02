// The website: one public page per person, at flexmywork.com/<a handle they choose>, holding only what they chose.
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
//   - Once it is public, the app's editor saves a DRAFT (`draft: true`): the row's own fields are then what the
//     person is working on, and `live` holds the choices the public page was made from, until they publish again.
//     `refresh` always works from what is public, so the rule above holds with a draft waiting too.
//   - Beside the page the same row holds what the chat on it may say (`chat`): the prepared answers and which
//     sections may be quoted. sitechat.mjs answers strangers from this one row and nothing else.
//   - Pictures and the resume are copies too, in their own public bucket (sitemedia.mjs), only the ones picked.
// What is never on a page: a private entry, an entry of a confidential company, the name of a confidential
// company or of its projects, its pictures or links, an email address, an id.
import { writerOn } from "./model.mjs";
import { GetCommand, PutCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { limitFor } from "./plan-gate.mjs";
import { LIMITS } from "./limits.mjs";
import { Refused, siteFields, THEMES, SITE_FONTS, SITE_ACCENTS, SITE_ORDER, RESERVED, NOT_FREE, kindNow } from "./check.mjs";
import { TABLE, HANDLE, handleKey, mediaBucket } from "./scope.mjs";
import { USES, suggest } from "./siteask.mjs";
import { checkDesign, STYLES } from "./sitefile.mjs";
import { wanted, settle, clear } from "./sitemedia.mjs";
import { readyFile, urlOf } from "./files.mjs";
import { projectWire } from "./wires.mjs";
import { get, patch, all, bump } from "./store.mjs";
import { work, mayLeave, dayOrSpan } from "./log.mjs";
import { iconFor } from "./icons.mjs";

const taken = (err) => err?.name === "ConditionalCheckFailedException";
const FRESH = (r) => ({ about: { show: true }, links: { show: true }, experience: { show: true, items: "all" }, projects: { show: true, items: "all" },
  skills: { show: true, items: "all" }, log: { show: false, items: [] },
  education: { show: false }, certificates: { show: false, items: [] }, contact: { show: true }, open: { show: false, looking: "" },
  // a page that was public before project pages existed keeps showing what it showed, until its person says otherwise
  cases: { show: r.published !== true }, photo: { show: false }, cover: { show: false, fileId: "" }, pictures: { show: false, items: [] }, resume: { show: false, fileId: "" } });
const one = (v, list) => (list.includes(v) ? v : list[0]);
/** The chat's settings. Off until the person switches it on. */
export const chatWire = (c = {}) => ({ ask: c.ask === true, write: c.write === true, words: c.words !== false, use: Array.isArray(c.use) ? c.use.filter((x) => USES.includes(x)) : [...USES], answers: Array.isArray(c.answers) ? c.answers : [] });
/** The rest of how it looks (sitefile.mjs). Read again by the same check, so a row never holds more than this version knows. */
function designOf(r) {
  if (!r.design) return {};
  const theme = one(r.theme, THEMES), { variation, ...rest } = r.design;   // a variation belongs to one theme: with another theme it falls away
  return checkDesign(STYLES[theme].includes(variation) ? r.design : rest, theme).design || {};
}
export const siteWire = (r = {}) => ({ handle: r.handle || "", published: r.published === true && !!r.handle, publishedAt: r.publishedAt || "", theme: one(r.theme, THEMES), font: one(r.font, SITE_FONTS), accent: one(r.accent, SITE_ACCENTS), design: designOf(r),
  order: [...new Set([...(r.order || []).filter((x) => SITE_ORDER.includes(x)), ...SITE_ORDER])], find: r.find === true,
  sections: { ...FRESH(r), ...(r.sections || {}) }, chat: chatWire(r.chat), updatedAt: r.updatedAt || "", changed: r.published === true && !!r.live });
/** Everything a person chooses about their page, apart from its address. */
const CHOICES = ["theme", "font", "accent", "design", "order", "find", "sections", "chat"];
const choicesOf = (row) => { const w = siteWire(row); return Object.fromEntries(CHOICES.map((k) => [k, w[k]])); };
/** The site as the public sees it: what was chosen when it was last published, while a draft waits beside it. */
const publicSite = (row) => siteWire({ ...row, ...(row.live || {}), live: undefined });
// the table gives a map back in any order, so two of them are compared with their names sorted
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const alike = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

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

const slugOf = (name) => name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "") || "project";
const given = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)));

/**
 * What is shown, in the end: what the person chose, less what the design hides. A section hidden by a site file is left
 * out of the public copy altogether, not only out of sight. A design can never show what the person switched off.
 */
function shownParts(site) {
  const s = { ...site.sections }, parts = site.design?.sections || {};
  for (const key of SITE_ORDER) if (parts[key]?.show === false) { s[key] = { ...s[key], show: false }; if (key === "education") s.certificates = { ...s.certificates, show: false }; }
  return s;
}

/** What the page is made from: the person's rows as they are now, and which of them are shown. */
async function gather(ctx, site) {
  const { db, sub } = ctx, s = shownParts(site);
  const [profile = {}, w, skills, picked, papers] = await Promise.all([get(db, sub, "PROFILE"), work(ctx), all(db, sub, "SKILL#"),
    Promise.all((s.log.show ? s.log.items : []).slice(0, LIMITS.siteEntries).map((id) => get(db, sub, `ENTRY#${id}`))),
    Promise.all((s.certificates.show ? s.certificates.items : []).slice(0, LIMITS.siteCertificates).map((id) => get(db, sub, `DOC#${id}`)))]);
  const byStart = [...w.companies].sort((a, b) => (b.start || "").localeCompare(a.start || "") || a.name.localeCompare(b.name));
  const companies = chosen(s.experience, byStart), projects = chosen(s.projects, [...w.projects].sort((a, b) => a.name.localeCompare(b.name)));
  const company = new Map(w.companies.map((c) => [c.id, c]));
  // a project of a confidential company never has a page of its own, nor a picture
  const cases = s.cases.show ? projects.filter((p) => company.get(p.companyId)?.confidential !== true) : [];
  return { profile, w, skills, picked, papers, companies, projects, company, cases };
}

/** The public page for these choices. `media` says where each picked picture is: file id -> address. */
export async function build(ctx, site, { media = new Map(), have, opens } = {}) {
  const s = shownParts(site), { profile, w, skills, picked, papers, companies: shownCompanies, projects: shownProjects, company, cases } = have || await gather(ctx, site);
  const { clean, web } = cleaner(w);
  const alias = (c) => c.alias || "a confidential company";
  const slugs = new Map(), used = new Set();
  for (const p of cases) { const base = slugOf(clean(p.name)); let slug = base; for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`; used.add(slug); slugs.set(p.id, slug); }
  if (opens) for (const [id, slug] of slugs) opens[slug] = id;
  const project = (row) => {
    const c = company.get(row.companyId), hidden = c?.confidential === true, p = projectWire(row);
    const base = { name: hidden ? `a project at ${alias(c)}` : clean(p.name), about: clean(p.about), tech: p.tech.map(clean).filter(Boolean), links: hidden ? [] : web(p.links) };
    if (!slugs.has(p.id)) return base;
    const images = p.images.filter((i) => media.has(i.fileId)).map((i) => ({ src: media.get(i.fileId), caption: clean(i.caption), ...given({ alt: clean(s.pictures.alts?.[i.fileId]) }) }));
    const names = base.links.map((url) => clean(p.linkList.find((l) => clean(l.url) === url)?.label));
    return { ...base, slug: slugs.get(p.id), ...given({ role: clean(p.role), summary: clean(p.summary), highlights: p.highlights.map(clean).filter(Boolean), outcome: clean(p.outcome), start: p.start, end: p.end, status: p.status,
      ...(s.cases.story === true ? { kind: p.kind, problem: clean(p.problem), ...told(p, clean, media), results: p.results.map((r) => given({ label: clean(r.label), value: clean(r.value), before: clean(r.before), after: clean(r.after), how: clean(r.how) })), learned: clean(p.learned) } : {}),   // only once its person says so
      teamSize: p.teamSize ?? undefined, linkNames: names.some(Boolean) ? names : undefined, cover: media.get(p.cover) || images[0]?.src, images }) };
  };
  const under = new Set(shownCompanies.map((c) => c.id));
  const named = new Map(w.projects.map((p) => [p.id, p.name]));
  return fit({
    handle: site.handle, theme: site.theme, font: site.font, accent: site.accent, order: site.order, find: site.find, ...(Object.keys(site.design).length ? { design: site.design } : {}),
    name: clean(profile.name), headline: clean(profile.headline), place: clean(profile.place),
    ...given({ photo: s.photo.show ? media.get(profile.avatar) : undefined, photoAlt: s.photo.show && media.has(profile.avatar) ? clean(s.photo.alt) : undefined,
      top: s.cover?.show ? media.get(s.cover.fileId) : undefined, topAlt: s.cover?.show && media.has(s.cover.fileId) ? clean(s.cover.alt) : undefined,
      resume: s.resume.show ? media.get(s.resume.fileId) : undefined }),
    ...(s.open.show ? { open: { looking: clean(s.open.looking) } } : {}),
    about: s.about.show ? clean(profile.about) : "",
    links: s.links.show ? web(profile.links) : [], contact: s.contact.show,
    experience: shownCompanies.map((c) => ({ company: c.confidential === true ? alias(c) : clean(c.name), role: clean(c.role), industry: clean(c.industry), place: clean(c.place), start: c.start || "", end: c.end || "",
      projects: shownProjects.filter((p) => p.companyId === c.id).map(project) })),
    projects: shownProjects.filter((p) => !under.has(p.companyId)).map(project),
    skills: chosen(s.skills, [...skills].sort((a, b) => a.name.localeCompare(b.name))).map((k) => ({ name: clean(k.name), level: k.level, icon: k.icon || iconFor(k.name) })),
    // the same rule as for a model: not a private entry, and not one whose company is confidential
    entries: picked.filter((e) => e && mayLeave(e, w)).map((e) => ({ date: dayOrSpan(e), text: clean(e.text), kind: kindNow(e.kind), tags: (e.tags || []).map(clean).filter(Boolean), skills: (e.skills || []).map(clean).filter(Boolean),
      project: clean(e.projectId ? named.get(e.projectId) : e.project) || undefined })),
    education: s.education.show ? (profile.education || []).map((e) => ({ school: clean(e.school), degree: clean(e.degree), start: e.start || "", end: e.end || "" })) : [],
    certificates: papers.filter((d) => d?.kind === "certificate").map((d) => ({ name: clean(d.name), date: d.date || "" })),
    publishedAt: new Date().toISOString(),
  });
}
/** What a project has, and beside each line the picture its person put there, "" for none. The pictures are left out when no line has one. */
function told(p, clean, media) {
  const all = p.featureList.map((f) => ({ text: clean(f.text), src: (f.fileId && media.get(f.fileId)) || "" })).filter((f) => f.text);
  return { features: all.map((f) => f.text), ...(all.some((f) => f.src) ? { featureShots: all.map((f) => f.src) } : {}) };
}
/** Every text goes through `clean`: confidential names are replaced, and an email address is taken out. */
function cleaner(w) {
  const clean = (text) => (typeof text === "string" ? w.hide(text).replace(EMAIL, "").replace(/[ \t]{2,}/g, " ").trim() : "");
  // a link on a public page is an http(s) address, or a bare one ("github.com/ada"): never mailto, tel, javascript or data
  const web = (links) => (links || []).filter((l) => typeof l === "string" && WEB.test(l.trim()) && !hasEmail(l)).map(clean).filter(Boolean);
  return { clean, web };
}
/** A row has a largest size. When a page would pass it, the longest texts of its last projects go first. */
function fit(page) {
  const list = [...page.experience.flatMap((j) => j.projects), ...page.projects], size = () => Buffer.byteLength(JSON.stringify(page));
  for (let i = list.length - 1; i >= 0 && size() > LIMITS.siteBytes; i--) for (const k of ["learned", "problem", "featureShots", "features", "results", "outcome", "highlights", "images", "summary"]) delete list[i][k];
  if (size() > LIMITS.siteBytes) throw new Refused("That is more than one page can hold. Take some projects off it.");
  return page;
}
/** What a stranger may be told, beside the page. Cleaned like the page. */
async function talkative(ctx, site) {
  const { clean } = cleaner(await work(ctx)), c = site.chat;
  const most = await limitFor(ctx, "siteQuestions");   // questions a month on their plan, for the side that cannot read a plan (sitechat.mjs)
  return { ask: c.ask, write: c.write, words: c.words, use: c.use, ...(most ? { most } : {}), answers: c.answers.map((a) => ({ q: clean(a.q), a: clean(a.a) })).filter((a) => a.q && a.a) };
}

/** Writes the copy anyone may read, and puts its pictures where anyone may see them. */
async function copy(ctx, site) {
  const have = await gather(ctx, site);
  const media = await settle(ctx, await get(ctx.db, ctx.sub, "SITE"), wanted(site, have.profile, have.cases));
  const opens = {}, page = await build(ctx, site, { media, have, opens });
  // `opens` says which project an address on the page is, so that visits are counted by project. It is never handed out
  await hold(ctx.db, ctx.sub, site.handle, { published: true, page, opens, chat: await talkative(ctx, site), publishedAt: page.publishedAt });
  return page;
}
const takeDown = (ctx, handle) => hold(ctx.db, ctx.sub, handle, { published: false });

/** The page as the person sees it before it is public: their own pictures by short-lived private addresses. */
async function preview(ctx, site) {
  const have = await gather(ctx, site), media = new Map();
  if (mediaBucket()) for (const [id, kind] of wanted(site, have.profile, have.cases)) { const url = await urlOf(ctx, await readyFile(ctx, id, kind)); if (url) media.set(id, url); }
  return build(ctx, site, { media, have });
}
/** `can` says what is switched on for everyone: the app offers only that. */
const can = () => ({ pictures: !!mediaBucket(), chat: !!process.env.SITECHAT_KEY, mail: process.env.SITECHAT_MAIL === "on", words: writerOn() });
const answer = async (ctx, row, page) => { const site = siteWire(row); return { site, preview: page || await preview(ctx, site), can: can(), ...(site.changed ? { live: choicesOf(publicSite(row)) } : {}) }; };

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
  if (out.certificates) {
    const found = await Promise.all(out.certificates.items.map((id) => get(db, sub, `DOC#${id}`)));
    out.certificates = { ...out.certificates, items: out.certificates.items.filter((_, i) => found[i]?.kind === "certificate") };
  }
  if (out.cover?.fileId && !(await readyFile(ctx, out.cover.fileId, "page-cover"))) throw new Refused("That picture is no longer here.");
  if (out.pictures) out.pictures = keep(out.pictures, new Set(w.projects.flatMap((p) => (p.images || []).map((i) => i.fileId))));
  if (out.resume?.fileId) {
    const file = await readyFile(ctx, out.resume.fileId, "document");
    if (file?.type !== "application/pdf") throw new Refused("The resume on your page is a PDF from your documents.");
  }
  return out;
}

/** The fields to write for what was sent, over the choices in `row`. */
function chosenFields(row, f, sections) {
  const next = { theme: f.theme, font: f.font, accent: f.accent, order: f.order, design: f.design, find: f.find, chat: f.chat && { ...chatWire(row.chat), ...f.chat } };
  if (sections) { const now = siteWire(row).sections; next.sections = { ...now, ...(typeof sections === "function" ? sections(now) : sections) }; }
  return Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined));
}
/** One project put on the page or taken off it, worked out for each version on its own, so that nothing else ticked in a draft goes public with it. */
async function oneProject(ctx, { id, on }) {
  const ids = (await work(ctx)).projects.map((p) => p.id);
  if (!ids.includes(id)) throw new Refused("That project is no longer here.", 400);
  return ({ projects: p }) => { const rest = (!p.show ? [] : p.items === "all" ? ids : p.items).filter((x) => x !== id); return { projects: { ...p, show: true, items: on ? [...rest, id] : rest } }; };
}
/**
 * Saves choices. With `draft: true` a page that is public stays as it is until it is published again. Without it,
 * what was sent goes on the public page at once, and nothing else of a waiting draft goes with it.
 */
export async function siteWrite(ctx, body) {
  const { db, sub } = ctx, f = siteFields(body), draft = body.draft === true;
  const old = (await get(db, sub, "SITE")) || {}, was = old.handle || "", up = old.published === true && !!was;
  const sections = f.project ? await oneProject(ctx, f.project) : f.sections && await own(ctx, f.sections), next = chosenFields(old, f, sections);
  if (up && (draft || old.live)) {
    const seen = draft ? choicesOf(publicSite(old)) : { ...choicesOf(publicSite(old)), ...chosenFields({ ...old, ...old.live }, f, sections) };
    next.live = alike(seen, choicesOf({ ...old, ...next, live: undefined })) ? "" : seen;   // changed back: nothing waits any more
  }
  const moved = f.handle !== undefined && f.handle !== was;
  if (moved) {
    // the new handle is taken first: if someone holds it, nothing has changed yet
    if (f.handle) { try { await takeDown(ctx, f.handle); } catch (err) { if (taken(err)) throw new Refused(NOT_FREE); throw err; } }
    else { next.published = false; next.publishedAt = ""; next.live = ""; }
    next.handle = f.handle;
  }
  const row = (await patch(db, sub, "SITE", next)) || {};
  if (moved && was) await free(db, sub, was);   // the old one is given up at once
  const again = row.published === true && !!row.handle && (!draft || moved);
  const page = again ? await copy(ctx, publicSite(row)) : null;
  return answer(ctx, row, row.live ? null : page);
}

export async function sitePublish(ctx, body) {
  const { db, sub } = ctx;
  if (typeof body.published !== "boolean") throw new Refused("Published is yes or no.");
  const old = (await get(db, sub, "SITE")) || {}, site = siteWire(old);
  if (!old.handle) {
    if (body.published) throw new Refused("Choose a handle first.");
    return answer(ctx, old);
  }
  // the public row first: a page comes down before we say it is down, and goes up before we say it is up
  const page = body.published ? await copy(ctx, { ...site, published: true }) : (await takeDown(ctx, old.handle), null);
  // what is shown is written down whole, so a later version of the app cannot add to a page by itself
  const row = await patch(db, sub, "SITE", { published: body.published, publishedAt: body.published ? page.publishedAt : "", sections: site.sections, live: "" });
  if (!body.published) await clear(ctx, row);
  return answer(ctx, row, page);
}

/** Addresses made from a person's name and work, for somebody who has none yet. */
function ideasFor(profile) {
  const plain = (v) => String(v || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const name = plain(profile?.name), first = name[0] || "", last = name.length > 1 ? name.at(-1) : "", trade = plain(profile?.headline).filter((w) => w.length > 3).slice(0, 3);
  return [...new Set([[first, last], [first + last], [last && first[0], last], [first, last, "work"], ...trade.map((w) => [first, w]), [first, "works"]].map((w) => w.filter(Boolean).join("-")))].filter((h) => HANDLE.test(h) && !RESERVED.has(h));
}
/**
 * Whether an address is free, before it is asked for. It says no more than trying to save it does: free or not, and never
 * who has it. The function looks at that one row by its exact key. `ideas`: up to three free ones, when there is no handle or it is taken.
 */
export async function handleRead(ctx, query) {
  if (!(await bump(ctx.db, ctx.sub, "handles", LIMITS.handleChecks))) throw new Refused("That is a lot of tries for one day. You can still save an address.", 429);
  const handle = typeof query?.handle === "string" ? query.handle.trim().toLowerCase().slice(0, 60) : "";
  const isFree = async (h) => { const row = (await ctx.own().send(new GetCommand({ TableName: TABLE, Key: handleKey(h) }))).Item; return !row || row.sub === ctx.sub; };
  const good = HANDLE.test(handle) && !RESERVED.has(handle), yes = good && await isFree(handle);
  if (yes) return { handle, free: true, ideas: [] };
  const some = ideasFor(await get(ctx.db, ctx.sub, "PROFILE")).filter((h) => h !== handle).slice(0, 6);
  const open = await Promise.all(some.map(isFree));
  return { handle, free: false, ideas: some.filter((_, i) => open[i]).slice(0, 3) };
}

/** Routes that change what a page is made from. An entry matters only when it is on the page. */
const FEEDS = new Set(["me", "entry", "entry-remove", "company", "company-remove", "project", "project-remove", "skill", "skill-remove", "resume-apply", "import-save", "import-undo", "doc", "doc-remove", "file-remove"]);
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
    site = publicSite(row);
    if ((route === "entry" || route === "entry-remove") && !(typeof body?.id === "string" && site.sections.log.items.includes(body.id))) return;
    ctx.work = undefined;   // companies and projects are read again: they may be what changed
    await copy(ctx, site);
  } catch (err) {
    console.error("site refresh error", err?.name || "error");
    if (!site) return;
    try { await takeDown(ctx, site.handle); await clear(ctx, await patch(ctx.db, ctx.sub, "SITE", { published: false, publishedAt: "", live: "" })); }
    catch (again) { console.error("site refresh error", again?.name || "error"); }
  }
}

/** For removing the account: the page comes down, its pictures go, and the handle is free again. False when a picture could not be removed. */
export async function siteForget(ctx) {
  const { db, sub } = ctx, row = await get(db, sub, "SITE");
  if (row?.handle && HANDLE.test(row.handle)) await free(db, sub, row.handle);
  return clear(ctx, row);
}

// ---- The public read: no person, no token ----
const NONE = "There is no page here.";
let minute = 0, reads = 0;
/** The one row a handle names, when its page is published. `table` is the function's own client (scope.publicTable). */
export async function publicRow(table, value, counts = true) {
  const handle = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!HANDLE.test(handle) || RESERVED.has(handle)) throw new Refused(NONE, 400);
  const now = Math.floor(Date.now() / 60000);
  if (now !== minute) { minute = now; reads = 0; }
  // a read of the page counts here. A page saying it was read does not: it must not take a reader's place
  if (counts && ++reads > LIMITS.publicPerMinute) throw new Refused("Too many readers just now. Try again in a minute.", 429);
  const row = (await table.send(new GetCommand({ TableName: TABLE, Key: handleKey(handle) }))).Item;
  if (row?.published !== true || !row.page || typeof row.page !== "object") throw new Refused(NONE, 400);
  return row;
}
/** What the page needs to know about its chat. The prepared answers stay here: only their questions are shown. Null while the chat is off. */
function chatFor(row) {
  const c = row.chat;
  if (!process.env.SITECHAT_KEY || !(c?.ask || c?.write)) return null;
  const site = process.env.TURNSTILE_SECRET ? process.env.TURNSTILE_SITE_KEY : "";
  return { ask: c.ask === true, write: c.write === true, suggest: c.ask ? suggest(row.page, c) : [], ...(site ? { captcha: site } : {}) };
}
/** A read is not a visit: robots read, and the edge keeps a page for a minute. The page itself says when somebody read it (`public-seen`). */
export async function publicRead(table, query) {
  const row = await publicRow(table, query?.handle);
  const chat = chatFor(row);
  return { page: row.page, ...(chat ? { chat } : {}) };
}
