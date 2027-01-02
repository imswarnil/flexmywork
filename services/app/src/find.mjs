// Looking for openings by role, not company by company: `POST jobs-find`. Two public job lists that let an app show their jobs are asked
// when a person presses Find, and for the alerts they set (alerts.mjs): Himalayas (https://himalayas.app/api) and Jobicy (https://jobi.cy/apidocs). Both ask for the same things, and
// the app keeps to them: say where a job came from, and send people to the link as it was given. Only the words of the role and the country go there,
// never who is asking. This is not the whole internet, and the page says which lists were read. LinkedIn, Naukri and Indeed do not allow it.
// What comes back is scored by match.mjs, the same fixed rules as the lists of companies a person follows. Nothing is kept until they save one.
// The posting's text goes along, so that a saved job can be prepared for: these lists do not let a server read their pages.
import { LIMITS } from "./limits.mjs";
import { Refused, findFields } from "./check.mjs";
import { bump } from "./store.mjs";
import { didRead, mayRead } from "./plan-gate.mjs";
import { decodeEntities } from "./html.mjs";
import { score } from "./match.mjs";
import { self } from "./watch.mjs";

const plain = (html) => decodeEntities(String(html || "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const str = (v, max) => plain(typeof v === "string" ? v : "").slice(0, max);
const dayOf = (v) => { const d = typeof v === "number" ? new Date(v * 1000) : new Date(v || NaN); return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10); };
const listOf = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : typeof v === "string" ? [v] : []);
/** A link is taken only when it leads to the list it came from: what a list sends is a stranger's word. */
const linkTo = (v, host) => { try { const u = new URL(v); return u.protocol === "https:" && (u.hostname === host || u.hostname.endsWith(`.${host}`)) && u.href.length <= LIMITS.linkLength ? u.href : ""; } catch { return ""; } };
const places = (list) => (list.length > 4 ? `${list.slice(0, 3).join(", ")} and ${list.length - 3} more` : list.join(", "));

/** `url` for a role and a country, and `read`, which turns the answer into { title, company, place, where, url, posted, text }. */
export const SOURCES = [
  { name: "Himalayas", site: "https://himalayas.app",
    url: (q, country) => `https://himalayas.app/jobs/api/search?${new URLSearchParams({ q, ...(country ? { country } : {}) })}`,
    read: (j) => (Array.isArray(j.jobs) ? j.jobs : []).map((x) => { const where = listOf(x.locationRestrictions); return { title: str(x.title, LIMITS.jobTitle), company: str(x.companyName, LIMITS.jobCompany), where, place: where.length ? `Remote, ${places(where)}` : "Remote, anywhere", url: linkTo(x.applicationLink, "himalayas.app"), posted: dayOf(x.pubDate), text: str(x.description, LIMITS.openingText) }; }) },
  { name: "Jobicy", site: "https://jobicy.com",
    url: (q) => `https://jobicy.com/api/jobs?${new URLSearchParams({ count: "50", tag: q })}`,
    read: (j) => (Array.isArray(j.jobs) ? j.jobs : []).map((x) => { const geo = str(x.jobGeo, 120), where = /anywhere|worldwide/i.test(geo) ? [] : geo.split(/,\s*/).filter(Boolean); return { title: str(x.jobTitle, LIMITS.jobTitle), company: str(x.companyName, LIMITS.jobCompany), where, place: where.length ? `Remote, ${places(where)}` : "Remote, anywhere", url: linkTo(x.url, "jobicy.com"), posted: dayOf(x.pubDate), text: str(x.jobDescription, LIMITS.openingText) }; }) },
];

// The lists change every few hours, and ask not to be read more often than that: the same question is remembered for an hour, for everybody.
const HOUR = 3600000, had = new Map();
export const forgetFinds = () => had.clear();
async function readOne(deps, source, q, country) {
  const url = source.url(q, country), old = had.get(url);
  if (old && old.until > Date.now()) return old.list;
  const { text } = await deps.fetchBoard(url);
  let list;
  try { list = source.read(JSON.parse(text)).filter((x) => x.title && x.url).map((x) => ({ ...x, from: source.name })); } catch { throw new Refused("unreadable"); }
  if (had.size >= 60) had.clear();
  had.set(url, { list, until: Date.now() + HOUR });
  return list;
}

/** Asks every list for these roles and keeps what fits, the closest first. `me` is who is looking (watch.mjs). Refuses when no list answers. */
export async function lookFor(ctx, me, titles, country, from = LIMITS.findMatch) {
  const asked = titles.flatMap((q) => SOURCES.map((s) => ({ s, q })));
  const answers = await Promise.all(asked.map(({ s, q }) => readOne(ctx.deps, s, q, country).then((list) => ({ name: s.name, list }), (err) => { if (!(err instanceof Refused)) throw err; return { name: s.name, list: null }; })));
  if (answers.every((a) => !a.list)) throw new Refused("The job lists did not answer just now. Nothing was used. Try again in a few minutes.", 503);
  const seen = new Set(), here = country.toLowerCase(), want = { titles, keywords: [], exclude: [], place: "" };
  const jobs = answers.flatMap((a) => a.list || []).filter((x) => {
    const key = `${x.title}\n${x.company}`.toLowerCase();
    if (seen.has(key) || (here && x.where.length && !x.where.some((w) => w.toLowerCase().includes(here)))) return false;
    seen.add(key);
    return true;
  }).map((x) => { const s = score(x, want, { finder: me.finder, mine: me.mine, from, company: x.company }); return { title: x.title, company: x.company, place: x.place, url: x.url, from: x.from, posted: x.posted, text: x.text, ...s }; })
    .filter((x) => x.match).sort((a, b) => b.score - a.score || b.have.length - a.have.length || (a.posted < b.posted ? 1 : -1)).slice(0, LIMITS.findShown).map(({ match: _m, ...x }) => x);
  return { jobs, titles, read: SOURCES.map((s) => ({ name: s.name, site: s.site, ok: answers.some((a) => a.name === s.name && a.list) })) };
}

export async function jobsFind(ctx, body) {
  const f = findFields(body);
  const me = await self(ctx), titles = f.titles.length ? f.titles : [me.profile.targetRole].filter(Boolean);
  if (!titles.length) throw new Refused("Write the role you are looking for, like Revenue Operations Manager.");
  await mayRead(ctx);
  if (!(await bump(ctx.db, ctx.sub, "finds", LIMITS.findsPerDay))) throw new Refused(`That is ${LIMITS.findsPerDay} searches for openings today, which is the limit. Search again tomorrow.`, 429);
  const out = await lookFor(ctx, me, titles, f.country);
  await didRead(ctx);
  return out;
}
