// What matters on a fetched page: its title, the site's name, the readable text, and, when it is a job
// posting, the job's parts. A posting that says what it is in JSON-LD (schema.org JobPosting) is read from
// that; otherwise from the headings and lists on the page. Best effort: any part may come back empty.
import { LIMITS } from "./limits.mjs";
import { read, join, content, toText, decodeEntities } from "./html.mjs";

const str = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : typeof v === "number" ? String(v) : "");
const cut = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const arr = (v) => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

/** The first JobPosting in the page's JSON-LD blocks, wherever it is nested. */
function posting(ld) {
  const find = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 6) return null;
    if (Array.isArray(node)) { for (const n of node.slice(0, 50)) { const hit = find(n, depth + 1); if (hit) return hit; } return null; }
    if (arr(node["@type"]).includes("JobPosting")) return node;
    return find(node["@graph"], depth + 1) || find(node.mainEntity, depth + 1);
  };
  for (const text of ld) {
    try { const hit = find(JSON.parse(text.trim()), 0); if (hit) return hit; } catch { /* not JSON: skip it */ }
  }
  return null;
}

const TYPES = { FULL_TIME: "Full-time", PART_TIME: "Part-time", CONTRACTOR: "Contract", CONTRACT: "Contract", TEMPORARY: "Temporary", INTERN: "Internship", INTERNSHIP: "Internship", VOLUNTEER: "Volunteer", PER_DIEM: "Per diem", OTHER: "" };
const typeOf = (v) => [...new Set(arr(v).map((t) => { const s = str(t); const key = s.toUpperCase().replace(/[\s-]+/g, "_"); return Object.hasOwn(TYPES, key) ? TYPES[key] : s; }).filter(Boolean))].slice(0, 3).join(", ");

function placeOf(j) {
  const places = arr(j.jobLocation).slice(0, 3).map((loc) => {
    const a = loc?.address ?? loc;
    if (typeof a === "string") return str(a);
    const country = typeof a?.addressCountry === "object" ? a.addressCountry?.name : a?.addressCountry;
    return [...new Set([a?.addressLocality, a?.addressRegion, country].map(str).filter(Boolean))].join(", ");
  }).filter(Boolean);
  if (/TELECOMMUTE/i.test(arr(j.jobLocationType).map(str).join(" "))) places.unshift("Remote");
  return [...new Set(places)].join("; ");
}

const ASKS = /\b(requirements?|qualifications?|what (you('ll| will)? (need|bring)|we('re| are) looking for|we expect)|who you are|must[- ]haves?|you (have|are|should have|will have)|skills|experience|about you|your profile|eligibility)\b/i;
/** The list under a heading such as "Requirements" or "What you bring". */
function requirements(blocks) {
  const out = [];
  let taking = false;
  for (const b of blocks) {
    const plain = b.text.replace(/^#+\s*/, "");
    const heading = !b.list && (b.text.startsWith("#") || plain.length <= 80);
    if (heading) {
      if (out.length) break;   // the next heading ends the list
      if (b.text.startsWith("#") || !taking) taking = ASKS.test(plain);   // a short line under the heading ("You have:") does not end it
    } else if (taking && b.list) out.push(cut(plain.replace(/^\s*(?:-|\d+\.)\s+/, ""), LIMITS.requirementLength));
    if (out.length >= LIMITS.requirements) break;
  }
  return out;
}
/** A long line of requirements with no list around it, as lines. */
const lines = (v) => arr(v).map((x) => (typeof x === "object" ? x?.name || x?.description : x)).map(str).join("\n").split(/\n|•|;\s+/).map((l) => l.replace(/^[-*·\s]+/, "").trim()).filter((l) => l.length > 2);

function fromPosting(j, pageBlocks) {
  let html = typeof j.description === "string" ? j.description : "";
  if (!html.includes("<") && html.includes("&lt;")) html = decodeEntities(html);   // some sites escape the markup twice
  const blocks = read(html).blocks;
  let asks = requirements(blocks);
  if (!asks.length) asks = lines(j.qualifications ?? j.experienceRequirements ?? j.skills).slice(0, LIMITS.requirements).map((l) => cut(l, LIMITS.requirementLength));
  if (!asks.length) asks = requirements(pageBlocks);
  const org = j.hiringOrganization;
  return { title: str(j.title) || str(j.name), company: typeof org === "string" ? str(org) : str(org?.name), place: placeOf(j), type: typeOf(j.employmentType), description: cut(join(blocks), LIMITS.pageText), requirements: asks };
}

const KIND = /\b(full[- ]time|part[- ]time|contract|internship|temporary|freelance)\b/i;
function fromPage(title, site, blocks, text) {
  const asks = requirements(blocks);
  const type = (text.match(KIND)?.[1] || "").toLowerCase().replace(/\s+/g, "-");
  if (!asks.length && !(type && /\bapply\b/i.test(text))) return null;   // not a job posting, as far as we can tell
  let job = title, company = site;
  const at = title.match(/^(.{2,100}?)\s+(?:at|@)\s+(.{2,80})$/i), hiring = title.match(/^(.{2,80}?)\s+(?:is )?hiring:?\s+(?:an? )?(.{2,100})$/i);
  if (at) [, job, company] = at; else if (hiring) [, company, job] = hiring;
  const where = blocks.map((b) => b.text.match(/^(?:[-#\s]*)(?:job )?location\s*[:–-]\s*(.{2,100})$/i)?.[1]).find(Boolean) || "";
  return { title: job, company, place: where, type: type ? type[0].toUpperCase() + type.slice(1) : "", description: cut(text, LIMITS.pageText), requirements: asks };
}

/** A page's HTML in, the parts that matter out. `url` is where it was read from, after any redirect. */
export function readPage(html, url) {
  const { title: tagTitle, meta, ld, blocks } = read(html);
  const host = new URL(url).hostname.replace(/^www\./, "");
  const site = cut(meta["og:site_name"] || meta["application-name"] || host, 120);
  const main = content(blocks);
  const h1 = main.find((b) => b.text.startsWith("# "))?.text.slice(2) || "";
  // "Senior Engineer | Example Careers" and "Senior Engineer - Example" -> "Senior Engineer"
  const title = cut((meta["og:title"] || tagTitle || h1).split(/\s+[|·•–—-]\s+/)[0].trim() || h1, 200);
  const full = join(main);
  const j = posting(ld);
  return { url, title, site, text: cut(full, LIMITS.pageText), truncated: full.length > LIMITS.pageText, job: j ? fromPosting(j, main) : fromPage(title, site, main, full) };
}
