// What the person lets Claude see and do: one row in their own space (sk CLAUDE), read on every call of
// the connector. Routes: GET and POST claude-settings, GET claude-preview (API.md, "The Claude connector").
//
//   areas    which parts Claude may use; a part that is off has no tools and no rows (gate.mjs)
//   write    may Claude add and change things
//   private  may private entries be read, with names replaced (off unless the person turns it on)
//   money    are amounts of money hidden too
//   hide     words to replace, each with its stand-in
//   names    the letters given to confidential companies and projects, so they never change
import { Refused, looksSecret, oneLine } from "../check.mjs";
import { get, patch, page, all, bump, today } from "../store.mjs";
import { limitFor, needsMore, planFor } from "../plan-gate.mjs";
import { redactor, freeName, HIDE_KINDS } from "../redact.mjs";

export const AREAS = ["log", "projects", "learning", "jobs", "resumes"];
export const MAX = { hide: 100, word: 60, as: 40, callsPerDay: 200, preview: 5, previewScan: 50, given: 1000 };
const ROW = "CLAUDE";

export const settingsWire = (r) => ({
  areas: Object.fromEntries(AREAS.map((a) => [a, r?.areas?.[a] !== false])),
  write: r?.write !== false, private: r?.private === true, money: r?.money === true,
  hide: (r?.hide || []).map((h) => ({ word: h.word, as: h.as, kind: h.kind || "other" })),
});

/** The settings and the names to replace, read together. Letters given for the first time are written down. */
export async function readNames({ db, sub }) {
  const [row, companies, projects] = await Promise.all([get(db, sub, ROW), all(db, sub, "COMPANY#"), all(db, sub, "PROJECT#")]);
  const settings = settingsWire(row);
  let given = row?.names || {};
  if (Object.keys(given).length > MAX.given) {   // only then: letters of what is long gone are let go
    const here = new Set([...companies, ...projects].map((x) => x.id));
    given = Object.fromEntries(Object.entries(given).filter(([id]) => here.has(id)));
  }
  const names = redactor({ companies, projects, hide: settings.hide, given, money: settings.money });
  if (names.changed) await patch(db, sub, ROW, { names: names.given }, { touch: false });
  return { settings, names, row };
}

/** One more call today, and when the last one was (to about five minutes). Nothing about what was asked. */
export async function used(ctx, row) {
  const { db, sub } = ctx, max = Math.min(MAX.callsPerDay, await limitFor(ctx, "claudeCalls", MAX.callsPerDay));
  if (max < MAX.callsPerDay) { if (!(await bump(db, sub, "claude", max))) throw needsMore("claudeCalls", (await planFor(ctx)).plan); }
  else if (!(await bump(db, sub, "claude", MAX.callsPerDay))) throw new Refused(`That is ${MAX.callsPerDay} requests from Claude and other connected apps today, which is the limit. Try again tomorrow.`, 429);
  if (!row?.usedAt || Date.now() - Date.parse(row.usedAt) > 5 * 60 * 1000) await patch(db, sub, ROW, { usedAt: new Date().toISOString() }, { touch: false });
}

export async function settingsRead(ctx) {
  const [{ settings, names, row }, counter] = await Promise.all([readNames(ctx), get(ctx.db, ctx.sub, `COUNT#${today()}`)]);
  return { settings, confidential: names.names.filter((n) => n.id).map((n) => ({ kind: n.kind, name: n.name, as: n.as })),
    usage: { lastUsed: row?.usedAt || "", today: counter?.claude || 0, perDay: Math.min(MAX.callsPerDay, await limitFor(ctx, "claudeCalls", MAX.callsPerDay)) } };
}

const yesNo = (v, what) => { if (typeof v !== "boolean") throw new Refused(`${what} is on or off.`); return v; };
function hideList(v) {
  if (!Array.isArray(v) || v.length > MAX.hide) throw new Refused(`The list of words: up to ${MAX.hide}.`);
  const out = [], words = new Set(), names = new Set();
  const rows = v.map((h) => {
    if (!h || typeof h !== "object" || Array.isArray(h)) throw new Refused("Each line of the list is a word and its stand-in.");
    const word = oneLine(h.word ?? "", MAX.word, "A word to hide"), as = oneLine(h.as ?? "", MAX.as, "A stand-in");
    if (h.kind !== undefined && !HIDE_KINDS.includes(h.kind)) throw new Refused("Unknown kind of word.");
    if ([...word].length < 2) throw new Refused("A word to hide needs at least two characters.");
    if (/\[[^\]]*hidden\]/i.test(as)) throw new Refused("That stand-in is one of ours. Pick another.");
    if (looksSecret(`${word}\n${as}`)) throw new Refused("This looks like it holds a key or a password. Take it out and save again.");
    if (words.has(word.toLowerCase())) throw new Refused("The same word is on the list twice.");
    words.add(word.toLowerCase());
    if (as && names.has(as.toLowerCase())) throw new Refused(`Two words share the stand-in "${as}". Give each its own, so what Claude writes back lands right.`);
    if (as) names.add(as.toLowerCase());
    return { word, as, kind: h.kind || "other" };
  });
  for (const h of rows) {
    if (h.as && words.has(h.as.toLowerCase())) throw new Refused(`"${h.as}" is a word you hide, so it cannot be a stand-in.`);
    const holds = (x) => [...words].some((w) => x.toLowerCase().includes(w)), taken = (x) => names.has(x.toLowerCase()) || holds(x);
    const as = h.as || freeName(["client", "person", "project"].includes(h.kind) && !holds(freeName(h.kind, () => false)) ? h.kind : "other", taken);
    names.add(as.toLowerCase());
    out.push({ ...h, as });
  }
  // a stand-in that holds one of the hidden words would give it away
  const test = redactor({ hide: out });
  for (const h of out) if (test.names.find((n) => n.name === h.word.normalize("NFC"))?.as !== h.as.normalize("NFC")) throw new Refused(`The stand-in "${h.as}" holds a word you hide. Pick another.`);
  return out;
}

export async function settingsWrite(ctx, body) {
  const { db, sub } = ctx, out = {};
  if (body.areas !== undefined) {
    if (!body.areas || typeof body.areas !== "object" || Array.isArray(body.areas) || Object.keys(body.areas).some((a) => !AREAS.includes(a))) throw new Refused("Unknown part.");
    const now = settingsWire(await get(db, sub, ROW)).areas;
    out.areas = { ...now, ...Object.fromEntries(Object.entries(body.areas).map(([a, on]) => [a, yesNo(on, "Each part")])) };
  }
  for (const [k, what] of [["write", "Adding and changing"], ["private", "Personal entries"], ["money", "Hiding amounts"]]) if (body[k] !== undefined) out[k] = yesNo(body[k], what);
  if (body.hide !== undefined) out.hide = hideList(body.hide);
  if (!Object.keys(out).length) throw new Refused("Nothing to save.", 400);
  await patch(db, sub, ROW, out);
  return settingsRead(ctx);
}

/**
 * A few of the person's own entries, as they are and as Claude gets them: the same code as the connector's
 * answers. Those that show something come first: one left out, those with a name replaced, then the newest.
 */
export async function previewRead(ctx) {
  const { settings, names } = await readNames(ctx);
  const { items } = await page(ctx.db, ctx.sub, "ENTRY#", { limit: MAX.previewScan });
  const projects = new Map((await all(ctx.db, ctx.sub, "PROJECT#")).map((p) => [p.id, p.name]));
  const rows = items.map((e) => {
    const own = [e.text, projects.get(e.projectId) || e.project || "", ...(e.tags || [])], seen = own.map(names.mask);
    const out = !settings.areas.log || (e.private === true && !settings.private);
    return { id: e.id, date: e.date, private: e.private === true, leftOut: out, changed: own.some((t, i) => t !== seen[i]),
      own: { text: own[0], project: own[1], tags: own.slice(2) }, seen: out ? null : { text: seen[0], project: seen[1], tags: seen.slice(2) } };
  });
  const pick = [...rows.filter((r) => r.leftOut).slice(0, 1), ...rows.filter((r) => r.changed && !r.leftOut).slice(0, 3), ...rows].filter((r, i, l) => l.indexOf(r) === i).slice(0, MAX.preview);
  return { entries: pick.sort((a, b) => (a.id < b.id ? 1 : -1)) };
}

/** For the export: the settings, without the bookkeeping. */
export const settingsExport = (row) => (row ? settingsWire(row) : null);
