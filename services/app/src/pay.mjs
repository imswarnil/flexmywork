// What a person is paid, what they want next, and the offers they hold. More private than anything else here: only the person
// reads it, on the Pay page and in their own export. It never goes to a public page, a resume, a chat, a tool that connects
// (mcp/gate.mjs names no PAY row, so none can be read), a model or a log, and no count of ours is made from it.
//   PAY#<id>        what they were paid from a day on   PAYNEXT   the next package, and figures they found themselves
//   PAYJOB#<job>    an offer for a saved job
// What a role is paid elsewhere is not here: the app carries published figures (packages/shared/pay-data.json) and compares on the device.
import { helpedIn } from "./propose.mjs";
import { LIMITS } from "./limits.mjs";
import { Refused, payFields, payNextFields, payOfferFields } from "./check.mjs";
import { get, put, patch, del, all } from "./store.mjs";
import { kind } from "./work.mjs";
import { statedPay } from "./pay-text.mjs";

const PART = ["fixed", "bonus", "stock", "other"];
const parts = (r) => Object.fromEntries(PART.map((k) => [k, r[k] ?? null]));
const payWire = (r) => ({ id: r.id, since: r.since, role: r.role || "", company: r.company || "", country: r.country || "", region: r.region || "", city: r.city || "", currency: r.currency, per: r.per, ...parts(r),
  family: r.family || "", years: r.years || "", note: r.note || "", createdAt: r.createdAt, updatedAt: r.updatedAt });
const nextWire = (r) => ({ role: r?.role || "", country: r?.country || "", region: r?.region || "", family: r?.family || "", years: r?.years || "", currency: r?.currency || "", aim: r?.aim ?? null, low: r?.low ?? null, walk: r?.walk ?? null, found: r?.found || [] });
const offerWire = (r) => ({ currency: r.currency, per: r.per, ...parts(r), joining: r.joining ?? null, answerBy: r.answerBy || "", note: r.note || "" });

const pays = kind({ prefix: "PAY#", name: "pay", max: LIMITS.pays, fields: payFields, wire: payWire, sort: (a, b) => b.since.localeCompare(a.since) || (a.id < b.id ? 1 : -1) });

/** The whole page in one answer. A job is in it when it states pay, or is at the stage of an offer, or holds one. */
export async function payRead(ctx) {
  const { db, sub } = ctx;
  const [list, next, offers, jobs] = await Promise.all([pays.list(ctx), get(db, sub, "PAYNEXT"), all(db, sub, "PAYJOB#"), all(db, sub, "JOB#")]);
  const held = new Map(offers.map((o) => [o.sk.slice(7), o]));
  return { pays: list, next: nextWire(next), jobs: jobs.map((j) => ({ id: j.id, title: j.title, company: j.company || "", place: j.place || "", status: j.status || "saved", stated: statedPay(j.text), offer: held.has(j.id) ? offerWire(held.get(j.id)) : null }))
    .filter((j) => j.stated || j.offer || j.status === "offer"), jobsRead: jobs.filter((j) => j.text).length };
}
export const payWrite = async (ctx, body) => ({ pay: await pays.write(ctx, body) });
export const payRemove = async (ctx, body) => { await pays.remove(ctx, body); return {}; };
export async function payNext(ctx, body) {
  const f = payNextFields(body), was = await get(ctx.db, ctx.sub, "PAYNEXT"), now = { ...was, ...f };
  const line = [now.walk, now.low, now.aim].filter((n) => typeof n === "number");
  if (line.some((n, i) => i && n < line[i - 1])) throw new Refused("The amounts go up: where you walk away, what is enough, what you ask for.");
  return { next: nextWire(await patch(ctx.db, ctx.sub, "PAYNEXT", Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === null ? "" : v])))) };
}
/** An offer for a saved job. `remove: true` takes it off; removing the job does too (work.mjs). */
export async function payOffer(ctx, body) {
  const { db, sub } = ctx, { jobId, remove, ...f } = payOfferFields(body);
  if (remove) { await del(db, sub, `PAYJOB#${jobId}`); return { offer: null }; }
  if (!(await get(db, sub, `JOB#${jobId}`))) throw new Refused("That job is no longer here.", 400);
  const now = new Date().toISOString();
  await put(db, sub, `PAYJOB#${jobId}`, { ...f, updatedAt: now });
  return { offer: offerWire(f) };
}

// ---- Ask for it: what the log holds that is worth saying in the talk. Quotes with their day, chosen by rules, never written by us ----
const NUMBER = /\d/, RESULT = /\b(cut|reduc\w+|sav(ed|es|ing)|increas\w+|grew|grow\w*|improv\w+|faster|fewer|halved|doubled|launch\w*|shipped|delivered|won|led|mentor\w*|trained|hired|closed|prevented|fixed|migrat\w+|moved)\b/i;
export async function payPoints(ctx) {
  const { db, sub } = ctx;
  const [list, entries, projects, companies] = await Promise.all([pays.list(ctx), all(db, sub, "ENTRY#", LIMITS.searchScan), all(db, sub, "PROJECT#"), all(db, sub, "COMPANY#")]);
  const since = list[0]?.since || "", hidden = new Set(companies.filter((c) => c.confidential).map((c) => c.id));
  const day = (e) => (e.dateFrom ? "" : e.date), used = new Map();
  // Private entries stay private even here: what is on this list is meant to be said to somebody.
  const said = entries.filter((e) => e.private !== true && e.kind !== "learned" && (!since || day(e) >= since))
    .map((e) => ({ e, score: (NUMBER.test(e.text) ? 3 : 0) + (RESULT.test(e.text) ? 2 : 0) + (helpedIn(e) ? 1 : 0) })).filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score || day(b.e).localeCompare(day(a.e))).filter(({ e }) => { const k = e.projectId || e.project || e.id, n = used.get(k) || 0; used.set(k, n + 1); return n < 2; })
    .slice(0, LIMITS.payPoints).map(({ e }) => ({ kind: "entry", id: e.id, date: day(e), text: e.text.slice(0, LIMITS.evidenceLine), why: NUMBER.test(e.text) ? "It has a number" : helpedIn(e) ? "You helped someone" : "It says what changed" }));
  const outcomes = projects.filter((p) => p.outcome && (!since || !p.end || p.end >= since.slice(0, 7))).slice(0, LIMITS.payPoints)
    .map((p) => ({ kind: "project", id: p.id, date: p.end || "", text: p.outcome.slice(0, LIMITS.evidenceLine), why: hidden.has(p.companyId) ? "A result, at a company you keep confidential" : `The outcome of ${p.name}` }));
  return { since, entries: entries.filter((e) => !since || day(e) >= since).length, points: [...outcomes, ...said] };
}

/** Everything of it, for the person's own copy. */
export async function payAll(ctx) {
  const { db, sub } = ctx;
  const [list, next, offers] = await Promise.all([pays.list(ctx), get(db, sub, "PAYNEXT"), all(db, sub, "PAYJOB#")]);
  return { pays: list, next: nextWire(next), offers: offers.map((o) => ({ jobId: o.sk.slice(7), ...offerWire(o) })) };
}
