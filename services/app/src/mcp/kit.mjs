// Small pieces the tools share: the shapes of arguments, an entry as Claude gets it, lists by the page.
import { Refused } from "../check.mjs";
import { Cut } from "../redact.mjs";

export const text = (description, maxLength) => ({ type: "string", ...(maxLength ? { maxLength } : {}), ...(description ? { description } : {}) });
export const oneOf = (values, description) => ({ type: "string", enum: values, ...(description ? { description } : {}) });
export const texts = (description, maxItems) => ({ type: "array", items: { type: "string" }, ...(maxItems ? { maxItems } : {}), description });
export const yes = (description) => ({ type: "boolean", description });
export const whole = (description, minimum, maximum) => ({ type: "integer", minimum, maximum, description });
export const DAY = "yyyy-mm-dd", MONTH = "yyyy-mm, or yyyy";
export const PAGE = whole("Which page, from 1.", 1, 1000);

/** A shortened text, cut after names are replaced (redact.mjs). */
export const short = (v, max) => (v ? new Cut(v, max) : undefined);
export const part = (v, max, n = 1) => {
  if (!Number.isInteger(n) || n < 1) throw new Refused("A part is a whole number from 1.");
  return v ? new Cut(v, max, n) : "";
};
/** Leaves out what is empty, so an answer holds only what there is. */
export const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false && !(Array.isArray(v) && !v.length)));

/**
 * When an entry happened. One taken from an imported resume has a rough time and no real day: it is
 * said as "about", with its range when it has one, so no one reads a day into it.
 */
export function when(e) {
  const rough = e.source === "resume" || e.approx === true || e.approximate === true || e.dateApprox === true;
  if (!rough) return e.date;
  const month = (v) => (typeof v === "string" ? v.slice(0, 7) : "");
  const from = month(e.from ?? e.dateFrom ?? e.start ?? e.date), to = month(e.to ?? e.dateTo ?? e.dateEnd ?? e.end ?? "");
  if (typeof e.period === "string" && e.period) return `about ${e.period}`;
  return to && to !== from ? `about ${from} to ${to}` : `about ${from}`;
}
export function entryOut(e, w) {
  const p = w.projects.find((x) => x.id === e.projectId), c = p?.companyId && w.companies.find((x) => x.id === p.companyId);
  return tidy({ id: e.id, date: when(e), kind: e.kind, text: e.text, project: p?.name || e.project, company: c?.name, tags: e.tags, skills: e.skills, links: e.links,
    private: e.private === true, fromResume: e.source === "resume" });
}

export function paged(list, page = 1, size = 25) {
  if (!Number.isInteger(page) || page < 1) throw new Refused("A page is a whole number from 1.");
  const pages = Math.max(1, Math.ceil(list.length / size));
  return { items: list.slice((page - 1) * size, page * size), ...(pages > 1 ? { page, pages } : {}), total: list.length };
}
/** Only the fields that were sent. */
export const sent = (args, keys) => Object.fromEntries(keys.filter((k) => args[k] !== undefined).map((k) => [k, args[k]]));
/** A tag as the log writes it: a stand-in turned back into "Acme Freight" becomes "acme-freight" again. */
export const tagsIn = (v) => (Array.isArray(v) ? v.map((t) => (typeof t === "string" ? tagIn(t) : t)) : v);
export const tagIn = (t) => (typeof t === "string" ? t.trim().replace(/[\s.&/+]+/g, "-") : t);
