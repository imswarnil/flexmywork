// The work log for Claude: find, list, count, add, change, and take back what it added by mistake.
import { LIMITS } from "../limits.mjs";
import { Refused, KINDS } from "../check.mjs";
import { ID, get, all } from "../store.mjs";
import { entryWrite, entryRemove, entriesRead, search, work, wire } from "../log.mjs";
import { ask } from "../ask.mjs";
import { text, oneOf, texts, yes, whole, entryOut, when, sent, tagsIn, tagIn, DAY, tidy } from "./kit.mjs";

const KIND = oneOf(KINDS, "worked (work done, help given), learned, or challenge (something hard, and how it went).");
const GONE = "That entry is not in the log Claude can read.";
const projectNamed = (w, name) => (typeof name === "string" && name.trim() ? w.projects.find((p) => p.name.toLowerCase() === name.trim().toLowerCase()) : undefined);
/** A project by its name: one of the person's, or words kept as they are. "" takes it off. */
async function projectFields(ctx, name) {
  if (name === undefined) return {};
  const p = projectNamed(await work(ctx.full), name);
  return p ? { projectId: p.id, project: "" } : { projectId: "", project: name };
}
const FILTERS = { kind: KIND, tag: text("One tag."), project: text("A project's name."), from: text(DAY), to: text(DAY) };
async function filters(ctx, a) {
  const p = projectNamed(await work(ctx), a.project);
  return { body: { ...sent(a, ["q", "kind", "from", "to", "limit"]), tag: tagIn(a.tag), projectId: p?.id }, projectName: p ? undefined : typeof a.project === "string" ? a.project.trim() || undefined : undefined };
}
const ownPrivate = (a) => { if (a.private === false) throw new Refused("Only the person can take Personal off an entry, in the app."); return sent(a, ["private"]); };

export default [
  {
    name: "search_log", title: "Search the work log", area: "log",
    description: "Finds work log entries by meaning and by words, best match first. With no `q`, the newest that match the filters.",
    input: { q: text("What to look for.", LIMITS.searchQuery), ...FILTERS, limit: whole("Default 10.", 1, LIMITS.searchLimit) },
    async run(ctx, a) {
      const f = await filters(ctx, a), out = await search(ctx, f.body, { projectName: f.projectName }), w = await work(ctx);
      return { matchedBy: out.mode, entries: out.results.map((r) => entryOut(r.entry, w)) };
    },
  },
  {
    name: "list_entries", title: "List entries", area: "log",
    description: "Lists work log entries, newest written first, a page at a time. `next` in the answer is the `before` of the next page.",
    input: { before: text("`next` from the last page."), limit: whole("Default 20.", 1, LIMITS.page) },
    async run(ctx, a) {
      if (a.limit !== undefined && (!Number.isInteger(a.limit) || a.limit < 1 || a.limit > LIMITS.page)) throw new Refused(`Ask for 1 to ${LIMITS.page} entries.`);
      const out = await entriesRead(ctx, { before: a.before, limit: a.limit || 20 }), w = await work(ctx);
      return tidy({ entries: out.entries.map((e) => entryOut(e, w)), next: out.next, end: !out.next });
    },
  },
  {
    name: "ask_log", title: "Ask the log", area: "log",
    description: "Answers a question about past work with quotes from the log and counts by month, project and skill. Up to 30 quotes, with their dates.",
    input: { q: text("The question.", LIMITS.searchQuery), kind: KIND, tag: FILTERS.tag, project: FILTERS.project, from: FILTERS.from, to: FILTERS.to }, required: ["q"],
    async run(ctx, a) {
      const { body, projectName } = await filters(ctx, a);
      if (projectName) throw new Refused("There is no project with that name. Leave `project` out and ask again.");
      const [out, rows] = await Promise.all([ask(ctx, { ...body, includePrivate: ctx.settings.private }), all(ctx.db, ctx.sub, "ENTRY#", LIMITS.searchScan)]);
      const by = new Map(rows.map((r) => [r.id, wire(r)])), count = (list, name) => list.map((g) => ({ [name]: g[name] || "(none)", entries: g.count }));
      return { matchedBy: out.mode, quotes: out.quotes.map((q) => tidy({ id: q.id, date: when(by.get(q.id) || q), kind: q.kind, text: q.text, project: q.project, company: q.company })),
        matches: out.total, byMonth: count(out.byMonth, "month"), byProject: count(out.byProject, "project"), skills: count(out.skills, "name") };
    },
  },
  {
    name: "add_entry", title: "Add an entry", area: "log", writes: true,
    description: "Adds one entry to the work log: something the person worked on, learned or found hard, as they told it.",
    input: { text: text("What was done, in one to three plain sentences.", LIMITS.entryText), kind: KIND, date: text(`The day it happened, ${DAY}. Default: today.`), project: text("The project's name.", LIMITS.project),
      tags: texts("Short tags: letters, numbers and dashes.", LIMITS.tags), skills: texts("Skills it shows.", LIMITS.entrySkills), links: texts("Web addresses.", LIMITS.links), private: yes("true: only the person sees it.") }, required: ["text"],
    async run(ctx, a) {
      const { entry } = await entryWrite(ctx.full, { ...sent(a, ["text", "kind", "date", "skills", "links"]), tags: tagsIn(a.tags), ...(a.project ? await projectFields(ctx, a.project) : {}), ...ownPrivate(a) }, ctx.source);
      return { added: entryOut(entry, await work(ctx.full)) };
    },
    route: () => ["entry", {}],
  },
  {
    name: "update_entry", title: "Change an entry", area: "log", writes: true, destructive: true,
    description: "Changes the fields sent on one entry; the rest stay. `text` replaces the whole text and `tags`, `skills` and `links` the whole list.",
    input: { id: text("The entry's id."), text: text("The whole new text.", LIMITS.entryText), kind: KIND, date: text(DAY), project: text('The project\'s name. "" takes it off.', LIMITS.project),
      tags: texts("All its tags.", LIMITS.tags), skills: texts("All its skills.", LIMITS.entrySkills), links: texts("All its links.", LIMITS.links), private: yes("true: only the person sees it.") }, required: ["id"],
    async run(ctx, a) {
      if (typeof a.id !== "string" || !ID.test(a.id) || !(await get(ctx.db, ctx.sub, `ENTRY#${a.id}`))) throw new Refused(GONE);
      const f = { ...sent(a, ["text", "kind", "date", "skills", "links"]), ...(a.tags !== undefined ? { tags: tagsIn(a.tags) } : {}), ...(await projectFields(ctx, a.project)), ...ownPrivate(a) };
      if (!Object.keys(f).length) throw new Refused("Nothing to change.");
      const { entry } = await entryWrite(ctx.full, { id: a.id, ...f });
      return { changed: entryOut(entry, await work(ctx.full)) };
    },
    route: (a) => ["entry", { id: a.id }],
  },
  {
    name: "remove_entry", title: "Take back an entry", area: "log", writes: true, destructive: true,
    description: "Removes an entry that was added from Claude or another connected app in the last 24 hours, for example one added by mistake. Any other entry is removed in the app.",
    input: { id: text("The entry's id.") }, required: ["id"],
    async run(ctx, a) {
      const row = typeof a.id === "string" && ID.test(a.id) ? await get(ctx.db, ctx.sub, `ENTRY#${a.id}`) : null;
      if (!row) throw new Refused(GONE);
      if (!["claude", "api"].includes(row.source) || !(Date.now() - Date.parse(row.createdAt) < 86400000)) throw new Refused("Only an entry added from Claude or another connected app in the last 24 hours can be removed here. Remove others in the app.");
      await entryRemove(ctx.full, { id: a.id });
      return { removed: a.id };
    },
    route: (a) => ["entry-remove", { id: a.id }],
  },
];
