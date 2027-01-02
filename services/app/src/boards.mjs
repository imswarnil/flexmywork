// The open list of jobs behind a careers page. Many companies keep their openings with one of a few hiring
// systems, whose pages draw the list with scripts, which we do not run. The same systems publish the list as
// plain JSON for anyone. Here a link, or a page that points at such a system, is turned into the address of that
// list, and the answer into titles and links. Nothing here fetches anything. The host is always one of those
// written below and only the company's short name comes from outside, letter by letter: a page can never choose where we go.
import { decodeEntities } from "./html.mjs";
import { shown, str } from "./careers.mjs";
import { LIMITS } from "./limits.mjs";

const NAME = "[a-z0-9][a-z0-9_-]{0,60}";
const get = (list) => (Array.isArray(list) ? list.filter((j) => j && typeof j === "object").slice(0, 2000) : []);
const SYSTEMS = {
  greenhouse: {
    links: [`(?:job-boards|boards)(?:\\.eu)?\\.greenhouse\\.io/embed/job_board(?:/js)?\\?(?:[a-z_]+=[^&"']*&(?:amp;)?)*for=(${NAME})`, `(?:job-boards|boards)(?:\\.eu)?\\.greenhouse\\.io/(?!embed\\b)(${NAME})`, `boards-api\\.greenhouse\\.io/v1/boards/(${NAME})`],
    list: (n) => `https://boards-api.greenhouse.io/v1/boards/${n}/jobs`,
    full: (n) => `https://boards-api.greenhouse.io/v1/boards/${n}/jobs?content=true`,   // with the text of each job: a large company's is too large, then the plain list is read
    read: (d, n) => get(d.jobs).map((j) => ({ title: j.title, url: j.absolute_url, own: `https://job-boards.greenhouse.io/${n}/jobs/${Number(j.id) || ""}`, place: j.location?.name, text: j.content })),
  },
  lever: {
    links: [`jobs\\.lever\\.co/(${NAME})`, `api\\.lever\\.co/v0/postings/(${NAME})`],
    list: (n) => `https://api.lever.co/v0/postings/${n}?mode=json&limit=200`,
    read: (d) => get(d).map((j) => ({ title: j.text, url: j.hostedUrl, place: j.categories?.location, text: `${j.descriptionPlain || ""}\n${get(j.lists).map((l) => l.content).join("\n")}` })),
  },
  ashby: {
    links: [`jobs\\.ashbyhq\\.com/(${NAME})`, `api\\.ashbyhq\\.com/posting-api/job-board/(${NAME})`],
    list: (n) => `https://api.ashbyhq.com/posting-api/job-board/${n}`,
    read: (d) => get(d.jobs).filter((j) => j?.isListed !== false).map((j) => ({ title: j.title, url: j.jobUrl, place: j.location, text: j.descriptionPlain })),
  },
  smartrecruiters: {
    links: [`(?:careers|jobs)\\.smartrecruiters\\.com/(?!oneclick-ui\\b|sr-jobs\\b)(${NAME})`, `api\\.smartrecruiters\\.com/v1/companies/(${NAME})`],
    list: (n) => `https://api.smartrecruiters.com/v1/companies/${n}/postings?limit=100`,
    read: (d, n) => get(d.content).map((j) => ({ title: j.name, url: `https://jobs.smartrecruiters.com/${n}/${String(j.id).replace(/[^\w-]/g, "")}`, place: [j.location?.city, j.location?.country?.toUpperCase()].filter(Boolean).join(", ") })),
  },
  workable: {
    links: [`apply\\.workable\\.com/(?!api\\b)(${NAME})`],
    list: (n) => `https://apply.workable.com/api/v1/widget/accounts/${n}`,
    read: (d) => get(d.jobs).map((j) => ({ title: j.title, url: j.url || j.shortlink, place: [j.city, j.country].filter(Boolean).join(", ") })),
  },
  recruitee: {
    links: [`(?:https?:)?//(?!www\\.|api\\.|app\\.|docs\\.|support\\.|careers\\.recruitee)([a-z0-9][a-z0-9-]{0,60})\\.recruitee\\.com`],
    list: (n) => `https://${n}.recruitee.com/api/offers/`,
    read: (d) => get(d.offers).map((j) => ({ title: j.title, url: j.careers_url, place: j.location })),
  },
};

const where = (system, name) => ({ system, name, list: SYSTEMS[system].list(name), ...(SYSTEMS[system].full ? { full: SYSTEMS[system].full(name) } : {}) });
// What each calls itself, and the page a person would open for a company there.
const PAGE = { greenhouse: ["Greenhouse", (n) => `https://job-boards.greenhouse.io/${n}`], lever: ["Lever", (n) => `https://jobs.lever.co/${n}`], ashby: ["Ashby", (n) => `https://jobs.ashbyhq.com/${n}`],
  smartrecruiters: ["SmartRecruiters", (n) => `https://careers.smartrecruiters.com/${n}`], workable: ["Workable", (n) => `https://apply.workable.com/${n}`], recruitee: ["Recruitee", (n) => `https://${n}.recruitee.com/`] };
/** The list each system would keep under these short names: [{ system, name, list, link, says }]. A name that is not letters, digits and hyphens is none. */
export const boardsNamed = (names) => names.filter((n) => new RegExp(`^${NAME}$`).test(n)).flatMap((n) => Object.entries(PAGE).map(([system, [says, link]]) => ({ ...where(system, n), link: link(n), says })));
/** Where the list is, for a link to a hiring system: { system, name, list }, or null. */
export function boardOf(url) {
  for (const [system, s] of Object.entries(SYSTEMS)) for (const link of s.links) {
    const name = new RegExp(`^${system === "recruitee" ? "https:" : "https://"}${link}(?=[/?#&]|$)`, "i").exec(url)?.[1];
    if (name) return where(system, name);
  }
  return null;
}
/** The one hiring system a company's own page points at. The name found most often wins. */
export function boardIn(html) {
  const seen = new Map();
  for (const [system, s] of Object.entries(SYSTEMS)) for (const link of s.links) {
    for (const m of String(html).replaceAll("\\/", "/").matchAll(new RegExp(`${link}(?=[^a-z0-9_-]|$)`, "gi"))) { const key = `${system} ${m[1]}`; seen.set(key, (seen.get(key) || 0) + 1); }
  }
  const [best] = [...seen].sort((a, b) => b[1] - a[1]);
  if (!best) return null;
  const [system, name] = best[0].split(" ");
  return where(system, name);
}

const plain = (v) => (typeof v === "string" ? decodeEntities(v.slice(0, 40000)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, LIMITS.openingText) : "");
/** The openings in such a list: [{ title, url, place, text }], each title once. A link is shown under the same rule as any other. `text` is only looked at, never kept. */
export function boardOpenings(board, text, pageUrl) {
  let data;
  try { data = JSON.parse(text); } catch { return []; }
  const page = new URL(pageUrl), out = new Map();
  for (const j of SYSTEMS[board.system].read(data ?? {}, board.name)) {
    const title = str(j.title).slice(0, 160);
    if (title.length < 3) continue;
    const place = str(j.place).slice(0, 80), url = (typeof j.url === "string" && shown(j.url, page)) || (j.own ? shown(j.own, page) : ""), have = out.get(title.toLowerCase());
    if (!have) out.set(title.toLowerCase(), { title, url, place, ...(j.text ? { text: plain(j.text) } : {}) });
    else if (place && have.place && !have.place.split(" · ").includes(place) && have.place.length < 60) have.place = `${have.place} · ${place}`.slice(0, 80);
    if (out.size >= 1500) break;
  }
  return [...out.values()];
}

// ---- One job ----
const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const text = (v) => (typeof v === "string" ? v : "");
const JOBS = [
  { link: new RegExp(`^https://(?:job-boards|boards)(?:\\.eu)?\\.greenhouse\\.io/(${NAME})/jobs/(\\d{1,20})(?=[/?#]|$)`, "i"),
    at: (n, id) => `https://boards-api.greenhouse.io/v1/boards/${n}/jobs/${id}`,
    read: (j) => ({ title: j.title, company: j.company_name, place: j.location?.name, html: decodeEntities(text(j.content)) }) },
  { link: new RegExp(`^https://jobs\\.lever\\.co/(${NAME})/(${UUID})(?=[/?#]|$)`, "i"),
    at: (n, id) => `https://api.lever.co/v0/postings/${n}/${id}`,
    read: (j) => ({ title: j.text, place: j.categories?.location, type: j.categories?.commitment, html: text(j.description) + get(j.lists).map((l) => `<h3>${safe(l.text)}</h3><ul>${text(l.content)}</ul>`).join("") + text(j.additional) }) },
  { link: new RegExp(`^https://jobs\\.ashbyhq\\.com/(${NAME})/(${UUID})(?=[/?#]|$)`, "i"),
    at: (n) => SYSTEMS.ashby.list(n),
    read: (d, id) => { const j = get(d.jobs).find((x) => x.id === id.toLowerCase()); return j && { title: j.title, place: j.location, type: j.employmentType, html: text(j.descriptionHtml) }; } },
];
const safe = (v) => str(v).replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** The open data of one job behind a link to a hiring system: { at, page(text) }, or null. `page` answers a small web page made of
 *  the job, for the same reader every other page goes through (page.mjs), or "" when the job is not in the answer. */
export function jobAt(url) {
  for (const s of JOBS) {
    const m = s.link.exec(url);
    if (!m) continue;
    return { at: s.at(m[1], m[2]), page(body) {
      let job;
      try { job = s.read(JSON.parse(body) ?? {}, m[2]); } catch { return ""; }
      if (!job || !str(job.title) || !job.html) return "";
      const facts = { "@type": "JobPosting", title: str(job.title), description: job.html, employmentType: str(job.type), hiringOrganization: { name: str(job.company) || m[1][0].toUpperCase() + m[1].slice(1) },
        jobLocation: { address: { addressLocality: str(job.place) } } };
      return `<title>${safe(job.title)}</title><script type="application/ld+json">${JSON.stringify(facts).replace(/</g, "\\u003c")}</script><h1>${safe(job.title)}</h1>${job.html}`;
    } };
  }
  return null;
}
