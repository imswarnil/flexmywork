// The openings we look for: a company and its careers page, the titles wanted there, and words that must or must not be
// in them. A check reads that one page through the same narrow fetcher as a pasted job link (fetch.mjs), takes the openings
// from it (careers.mjs, boards.mjs), and keeps only those that fit the person (match.mjs), with the day each was first seen.
// With no titles named, the person's own role and log say what fits.
// No timer runs. Lists that are a few days old are read again when the person opens the app (`watchRefresh`), and a new
// opening that fits becomes a notification.
import { LIMITS } from "./limits.mjs";
import { Refused, oneLine, watchFields } from "./check.mjs";
import { get, all, patch, bump, today, count as countRows } from "./store.mjs";
import { room, mayRead, didRead, planFor } from "./plan-gate.mjs";
import { kind, idOf } from "./work.mjs";
import { checkUrl } from "./fetch.mjs";
import { openings, careersLink } from "./careers.mjs";
import { boardOf, boardIn, boardOpenings, boardsNamed } from "./boards.mjs";
import { skillFinder } from "./plan.mjs";
import { wants, score } from "./match.mjs";
import { note } from "./notes.mjs";
import { countedFavicon } from "./favicon.mjs";
import { OPENINGS_EVERY, limitsOn } from "./plan-limits.mjs";

const GONE = "That company is no longer here.";
const EMPTY = "We could not read any openings on that page. Some careers pages draw their list with scripts, which we do not run. If their job pages are on Greenhouse, Lever, Ashby, Workable, SmartRecruiters or Recruitee, paste that link here instead.";
const order = (a, b) => Number(b.match) - Number(a.match) || b.score - a.score || a.title.localeCompare(b.title);
export const watchWire = (r) => ({ id: r.id, company: r.company, url: r.url || "", site: r.site || "", titles: r.titles || [], keywords: r.keywords || [], exclude: r.exclude || [], place: r.place || "", icon: r.icon || "",
  findings: (r.findings || []).filter((f) => f.match).sort(order), listed: r.listed ?? (r.findings || []).length, lastChecked: r.lastChecked || "", lastResult: r.lastResult || "", createdAt: r.createdAt, updatedAt: r.updatedAt });

const watches = kind({ prefix: "WATCH#", name: "company", max: LIMITS.watches, fields: watchFields, wire: watchWire,
  async before(ctx, f, id) {
    const { db, sub } = ctx;
    if (f.url) f.url = checkUrl(f.url).href;   // https, public, no port: the same rule as any link we read
    if (f.site) f.site = checkUrl(f.site).href;
    if (!id) return room(ctx, "dreamRoles", await countRows(db, sub, "WATCH#"));   // only a new one: those already here stay and can be checked
    const old = await get(db, sub, `WATCH#${id}`);
    if (!old) return;   // the write answers that it is gone
    const other = f.url !== undefined && f.url !== (old.url || "");
    // another page, or other wishes: what was kept says nothing about these, so the list is read again
    if (other || ["titles", "keywords", "exclude", "place"].some((k) => f[k] !== undefined && JSON.stringify(f[k]) !== JSON.stringify(old[k] ?? (k === "place" ? "" : [])))) Object.assign(f, { findings: [], listed: "", lastChecked: "", lastResult: "" });
    if (other) f.page = "";
    if (other || (f.site !== undefined && f.site !== (old.site || ""))) f.icon = "";
  } });

const checksLeft = (counter) => Math.max(0, LIMITS.watchChecksPerDay - (counter?.checks || 0));
export async function watchesRead(ctx) {
  const [list, counter] = await Promise.all([watches.list(ctx), get(ctx.db, ctx.sub, `COUNT#${today()}`)]);
  return { watches: list, checksLeft: checksLeft(counter) };
}
export const watchWrite = async (ctx, body) => ({ watch: await watches.write(ctx, body) });

/**
 * A company by its name alone: does one of the hiring systems hold a list under it? Each is asked once, by its own fixed address, for the
 * short names a company of that name would have. A short name can be somebody else's, so the person is shown a few openings and chooses.
 */
export async function companyFind(ctx, body) {
  const name = oneLine(body.name ?? "", LIMITS.watchCompany, "The company");
  const words = name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\b(?:pvt|private|ltd|limited|inc|llc|gmbh|corp|corporation)\b\.?/g, " ").match(/[a-z0-9]+/g) || [];
  if (words.join("").length < 2) throw new Refused("Write the company's name first.");
  if (!(await bump(ctx.db, ctx.sub, "companyFinds", LIMITS.companyFindsPerDay))) throw new Refused(`That is ${LIMITS.companyFindsPerDay} companies looked for today, which is the limit. Paste its careers page instead.`, 429);
  const boards = boardsNamed([...new Set([words.join(""), words.join("-")])]);
  const lists = await Promise.all(boards.map(async (b) => {
    try { const found = boardOpenings(b, (await ctx.deps.fetchBoard(b.list)).text, b.link); return found.length ? { url: b.link, at: b.says, count: found.length, some: found.slice(0, 3).map(({ title, place }) => ({ title, place })) } : null; }
    catch { return null; }   // no such list, or a system that does not answer now
  }));
  return { lists: lists.filter(Boolean).sort((a, b) => b.count - a.count).slice(0, 4) };
}
export const watchRemove = async (ctx, body) => { await watches.remove(ctx, body); return {}; };

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The openings behind a link: from the hiring system's own list when there is one, else from the page itself. A company's front
 * page leads to its careers page, one step and no further. Answers { found, page, html }: `page` is where the list was.
 */
export async function readOpenings(deps, url, step = 0) {
  const list = async (board) => {
    const text = (board.full && (await deps.fetchBoard(board.full).catch(() => null))?.text) || (await deps.fetchBoard(board.list)).text;
    return boardOpenings(board, text, url);
  };
  const direct = boardOf(url);
  if (direct) { const found = await list(direct).catch(() => []); if (found.length) return { found, page: url }; }
  const page = await deps.fetchPage(url), own = openings(page.html, page.url), board = direct ? null : boardIn(page.html);
  const found = board ? await list(board).catch(() => []) : [];   // the page's own links are still good when the list is not
  const best = found.length >= own.length ? found : own;
  if (best.length >= 3 || step) return { found: best, page: url };
  const next = careersLink(page.html, page.url);
  const more = next ? await readOpenings(deps, next, 1).catch(() => null) : null;
  return more && more.found.length > best.length ? more : { found: best, page: url };
}

/** What the person wants and can show: read once for all the lists of one visit. */
export async function self({ db, sub }) {
  const [profile = {}, companies, skills, projects, entries] = await Promise.all([get(db, sub, "PROFILE"), all(db, sub, "COMPANY#"), all(db, sub, "SKILL#"), all(db, sub, "PROJECT#"), all(db, sub, "ENTRY#", LIMITS.searchScan)]);
  const finder = skillFinder(skills, projects), mine = new Set(skills.filter((s) => !s.wantToLearn).map((s) => finder.keyOf(s.name)));
  for (const e of entries) for (const [key] of finder.seen(e)) mine.add(key);
  return { profile, companies, finder, mine };
}

/** Reads one list and keeps what fits. Answers what changed; a refusal is thrown as it is. */
async function look(ctx, row, me) {
  const { db, sub, deps } = ctx, sk = `WATCH#${row.id}`, now = new Date().toISOString(), day = now.slice(0, 10);
  const { found: listed, page } = await readOpenings(deps, row.page || row.url);
  await didRead(ctx);
  // the picture is the company's own, never the hiring system's: with only such a link there is none
  const home = row.site || (boardOf(row.url) ? "" : row.url), icon = row.icon || !home ? undefined : await countedFavicon(ctx, home).catch(() => "");
  const extra = { ...(icon ? { icon } : {}), ...(page !== row.url ? { page } : {}), lastChecked: now };
  if (!listed.length) {
    const saved = await patch(db, sub, sk, { ...extra, lastResult: "empty" }, { mustExist: true });
    if (!saved) throw new Refused(GONE, 400);
    return { row: saved, result: "empty", found: 0, matches: 0, fresh: [] };
  }
  const key = (f) => f.title.toLowerCase();   // an opening is known by its title: a link may be used again for another role
  const before = new Map((row.findings || []).map((f) => [key(f), f])), want = wants(row, me);
  const fits = listed.map((o) => ({ title: o.title, url: o.url, ...(o.place ? { place: o.place } : {}), ...score(o, want, { finder: me.finder, mine: me.mine, from: LIMITS.watchMatch, company: row.company }),
    firstSeen: before.get(key(o))?.firstSeen || day, lastSeen: day })).filter((f) => f.match).sort(order);
  const fresh = fits.filter((f) => !before.has(key(f)));
  const saved = await patch(db, sub, sk, { ...extra, findings: fits.slice(0, LIMITS.watchFindings), listed: listed.length, lastResult: "ok" }, { mustExist: true });
  if (!saved) throw new Refused(GONE, 400);
  if (fresh.length) await note(ctx, { kind: "match", title: `${count(fresh.length, "new opening")} at ${row.company}`, body: fresh.slice(0, 3).map((f) => f.title).join(", "), screen: "jobs", ref: row.id });
  return { row: saved, result: "ok", found: listed.length, matches: fits.length, fresh, every: !want.titles.length && !want.keywords.length };
}

export async function watchCheck(ctx, body) {
  const { db, sub } = ctx, id = idOf(body, GONE);
  const row = await get(db, sub, `WATCH#${id}`);
  if (!row) throw new Refused(GONE, 400);
  if (!row.url) throw new Refused("Add the careers page link first.");
  checkUrl(row.url);
  await mayRead(ctx);
  if (!(await bump(db, sub, "checks", LIMITS.watchChecksPerDay))) throw new Refused(`That is ${LIMITS.watchChecksPerDay} checks today, which is the limit. Check again tomorrow.`, 429);
  let out;
  try { out = await look(ctx, row, await self(ctx)); }
  catch (err) {
    if (err instanceof Refused) throw new Refused(err.message.replace(" Paste the job text instead.", ""), err.status);   // that advice is for a pasted job link
    throw err;
  }
  const { row: saved, every, ...rest } = out;
  return { watch: watchWire(saved), ...rest, message: out.result === "empty" ? EMPTY
    : every ? `${count(out.found, "opening")} listed, ${out.fresh.length} of them new. Say which roles you want, and we keep only those that fit.`
    : `${count(out.found, "opening")} listed, ${out.matches} ${out.matches === 1 ? "fits" : "fit"} you, ${out.fresh.length} of them new.` };
}

/**
 * Called when the app is opened: reads again the lists that are old, a few at a time, inside the same limits as a check by
 * hand. It never refuses: what could not be read is left for the next time. Answers how many were read and what is new.
 */
export async function watchRefresh(ctx) {
  const { db, sub } = ctx, days = limitsOn() ? OPENINGS_EVERY[(await planFor(ctx)).plan] : LIMITS.watchAutoDays;
  const old = new Date(Date.now() - days * 86400000).toISOString();
  const due = (await all(db, sub, "WATCH#")).filter((r) => r.url && (r.lastChecked || "") < old && (r.triedAt || "") < new Date(Date.now() - 86400000).toISOString())
    .sort((a, b) => (a.lastChecked || "").localeCompare(b.lastChecked || "")).slice(0, LIMITS.watchAutoAtOnce);
  if (!due.length) return { read: 0, fresh: 0 };
  const me = await self(ctx);
  let read = 0, fresh = 0;
  for (const row of due) {   // one after another, so that the month's pages are counted before the next is read
    try {
      await mayRead(ctx);
      if (!(await bump(db, sub, "checks", LIMITS.watchChecksPerDay))) break;
      const out = await look(ctx, row, me);
      read += 1; fresh += out.fresh.length;
    } catch (err) {
      if (!(err instanceof Refused)) throw err;
      if (err.more?.code === "plan") break;
      await patch(db, sub, `WATCH#${row.id}`, { triedAt: new Date().toISOString() }, { mustExist: true, touch: false });   // a page that does not answer is tried once a day
    }
  }
  return { read, fresh };
}
