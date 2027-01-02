// The work log: entries, the GIF search for them, and the log as memory (search and reindex).
import { LIMITS } from "./limits.mjs";
import { Refused, entryFields, searchFields, gifQuery, kindNow } from "./check.mjs";
import { ID, newId, skillId, put, patch, del, page, all, bump } from "./store.mjs";
import { pack, unpack, cosine, wordScore } from "./embed.mjs";
import { entriesChanged } from "./person.mjs";

const GONE = "That entry is no longer here.";
/** An entry as the app gets it: no keys, no vector, nothing about whose it is. */
export const wire = (r) => ({ id: r.id, date: r.date, text: r.text, kind: kindNow(r.kind), tags: r.tags || [], links: r.links || [], project: r.project, projectId: r.projectId,
  skills: r.skills || [], gif: r.gif, private: r.private === true, source: r.source, companyId: r.companyId, dateFrom: r.dateFrom, dateTo: r.dateTo, createdAt: r.createdAt, updatedAt: r.updatedAt });

/** When an entry was, in words that never claim a day that is not known: "2026-12-24", or "2019 to 2021" for a point read from a resume. */
export const dayOrSpan = (r) => (!r.dateFrom ? r.date : !r.dateTo ? `since ${r.dateFrom.slice(0, 4)}` : r.dateFrom.slice(0, 4) === r.dateTo.slice(0, 4) ? r.dateTo.slice(0, 4) : `${r.dateFrom.slice(0, 4)} to ${r.dateTo.slice(0, 4)}`);

// ---- Sensitive work (docs/architecture.md, "Companies, projects and sensitive work") ----
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * The person's companies and projects, read once per request, with what follows from them:
 * `secret` holds the ids of the confidential companies and of their projects, and `hide(text)` replaces
 * the name of each confidential company, and of its projects, with words that give nothing away.
 */
export function work(ctx) {
  return ctx.work ||= (async () => {
    const [companies, projects] = await Promise.all([all(ctx.db, ctx.sub, "COMPANY#"), all(ctx.db, ctx.sub, "PROJECT#")]);
    const swaps = [], secret = new Set();
    for (const c of companies.filter((x) => x.confidential === true)) {
      const alias = c.alias || "a confidential company";
      secret.add(c.id);   // an entry read from a resume names its company itself
      swaps.push([c.name, alias]);
      for (const p of projects.filter((x) => x.companyId === c.id)) { secret.add(p.id); swaps.push([p.name, `a project at ${alias}`]); }
    }
    const res = swaps.filter(([name]) => name && name.length > 1).sort((a, b) => b[0].length - a[0].length)
      .map(([name, to]) => [new RegExp(`(?<![\\p{L}\\p{N}])${literal(name)}(?![\\p{L}\\p{N}])`, "giu"), to]);
    const hide = (text) => (typeof text === "string" ? res.reduce((t, [re, to]) => t.replace(re, () => to), text) : text);
    return { companies, projects, secret, hide };
  })();
}
/** May this entry's text be sent to a model? Not if it is private, and not if its company is confidential. */
export const mayLeave = (row, w) => row.private !== true && !(row.projectId && w.secret.has(row.projectId)) && !(row.companyId && w.secret.has(row.companyId));
const forModel = (row, w) => w.hide([row.text, (row.tags || []).join(" "), row.project].filter(Boolean).join("\n"));

/**
 * Makes or clears the embedding of a saved entry. Called after the save and never in its way: whatever
 * goes wrong here, the entry is already saved, and still marked `embed: "todo"` for reindex to fill.
 */
async function index(ctx, row) {
  try {
    const { db, sub } = ctx, sk = `ENTRY#${row.id}`, w = await work(ctx);
    if (!mayLeave(row, w)) {
      if (row.vec || row.embed) await patch(db, sub, sk, { vec: "", embed: "" }, { mustExist: true, touch: false });
      return;
    }
    if (row.vec) return;
    if (!(await bump(db, sub, "embeds", LIMITS.embedsPerDay))) return;
    const vector = await ctx.deps.embed(forModel(row, w));
    if (vector) await patch(db, sub, sk, { vec: pack(vector), embed: "" }, { mustExist: true, touch: false });
  } catch (err) {
    console.error("index error", err?.name || "error");
  }
}

/**
 * The skills named on an entry, tied to the person's skills list: a name already there is written as the
 * list has it, and a new one is added to the list (while there is room; past that it stays on the entry).
 */
export async function linkSkills({ db, sub }, names, { learning = false } = {}) {
  const have = new Map((await all(db, sub, "SKILL#")).map((s) => [s.id, s.name]));
  const now = new Date().toISOString(), out = [];
  for (const name of names) {
    const id = skillId(name);
    if (!have.has(id) && have.size < LIMITS.skills) {
      await put(db, sub, `SKILL#${id}`, { id, name, wantToLearn: learning, createdAt: now, updatedAt: now });
      have.set(id, name);
    }
    out.push(have.get(id) || name);
  }
  return out;
}

export async function entriesRead(ctx, { before, limit = LIMITS.page } = {}) {
  if (before !== undefined && (typeof before !== "string" || !ID.test(before))) throw new Refused("Invalid request.", 400);
  const { items, more } = await page(ctx.db, ctx.sub, "ENTRY#", { limit, before: before ? `ENTRY#${before}` : undefined });   // the key is this person's, whatever id was sent
  return { entries: items.map(wire), next: more && items.length ? items.at(-1).id : null };
}

/** `source` is set by the caller (the app, or the Claude connector), never by the request. */
export async function entryWrite(ctx, body, source = "app") {
  const { db, sub } = ctx, now = new Date().toISOString();
  const create = body.id === undefined;
  if (!create && (typeof body.id !== "string" || !ID.test(body.id))) throw new Refused(GONE, 400);
  const f = entryFields(body, { create });
  if (f.projectId && !(await work(ctx)).projects.some((p) => p.id === f.projectId)) throw new Refused("That project is no longer here.");
  if (f.projectId) f.companyId = "";   // the project says which company it is
  else if (f.companyId && !(await work(ctx)).companies.some((c) => c.id === f.companyId)) throw new Refused("That company is no longer here.");
  let row;
  if (create) {
    // New entries per person per day, counted in a row that deletes itself.
    if (!(await bump(db, sub, "n", LIMITS.entriesPerDay))) throw new Refused(`That is ${LIMITS.entriesPerDay} entries today, which is the limit. Write the next one tomorrow.`);
    if (f.skills?.length) f.skills = await linkSkills(ctx, f.skills);
    const id = newId(now);
    row = { id, date: f.date || now.slice(0, 10), text: f.text, kind: f.kind || "worked", helped: f.helped, tags: f.tags || [], links: f.links || [], project: f.project || undefined,
      projectId: f.projectId || undefined, companyId: f.companyId || undefined, skills: f.skills || [], gif: f.gif || undefined, private: f.private === true, source, createdAt: now, updatedAt: now,
      embed: f.private === true ? undefined : "todo" };
    await put(db, sub, `ENTRY#${id}`, row, { fresh: true });
    await entriesChanged(ctx, 1);
  } else {
    if (f.date !== undefined) { f.dateFrom = ""; f.dateTo = ""; }   // the person gave a real day: the rough time of a resume goes
    // what the embedding is made from changed: the old one goes, and a new one is made below
    if (f.skills?.length) f.skills = await linkSkills(ctx, f.skills);
    const stale = ["text", "tags", "project", "projectId", "companyId", "private"].some((k) => f[k] !== undefined);
    row = await patch(db, sub, `ENTRY#${body.id}`, stale ? { ...f, vec: "", embed: "todo" } : f, { mustExist: true });
    if (!row) throw new Refused(GONE, 400);
  }
  if (row.embed) await index(ctx, row);
  return { entry: wire(row) };
}

// Removing twice is fine: the entry is gone either way.
export async function entryRemove(ctx, body) {
  if (typeof body.id !== "string" || !ID.test(body.id)) throw new Refused(GONE, 400);
  if (await del(ctx.db, ctx.sub, `ENTRY#${body.id}`)) await entriesChanged(ctx, -1);
  return {};
}

export async function gifs(ctx, body) {
  const key = process.env.GIPHY_KEY;
  if (!key) throw new Refused("GIF search is not switched on yet.");
  const q = gifQuery(body);
  if (!(await bump(ctx.db, ctx.sub, "gifs", LIMITS.gifsPerDay))) throw new Refused(`That is ${LIMITS.gifsPerDay} GIF searches today, which is the limit: our GIPHY key is a small free one. Search again tomorrow.`, 429);
  try { return { gifs: await ctx.deps.gifSearch(key, q) }; }
  catch (err) {
    console.error("gif error", err?.name || "error");
    throw new Refused("GIF search is resting. Try again in a while.");
  }
}

/**
 * Every entry that matches, best first. With `assistant` (the Claude connector) private entries are left
 * out here, where entries are read, so no caller can skip it. `projectName` is the connector's way to name a project.
 */
export async function find(ctx, f, { assistant = false, projectName } = {}) {
  const { db, sub } = ctx;
  if (!(await bump(db, sub, "searches", LIMITS.searchesPerDay))) throw new Refused(`That is ${LIMITS.searchesPerDay} searches today, which is the limit. Search again tomorrow.`, 429);
  const [rows, w] = await Promise.all([all(db, sub, "ENTRY#", LIMITS.searchScan), work(ctx)]);
  const named = new Map(w.projects.map((p) => [p.id, p.name]));
  const list = rows.filter((r) => (!assistant || r.private !== true) && (!f.kind || kindNow(r.kind) === f.kind) && (!f.tag || (r.tags || []).includes(f.tag))
    && (!f.projectId || r.projectId === f.projectId) && (!projectName || (r.project || "").toLowerCase() === projectName.toLowerCase())
    && (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to));
  if (!f.q) return { mode: "words", results: list.map((r) => ({ entry: wire(r), score: 0 })), w };

  // the question as a vector, when there is anything to compare it with and today's allowance is not spent
  const asked = list.some((r) => r.vec) && (await bump(db, sub, "embeds", LIMITS.embedsPerDay)) ? await ctx.deps.embed(w.hide(f.q)) : null;
  const results = [];
  for (const r of list) {
    const words = wordScore(f.q, [r.text, (r.tags || []).join(" "), r.project, named.get(r.projectId), (r.skills || []).join(" "), kindNow(r.kind)].filter(Boolean).join("\n"));
    const vector = asked && mayLeave(r, w) ? unpack(r.vec) : null;
    const alike = vector ? Math.max(0, cosine(asked, vector)) : 0;
    if (!words && alike < LIMITS.searchMinCosine) continue;
    results.push({ entry: wire(r), score: Math.round((vector ? 0.7 * alike + 0.3 * words : asked ? 0.75 * words : words) * 1000) / 1000 });
  }
  results.sort((a, b) => b.score - a.score || (a.entry.id < b.entry.id ? 1 : -1));
  return { mode: asked ? "meaning" : "words", results, w };
}

/** The best-matching entries, up to the number asked for. */
export async function search(ctx, body, opts) {
  const f = searchFields(body), { mode, results } = await find(ctx, f, opts);
  return { mode, results: results.slice(0, f.limit) };
}

/** Fills embeddings that are missing, and clears those that should not be there. A little at a time. */
export async function reindex(ctx) {
  const { db, sub } = ctx;
  const [rows, w] = await Promise.all([all(db, sub, "ENTRY#", LIMITS.searchScan), work(ctx)]);
  const until = Date.now() + LIMITS.reindexMs;
  let filled = 0, cleared = 0, left = 0, working = true;
  for (const r of rows) {
    const sk = `ENTRY#${r.id}`;
    if (!mayLeave(r, w)) {
      if (r.vec || r.embed) { await patch(db, sub, sk, { vec: "", embed: "" }, { mustExist: true, touch: false }); cleared += 1; }
      continue;
    }
    if (r.vec) continue;
    const room = filled < LIMITS.reindex && Date.now() < until;
    const vector = working && room && (await bump(db, sub, "embeds", LIMITS.embedsPerDay)) ? await ctx.deps.embed(forModel(r, w)) : null;
    if (!vector) { left += 1; if (room) working = false; continue; }   // the model is off, or today's allowance is spent: stop asking
    await patch(db, sub, sk, { vec: pack(vector), embed: "" }, { mustExist: true, touch: false });
    filled += 1;
  }
  return { filled, cleared, left };
}
