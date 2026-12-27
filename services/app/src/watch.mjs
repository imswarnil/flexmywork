// Dream roles: a company the person wants to work at, the titles they want there, and its careers page.
// A check reads that one page through the same narrow fetcher as a pasted job link (fetch.mjs), takes the
// openings from it (careers.mjs), scores them against what is wanted, and remembers them on the watch with
// the day each was first seen. There is no schedule: a check happens when the person asks for one.
import { LIMITS } from "./limits.mjs";
import { Refused, watchFields } from "./check.mjs";
import { get, patch, bump, today, count as countRows } from "./store.mjs";
import { room, mayRead, didRead } from "./plan-gate.mjs";
import { kind, idOf } from "./work.mjs";
import { checkUrl } from "./fetch.mjs";
import { openings, fit } from "./careers.mjs";
import { boardOf, boardIn, boardOpenings } from "./boards.mjs";
import { note } from "./notes.mjs";

const GONE = "That watch is no longer here.";
const EMPTY = "We could not read any openings on that page. Some careers pages draw their list with scripts, which we do not run. If their job pages are on Greenhouse, Lever, Ashby, Workable, SmartRecruiters or Recruitee, paste that link here instead.";
const order = (a, b) => Number(b.match) - Number(a.match) || b.score - a.score || a.title.localeCompare(b.title);
export const watchWire = (r) => ({ id: r.id, company: r.company, url: r.url || "", titles: r.titles || [], keywords: r.keywords || [], findings: [...(r.findings || [])].sort(order),
  lastChecked: r.lastChecked || "", lastResult: r.lastResult || "", createdAt: r.createdAt, updatedAt: r.updatedAt });
const scored = (f, row) => ({ ...f, ...fit(f.title, row.titles || [], row.keywords || [], LIMITS.watchMatch) });

const watches = kind({ prefix: "WATCH#", name: "watch", max: LIMITS.watches, fields: watchFields, wire: watchWire,
  async before(ctx, f, id) {
    const { db, sub } = ctx;
    if (f.url) f.url = checkUrl(f.url).href;   // https, public, no port: the same rule as any link we read
    if (!id) return room(ctx, "dreamRoles", await countRows(db, sub, "WATCH#"));   // only a new one: those already here stay and can be checked
    const old = await get(db, sub, `WATCH#${id}`);
    if (!old) return;   // the write answers that it is gone
    if (f.url !== undefined && f.url !== (old.url || "")) { f.findings = []; f.lastChecked = ""; f.lastResult = ""; }   // another page: what was found there says nothing about this one
    else if (f.titles || f.keywords) f.findings = (old.findings || []).map((x) => scored(x, { ...old, ...f }));
  } });

export async function watchesRead(ctx) {
  const [list, counter] = await Promise.all([watches.list(ctx), get(ctx.db, ctx.sub, `COUNT#${today()}`)]);
  return { watches: list, checksLeft: Math.max(0, LIMITS.watchChecksPerDay - (counter?.checks || 0)) };
}
export const watchWrite = async (ctx, body) => ({ watch: await watches.write(ctx, body) });
export const watchRemove = async (ctx, body) => { await watches.remove(ctx, body); return {}; };

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The openings behind a careers link: from the hiring system's own list when there is one, else from the page itself. */
export async function readOpenings(deps, url) {
  const list = async (board) => boardOpenings(board, (await deps.fetchBoard(board.list)).text, url);
  const direct = boardOf(url);
  if (direct) { const found = await list(direct).catch(() => []); if (found.length) return found; }
  const page = await deps.fetchPage(url), own = openings(page.html, page.url), board = direct ? null : boardIn(page.html);
  if (!board) return own;
  const found = await list(board).catch(() => []);   // the page's own links are still good when the list is not
  return found.length >= own.length ? found : own;
}

export async function watchCheck(ctx, body) {
  const { db, sub, deps } = ctx, id = idOf(body, GONE);
  const row = await get(db, sub, `WATCH#${id}`);
  if (!row) throw new Refused(GONE, 400);
  if (!row.url) throw new Refused("Add the careers page link first.");
  checkUrl(row.url);
  await mayRead(ctx);
  if (!(await bump(db, sub, "checks", LIMITS.watchChecksPerDay))) throw new Refused(`That is ${LIMITS.watchChecksPerDay} checks today, which is the limit. Check again tomorrow.`, 429);
  let listed;
  try { listed = await readOpenings(deps, row.url); }
  catch (err) {
    if (err instanceof Refused) throw new Refused(err.message.replace(" Paste the job text instead.", ""), err.status);   // that advice is for a pasted job link
    throw err;
  }
  await didRead(ctx);
  const now = new Date().toISOString(), day = now.slice(0, 10);
  if (!listed.length) {
    const saved = await patch(db, sub, `WATCH#${id}`, { lastChecked: now, lastResult: "empty" }, { mustExist: true });
    if (!saved) throw new Refused(GONE, 400);
    return { watch: watchWire(saved), result: "empty", found: 0, matches: 0, fresh: [], message: EMPTY };
  }
  const key = (f) => f.title.toLowerCase();   // an opening is known by its title: a link may be used again for another role
  const before = new Map((row.findings || []).map((f) => [key(f), f]));
  const all = listed.map((o) => scored({ title: o.title, url: o.url, ...(o.place ? { place: o.place } : {}), firstSeen: before.get(key(o))?.firstSeen || day, lastSeen: day }, row)).sort(order);
  const fresh = all.filter((f) => f.match && !before.has(key(f)));
  const saved = await patch(db, sub, `WATCH#${id}`, { findings: all.slice(0, LIMITS.watchFindings), lastChecked: now, lastResult: "ok" }, { mustExist: true });
  if (!saved) throw new Refused(GONE, 400);
  const matches = all.filter((f) => f.match).length;
  if (fresh.length) await note(ctx, { kind: "match", title: `${count(fresh.length, "new opening")} at ${row.company}`, body: fresh.slice(0, 3).map((f) => f.title).join(", "), screen: "jobs", ref: id });
  return { watch: watchWire(saved), result: "ok", found: all.length, matches, fresh,
    message: `${count(all.length, "opening")} listed, ${matches} ${matches === 1 ? "matches" : "match"} what you want, ${fresh.length} of them new.` };
}
