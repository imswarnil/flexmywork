// Ask your log. No wording is generated and no model writes anything: the answer is the person's own
// entries that match the question (the same matching as search), word for word, with what can be counted
// about them: by month, by project and company, the skills seen, and a few ways to narrow it. A screen
// can read it out as an answer made only of quotes with dates.
//
// Private entries stay out unless the app itself asks for them (`includePrivate: true`). With `assistant`
// (the Claude connector, should it ever ask) they are left out where entries are read, whatever was sent,
// and the names of confidential companies and their projects are replaced.
import { LIMITS } from "./limits.mjs";
import { searchFields } from "./check.mjs";
import { all } from "./store.mjs";
import { find } from "./log.mjs";
import { skillFinder } from "./plan.mjs";
import { iconFor } from "./icons.mjs";
import { measure } from "./usage.mjs";

const KIND_LINE = { worked: "Only what you worked on", learned: "Only what you learned", challenge: "Only what was hard" };
const tally = (list, keyOf, more) => {
  const groups = new Map();
  for (const q of list) { const key = keyOf(q); const g = groups.get(key) || { ...more(q), count: 0, ids: [] }; g.count += 1; g.ids.push(q.id); groups.set(key, g); }
  return [...groups.values()];
};
const most = (a, b) => b.count - a.count;

export async function ask(ctx, body, { assistant = false } = {}) {
  const f = searchFields(body), withPrivate = !assistant && f.includePrivate === true;
  const [{ mode, results, w }, skillRows] = await Promise.all([find(ctx, f, { assistant }), all(ctx.db, ctx.sub, "SKILL#")]);
  const shown = results.filter((r) => withPrivate || r.entry.private !== true);
  const privateLeftOut = results.length - shown.length;
  const projects = new Map(w.projects.map((p) => [p.id, p])), companies = new Map(w.companies.map((c) => [c.id, c]));
  const say = (text) => (assistant ? w.hide(text) : text);   // the person sees their own names; an assistant never sees a confidential one
  const finder = skillFinder(skillRows, w.projects), seen = new Map();

  const quotes = shown.slice(0, LIMITS.askQuotes).map(({ entry: e, score }) => {
    const p = projects.get(e.projectId), c = companies.get(p?.companyId || e.companyId) || null;
    const hidden = assistant && c?.confidential === true;
    const skills = [...finder.seen(e).values()];
    for (const name of skills) seen.set(name, (seen.get(name) || 0) + 1);
    return { id: e.id, date: e.date, month: e.date.slice(0, 7), dateFrom: e.dateFrom, dateTo: e.dateTo, text: say(e.text), kind: e.kind, tags: e.tags, skills,
      project: say(p?.name || e.project || ""), projectId: p ? p.id : "", company: c ? (hidden ? c.alias || "a confidential company" : c.name) : "", companyId: c ? c.id : "",
      private: e.private, score };
  });
  const days = quotes.filter((q) => !q.dateFrom).map((q) => q.date).sort();   // a point from a resume has no day
  const byMonth = tally(quotes, (q) => q.month, (q) => ({ month: q.month })).sort((a, b) => (a.month < b.month ? 1 : -1));
  const byProject = tally(quotes, (q) => q.projectId || `n:${q.project.toLowerCase()}`, (q) => ({ projectId: q.projectId, project: q.project, companyId: q.companyId, company: q.company })).sort((a, b) => most(a, b) || a.project.localeCompare(b.project));
  const byCompany = tally(quotes, (q) => q.companyId, (q) => ({ companyId: q.companyId, company: q.company })).sort((a, b) => most(a, b) || a.company.localeCompare(b.company));
  const listed = new Map(skillRows.map((s) => [s.name.toLowerCase(), s]));
  const skills = [...seen].map(([name, count]) => ({ name, icon: listed.get(name.toLowerCase())?.icon || iconFor(name), count })).sort((a, b) => most(a, b) || a.name.localeCompare(b.name));

  // ways to narrow it: each a fixed line with the person's own names in it, and the fields to send again
  const followUps = [], narrows = (n) => n > 0 && n < quotes.length;
  if (privateLeftOut) followUps.push({ label: `Include ${privateLeftOut} private ${privateLeftOut === 1 ? "entry" : "entries"}`, filter: { includePrivate: true } });
  const topProject = byProject.find((g) => g.projectId);
  if (!f.projectId && topProject && narrows(topProject.count)) followUps.push({ label: `Only ${topProject.project} (${topProject.count})`, filter: { projectId: topProject.projectId } });
  const byKind = tally(quotes, (q) => q.kind, (q) => ({ kind: q.kind })).sort(most)[0];
  if (!f.kind && byKind && narrows(byKind.count)) followUps.push({ label: `${KIND_LINE[byKind.kind]} (${byKind.count})`, filter: { kind: byKind.kind } });
  const byYear = tally(quotes, (q) => q.date.slice(0, 4), (q) => ({ year: q.date.slice(0, 4) })).sort((a, b) => (a.year < b.year ? 1 : -1))[0];
  if (!f.from && !f.to && byYear && narrows(byYear.count)) followUps.push({ label: `Only ${byYear.year} (${byYear.count})`, filter: { from: `${byYear.year}-01-01`, to: `${byYear.year}-12-31` } });
  const tags = new Map();
  for (const q of quotes) for (const t of q.tags) tags.set(t, (tags.get(t) || 0) + 1);
  const topTag = [...tags].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (!f.tag && topTag && narrows(topTag[1])) followUps.push({ label: `Only #${topTag[0]} (${topTag[1]})`, filter: { tag: topTag[0] } });

  if (!quotes.length) measure("AskEmpty");
  return { q: f.q, mode, count: quotes.length, total: shown.length, range: days.length ? { from: days[0], to: days.at(-1) } : null, privateLeftOut,
    quotes, byMonth, byProject, byCompany, skills, followUps: followUps.slice(0, LIMITS.askFollowUps) };
}
