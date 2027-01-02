// One search over everything a person wrote: entries of the log, projects, and the resumes used last. It is what a connected
// assistant asks (mcp/find.mjs), so that one call finds what ten would: the right lines, and nothing else.
//
// Entries carry their own embedding (log.mjs). A project or a resume changes often and in parts, so those are cut into short pieces and each
// piece is known by the hash of its words: its embedding is a small row of its own, MEMO#<hash>, with no word in it. Nothing has to tell this
// file that a resume was saved: a changed piece has another hash, so the next search makes its embedding, and the row of the old one is dropped.
//
// What a model may get is the same as everywhere: nothing Personal, nothing of a confidential company, and its name nowhere. The top of a
// resume (name, address, phone) is never a piece. Without embeddings (a self-hosted copy, a model that rests) words alone decide.
import { createHash } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused, kindNow } from "./check.mjs";
import { all, bump, del, put } from "./store.mjs";
import { cosine, unpack, wordScore } from "./embed.mjs";
import { mayLeave, wire, work } from "./log.mjs";
import { resultLine } from "./results.mjs";

const ROW = "MEMO#";
const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 20);
const line = (...parts) => parts.flat().filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()).join(". ");

// ---- Small numbers: one byte each, which is plenty to say what is alike and a quarter of the room ----
export function packSmall(v) {
  let most = 0;
  for (const x of v) most = Math.max(most, Math.abs(x));
  return Buffer.from(Int8Array.from(v, (x) => Math.round((x / (most || 1)) * 127)).buffer).toString("base64");
}
export function unpackSmall(text, size) {
  const bytes = typeof text === "string" ? Buffer.from(text, "base64") : Buffer.alloc(0);
  if (bytes.length !== size) return null;
  const v = Float32Array.from(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length));
  let sum = 0;
  for (const x of v) sum += x * x;
  const long = Math.sqrt(sum) || 1;
  return v.map((x) => x / long);
}

// ---- The pieces ----
/** A project in up to two pieces: what it is, and what came of it. */
export function projectPieces(p) {
  const at = { id: `project:${p.id}`, title: p.name, projectId: p.id, companyId: p.companyId || "", day: (p.end || p.start || "").slice(0, 7) };
  return [{ ...at, text: line(p.about, p.summary, p.problem, p.role, (p.tech || []).join(", ")) }, { ...at, text: line(p.outcome, p.highlights || [], (p.results || []).map(resultLine), p.learned) }].filter((x) => x.text);
}

/** How many of `n` today's allowance still has room for, counted in one go. */
async function room(ctx, what, n, max) { for (; n > 0; n = Math.floor(n / 2)) if (await bump(ctx.full?.db ?? ctx.db, ctx.sub, what, max, n)) return n; return 0; }
/** Asks for many embeddings at once, a few side by side, inside the day's allowance and the time there is. */
async function embedAll(ctx, texts, until) {
  const out = texts.map(() => null), may = await room(ctx, "embeds", texts.length, LIMITS.embedsPerDay);
  let next = 0, working = true;
  await Promise.all(Array.from({ length: Math.min(LIMITS.memoryAtOnce, may) }, async () => {
    while (working && next < may && Date.now() < until) {
      const i = next++;
      out[i] = await ctx.deps.embed(texts[i]);
      if (!out[i]) working = false;   // the model rests: do not ask for the others
    }
  }));
  return out;
}

/** The embedding of each piece that may have one, made where it is missing. Anything that goes wrong here only makes the search plainer. */
async function known(ctx, pieces, w, size) {
  const { db } = ctx.full ?? ctx, { sub } = ctx, have = new Map((await all(db, sub, ROW)).map((r) => [r.sk.slice(ROW.length), r.v])), todo = new Map(), now = new Set();
  const byName = new Map(w.companies.map((c) => [c.name.toLowerCase(), c.id]));   // a job typed by hand on a resume is that company's all the same
  for (const p of pieces) {
    if (p.plain || !mayLeave({ ...p, companyId: p.companyId || byName.get(p.org?.toLowerCase()) }, w)) continue;
    const words = w.hide(`${p.title}\n${p.text}`).slice(0, LIMITS.memoryText);
    p.hash = hash(words); now.add(p.hash);
    if (!have.has(p.hash)) todo.set(p.hash, words);
  }
  const fresh = [...todo].slice(0, todo.size ? await room(ctx, "memos", Math.min(todo.size, LIMITS.memoryPerDay), LIMITS.memoryPerDay) : 0);
  const made = await embedAll(ctx, fresh.map(([, words]) => words), Date.now() + LIMITS.memoryMs), saves = [];
  made.forEach((v, i) => { if (v) { const small = packSmall(v); have.set(fresh[i][0], small); saves.push(put(db, sub, ROW + fresh[i][0], { v: small })); } });
  // pieces of a part that is switched off for this tool are not seen here, so nothing is dropped unless everything is on
  if (!ctx.settings || Object.values(ctx.settings.areas).every(Boolean)) for (const h of have.keys()) if (!now.has(h)) saves.push(del(db, sub, ROW + h));
  for (const r of await Promise.allSettled(saves)) if (r.status === "rejected") { console.error("memory error", r.reason?.name || "error"); break; }
  for (const p of pieces) p.vector = p.hash ? unpackSmall(have.get(p.hash), size) : null;
}

/**
 * The best matches for each of several questions, asked together: the log is read once, and each question is one embedding.
 * `ctx.db` is the table as the caller may see it, so what is switched off or Personal is not there to be found.
 * `more` are further pieces ({ id, title, text, day }), such as the lines of a resume. Answers { mode, found: [[match, ...], ...] }, where a
 * match is { id, entry? , title?, text, day, score }.
 */
export async function recall(ctx, questions, { each = 5, more = [], kinds } = {}) {
  if (!(await bump(ctx.db, ctx.sub, "searches", LIMITS.searchesPerDay))) throw new Refused(`That is ${LIMITS.searchesPerDay} searches today, which is the limit. Search again tomorrow.`, 429);
  const [rows, w] = await Promise.all([all(ctx.db, ctx.sub, "ENTRY#", LIMITS.searchScan), work(ctx)]), named = new Map(w.projects.map((p) => [p.id, p.name]));
  // what may leave is decided from all of the person's companies, also when a tool may not see them
  const real = ctx.full ? await work(ctx.full) : w;
  const pieces = [...w.projects.flatMap(projectPieces), ...more].slice(0, LIMITS.memoryPieces);
  // one or two words ("SQL", "go-to-market") are found by the words themselves: only a sentence is worth asking the model about
  const asked = questions.map(() => null), deep = questions.map((q, i) => i).filter((i) => questions.length === 1 || questions[i].trim().split(/\s+/).length > 2);
  if (deep.length && (pieces.length || rows.some((r) => r.vec))) (await embedAll(ctx, deep.map((i) => real.hide(questions[i])), Date.now() + LIMITS.memoryMs)).forEach((v, n) => { asked[deep[n]] = v; });
  const meaning = asked.find(Boolean);
  if (meaning) await known(ctx, pieces, real, meaning.length); else for (const p of pieces) p.vector = null;
  const list = [
    ...rows.map((r) => ({ id: `entry:${r.id}`, entry: wire(r), day: r.date, vector: meaning && mayLeave(r, real) ? unpack(r.vec) : null,
      words: [r.text, (r.tags || []).join(" "), r.project, named.get(r.projectId), (r.skills || []).join(" "), kindNow(r.kind)].filter(Boolean).join("\n") })),
    ...pieces.map((p) => ({ id: p.id, title: p.title, text: p.text, day: p.day || "", vector: p.vector, words: `${p.title}\n${p.text}` })),
  ].filter((x) => !kinds || kinds.includes(x.id.split(":")[0]));
  return { mode: meaning ? "meaning" : "words", w, found: questions.map((q, n) => {
    const best = new Map();
    for (const x of list) {
      const words = wordScore(q, x.words), alike = asked[n] && x.vector ? Math.max(0, cosine(asked[n], x.vector)) : 0;
      if (!words && alike < LIMITS.searchMinCosine) continue;
      const score = Math.round((x.vector && asked[n] ? 0.7 * alike + 0.3 * words : asked[n] ? 0.75 * words : words) * 1000) / 1000;
      if (!(best.get(x.id)?.score >= score)) best.set(x.id, { id: x.id, entry: x.entry, title: x.title, text: x.entry ? x.entry.text : x.text, day: x.day, score });   // a thing found by two of its pieces is one match
    }
    return [...best.values()].sort((a, b) => b.score - a.score || (a.day < b.day ? 1 : -1)).slice(0, each);
  }) };
}
