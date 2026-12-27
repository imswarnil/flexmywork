// The openings on a company's careers page: job titles and the links to them, read from the page's own
// links and from JSON-LD JobPosting blocks. One page in, a list out. Nothing here fetches anything, and
// no link found is ever followed: a link is only something to show the person, and only when it is https
// and points at the page's own site or at a well-known applicant system. Pages that draw their list with
// scripts hold no such links, and come back empty. Nothing is logged.
import { tokens, decodeEntities } from "./html.mjs";

// applicant systems companies host their openings on
const SYSTEMS = ["greenhouse.io", "lever.co", "ashbyhq.com", "workable.com", "myworkdayjobs.com", "myworkdaysite.com", "smartrecruiters.com", "bamboohr.com", "recruitee.com",
  "teamtailor.com", "jobvite.com", "icims.com", "breezy.hr", "personio.com", "personio.de", "zohorecruit.com", "zohorecruit.in", "keka.com", "darwinbox.in", "darwinbox.com",
  "freshteam.com", "successfactors.com", "successfactors.eu", "taleo.net", "oraclecloud.com", "applytojob.com", "rippling.com", "pinpointhq.com", "comeet.com", "gem.com"];
const TWO_PART = /\.(?:co|com|org|net|ac|gov|edu)\.[a-z]{2}$/;   // example.co.in, example.com.au
/** The part of a host that names the site: example.com for jobs.example.com. */
const siteOf = (host) => host.split(".").slice(TWO_PART.test(host) ? -3 : -2).join(".");
const under = (host, domain) => host === domain || host.endsWith(`.${domain}`);

/** A link worth showing, as an absolute https address, or "". Never one to a private place or with a sign-in in it. */
export function shown(href, page) {
  let u;
  try { u = new URL(href, page); } catch { return ""; }
  if (u.protocol !== "https:" || u.port || u.username || u.password) return "";
  const host = u.hostname.toLowerCase();
  if (!host.includes(".") || !(under(host, siteOf(page.hostname.toLowerCase())) || SYSTEMS.some((d) => under(host, d)))) return "";
  u.hash = "";
  return u.href.length <= 300 ? u.href : "";
}

// what a job is called: the same words the resume reader knows, and a few more that only postings use
const ROLE = /\b(engineer|developer|programmer|architect|manager|lead|head|director|officer|president|intern|internship|trainee|analyst|designer|consultant|specialist|scientist|researcher|administrator|associate|executive|coordinator|representative|assistant|technician|teacher|accountant|writer|editor|tester|sde|devops|sre|qa|advisor|strategist|marketer|recruiter|supervisor|operator|agent|apprentice|partner|counsel|attorney|controller|planner|buyer|nurse|driver|editor|producer|illustrator|animator|copywriter|generalist|evangelist|advocate|staff|principal)\b/i;
const JOB_PATH = /\/(?:jobs?|careers?|positions?|openings?|vacanc(?:y|ies)|roles?|opportunit(?:y|ies)|requisitions?|postings?|apply|o|j)\/[^/?#]+|[?&](?:gh_jid|jobid|job_id|jid|lever-source|req(?:uisition)?_?id)=/i;
// links that sit on every careers page and are not openings
const FURNITURE = /^(?:careers?|jobs?|all jobs|view (?:all )?(?:jobs|openings|roles|positions)|see (?:all )?(?:jobs|openings|roles|positions)|open (?:roles|positions)|apply(?: now)?|learn more|read more|view (?:job|details|role)|details|home|about(?: us)?|contact(?: us)?|privacy(?: policy)?|terms(?: of (?:use|service))?|cookies?|sign in|log ?in|next|previous|back|menu|search|blog|press|benefits|our (?:team|values|story|culture)|life at .{1,40}|join (?:us|our team)|working (?:at|here).{0,40}|internships?|students?|teams?|locations?|departments?)$/i;

const INLINE = new Set(["b", "i", "em", "strong", "u", "mark", "wbr", "sup", "sub"]);   // these do not end a title
export const str = (v) => (typeof v === "string" ? decodeEntities(v).replace(/\s+/g, " ").trim() : "");
const arr = (v) => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

/** Every JobPosting in a JSON-LD block, wherever it is nested. */
function postings(node, out, depth = 0) {
  if (!node || typeof node !== "object" || depth > 6 || out.length >= 300) return;
  if (Array.isArray(node)) { for (const n of node.slice(0, 300)) postings(n, out, depth + 1); return; }
  if (arr(node["@type"]).includes("JobPosting")) { out.push(node); return; }
  for (const key of ["@graph", "mainEntity", "itemListElement", "item", "hasPart"]) postings(node[key], out, depth + 1);
}

/**
 * The openings on a page: [{ title, url }], in page order, each title once. `url` is "" when the page gave
 * no link we would show. `pageUrl` is where the page was read from, after any redirect.
 */
export function openings(html, pageUrl) {
  const page = new URL(pageUrl), found = [], seen = new Set();
  const add = (title, href) => {
    const t = str(title).replace(/\s*[|·•]\s*.*$/, "").slice(0, 160).trim();
    if (t.length < 3 || found.length >= 400) return;
    const url = href ? shown(href, page) : "";
    const key = t.toLowerCase();
    if (seen.has(key)) { const old = found.find((f) => f.title.toLowerCase() === key); if (old && !old.url && url) old.url = url; return; }
    seen.add(key);
    found.push({ title: t, url });
  };

  let link = null, skip = null;   // the <a> being read, and the page furniture (nav, footer) being left out
  const links = [];
  for (const t of tokens(String(html))) {
    if (t.raw !== undefined) {
      if (t.raw === "script" && /^application\/ld\+json/i.test((t.attrs.type || "").trim())) {
        try { const list = []; postings(JSON.parse(t.text.trim()), list); for (const j of list) add(j.title || j.name, typeof j.url === "string" ? j.url : ""); } catch { /* not JSON: skip it */ }
      }
      continue;
    }
    if (skip) {
      if (t.open === skip.name) skip.depth += 1;
      else if (t.close === skip.name && --skip.depth === 0) skip = null;
      continue;
    }
    if (t.open === "nav" || t.open === "footer") { skip = { name: t.open, depth: 1 }; link = null; continue; }
    if (t.open === "a") { link = typeof t.attrs.href === "string" ? { href: t.attrs.href.trim(), parts: [], head: "" } : null; continue; }
    if (!link) continue;
    if (t.close === "a") { links.push(link); link = null; }
    else if (t.text !== undefined) link.parts.push(t.text);
    else if (t.open && /^h[1-6]$/.test(t.open)) link.from = link.parts.length;
    else if (t.close && /^h[1-6]$/.test(t.close) && link.from !== undefined) { link.head ||= link.parts.slice(link.from).join(" ").replace(/\|/g, " "); link.from = undefined; }   // a heading inside the link is the title
    else if (!INLINE.has(t.open || t.close)) link.parts.push(" | ");   // a card: the title, then the place and the team in their own elements
  }
  for (const l of links) {
    if (!l.href || /^(?:#|javascript:|mailto:|tel:)/i.test(l.href)) continue;
    const pieces = (l.head || l.parts.join(" ")).split("|").map(str).filter(Boolean);
    const title = pieces[0] || "";
    if (!title || title.length > 120 || FURNITURE.test(title)) continue;
    const url = shown(l.href, page);
    let path = "";
    try { const u = new URL(l.href, page); path = u.pathname + u.search; if (u.pathname === page.pathname && u.search === page.search) continue; } catch { continue; }
    if (!(ROLE.test(title) || (url && JOB_PATH.test(path) && title.split(/\s+/).length <= 10))) continue;   // a role by its words, or by where its link goes
    if (!url && !ROLE.test(title)) continue;
    add(title, l.href);
  }
  return found;
}

const CAREERS = /^(?:(?:view |see |browse |search )?(?:open |our |all |current )*(?:careers?|jobs|roles|positions|openings|vacancies|opportunities)(?: at .{2,40})?|join (?:us|our team|the team)|work (?:with|for|at) .{2,30}|we(?:'|\u2019)re hiring|hiring)$/i;
/** Where a company's own page says its openings are, or "": for a person who gave its front page. Never the page itself. */
export function careersLink(html, pageUrl) {
  const page = new URL(pageUrl), out = [];
  let link = null;
  for (const t of tokens(String(html))) {
    if (t.open === "a") link = typeof t.attrs.href === "string" ? { href: t.attrs.href.trim(), text: "" } : null;
    else if (link && t.close === "a") {
      const url = shown(link.href, page), text = str(link.text).replace(/[^\p{L}\p{N}'\u2019 ]+$/u, "").trim();
      if (url && url.replace(/\/$/, "") !== page.href.replace(/#.*$/, "").replace(/\/$/, "") && (CAREERS.test(text) || /\/(?:careers?|jobs)\/?$/i.test(new URL(url).pathname))) out.push({ url, open: /open|view|see|jobs|positions|openings|roles/i.test(text) });
      link = null;
    } else if (link && t.text !== undefined) link.text += t.text;
  }
  return (out.find((l) => l.open) || out[0])?.url || "";
}

const STOP = new Set(["a", "an", "and", "the", "of", "for", "in", "at", "to", "with", "or", "on", "i", "ii", "iii", "iv"]);
export const wordsOf = (text) => [...new Set(String(text).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#.]*/gu) || [])].map((w) => w.replace(/\.+$/, "")).filter((w) => w && !STOP.has(w));

/**
 * How well an opening's title fits what the person wants, 0 to 100, and the wanted words found in it.
 * The best share of one wanted title's words found in the opening's title, as 0 to 100, plus 10 for each
 * keyword found. With nothing wanted, every opening fits (score 0, match true).
 */
export function fit(title, titles = [], keywords = [], matchFrom = 50) {
  const have = new Set(wordsOf(title)), lower = ` ${title.toLowerCase()} `;
  let best = 0, bestWords = [];
  for (const wanted of titles) {
    const words = wordsOf(wanted);
    if (!words.length) continue;
    const hit = words.filter((w) => have.has(w));
    if (hit.length / words.length > best) { best = hit.length / words.length; bestWords = hit; }
  }
  const keys = keywords.filter((k) => { const w = wordsOf(k); return w.length && (w.length === 1 ? have.has(w[0]) : lower.includes(k.toLowerCase())); });
  const score = Math.min(100, Math.round(best * 100) + 10 * keys.length);
  return { score, match: (!titles.length && !keywords.length) || score >= matchFrom, matched: [...new Set([...bestWords, ...keys.map((k) => k.toLowerCase())])] };
}
