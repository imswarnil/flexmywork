// Job alerts: a role and a country the person wants to hear about. The same two job lists as a search by role (find.mjs) are asked again when
// they open the app, once a day at the most, and never by a timer. What fits is kept with the alert, with the day it was first seen, and what
// is new becomes a notification. Only the role and the country go to the lists. A posting's text is kept with it, shortened, because these
// lists do not let a server read their pages: the app gets it only as part of a saved job (`alert-save`).
import { LIMITS } from "./limits.mjs";
import { Refused, alertFields } from "./check.mjs";
import { ID, all, bump, count as countRows, get, patch } from "./store.mjs";
import { limitFor, room } from "./plan-gate.mjs";
import { idOf, jobWrite, kind } from "./work.mjs";
import { jobWire } from "./wires.mjs";
import { lookFor } from "./find.mjs";
import { self } from "./watch.mjs";
import { note } from "./notes.mjs";

const GONE = "That alert is no longer here.", HOUR = 3600000;
const found = ({ title, company, place, url, from, posted, score, matched, have, missing, firstSeen }) => ({ title, company, place: place || "", url, from, posted: posted || "", score, matched: matched || [], have: have || [], missing: missing || [], firstSeen });
export const alertWire = (r) => ({ id: r.id, titles: r.titles || [], country: r.country || "", findings: (r.findings || []).map(found), lastChecked: r.lastChecked || "", createdAt: r.createdAt, updatedAt: r.updatedAt });

const alerts = kind({ prefix: "ALERT#", name: "alert", max: LIMITS.alerts, fields: alertFields, wire: alertWire,
  async before(ctx, f, id) {
    if (!id) return room(ctx, "alerts", await countRows(ctx.db, ctx.sub, "ALERT#"));
    const old = await get(ctx.db, ctx.sub, `ALERT#${id}`);
    // other wishes: what was kept says nothing about these
    if (old && ["titles", "country"].some((k) => f[k] !== undefined && JSON.stringify(f[k]) !== JSON.stringify(old[k] ?? (k === "country" ? "" : [])))) Object.assign(f, { findings: [], lastChecked: "", triedAt: "" });
  } });

export const alertsRead = async (ctx) => ({ alerts: await alerts.list(ctx), most: await limitFor(ctx, "alerts", LIMITS.alerts) });
export const alertRemove = async (ctx, body) => { await alerts.remove(ctx, body); return {}; };

/** Asks the lists for one alert and keeps what fits. Answers the row and what was not there before; null when no list answered. */
async function look(ctx, row, me) {
  const { db, sub } = ctx, sk = `ALERT#${row.id}`, now = new Date().toISOString(), day = now.slice(0, 10);
  if (!(await bump(db, sub, "alerts", LIMITS.alertLooksPerDay))) return null;
  const out = await lookFor(ctx, me, row.titles, row.country || "", LIMITS.watchMatch).catch((err) => { if (!(err instanceof Refused)) throw err; return null; });
  if (!out) { await patch(db, sub, sk, { triedAt: now }, { mustExist: true, touch: false }); return null; }
  const before = new Map((row.findings || []).map((f) => [f.url, f]));
  const fits = out.jobs.slice(0, LIMITS.alertFindings).map(({ text, ...j }) => ({ ...j, text: text.slice(0, LIMITS.alertText), firstSeen: before.get(j.url)?.firstSeen || day }));
  // a list that did not answer says nothing about the openings it gave last time: they stay
  const quiet = out.read.filter((s) => !s.ok).map((s) => s.name), kept = (row.findings || []).filter((f) => quiet.includes(f.from) && !fits.some((x) => x.url === f.url));
  const saved = await patch(db, sub, sk, { findings: [...fits, ...kept].slice(0, LIMITS.alertFindings), lastChecked: now }, { mustExist: true, touch: false });
  return saved && { row: saved, fresh: row.lastChecked ? fits.filter((f) => !before.has(f.url)) : [] };
}

/** Adds an alert or changes one, and looks at once when what it asks for is new. It is kept also when no list answers. */
export async function alertWrite(ctx, body) {
  const alert = await alerts.write(ctx, body);
  if (alert.lastChecked) return { alert };
  const out = await look(ctx, await get(ctx.db, ctx.sub, `ALERT#${alert.id}`), await self(ctx));
  return { alert: out ? alertWire(out.row) : alert };
}

/** Called when the app is opened. It never refuses: what could not be asked is left for the next time. */
export async function alertRefresh(ctx) {
  const { db, sub } = ctx, now = Date.now(), before = (hours) => new Date(now - hours * HOUR).toISOString();
  const due = (await all(db, sub, "ALERT#")).filter((r) => (r.lastChecked || "") < before(LIMITS.alertEveryHours) && (r.triedAt || "") < before(3))
    .sort((a, b) => (a.lastChecked || "").localeCompare(b.lastChecked || "")).slice(0, LIMITS.alertsAtOnce);
  if (!due.length) return { read: 0, fresh: 0 };
  const me = await self(ctx), outs = await Promise.all(due.map((row) => look(ctx, row, me)));
  let read = 0, fresh = 0;
  for (const out of outs.filter(Boolean)) {
    read += 1; fresh += out.fresh.length;
    if (out.fresh.length) await note(ctx, { kind: "match", title: `${out.fresh.length} new ${out.fresh.length === 1 ? "opening" : "openings"} for ${out.row.titles.join(", ")}`.slice(0, 160), body: out.fresh.slice(0, 3).map((f) => `${f.title}, ${f.company}`).join("; "), screen: "discover", ref: out.row.id });
  }
  return { read, fresh };
}

/** Saves one opening of an alert as a job, with the text that was kept of its posting. One that is saved already is answered as it is. */
export async function alertSave(ctx, body) {
  const { db, sub } = ctx, id = idOf(body, GONE), row = await get(db, sub, `ALERT#${id}`);
  const f = (row?.findings || []).find((x) => x.url === body.url);
  if (!f) throw new Refused(row ? "That opening is no longer in this alert." : GONE, 400);
  const had = (await all(db, sub, "JOB#")).find((j) => j.url === f.url);
  if (had && ID.test(had.id)) return { job: jobWire(had, true) };
  return jobWrite(ctx, { title: f.title, company: f.company, place: f.place || "", url: f.url, ...(f.text ? { text: f.text } : {}) });
}
