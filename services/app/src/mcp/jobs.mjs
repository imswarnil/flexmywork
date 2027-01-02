// Saved jobs, dream roles and getting ready for an interview, for Claude. Nothing here opens a web page.
import { LIMITS } from "../limits.mjs";
import { Refused, STATUSES, CHECKS } from "../check.mjs";
import { work } from "../log.mjs";
import { jobsRead, jobRead, jobWrite } from "../work.mjs";
import { watchesRead, watchWrite } from "../watch.mjs";
import { alertsRead } from "../alerts.mjs";
import { prepareRead, prepareNote } from "../prepare.mjs";
import { text, oneOf, texts, yes, whole, entryOut, sent, tidy, short, part, paged, PAGE } from "./kit.mjs";

export const jobOut = (j) => tidy({ id: j.id, title: j.title, company: j.company, place: j.place, status: j.status, url: j.url, saved: j.createdAt?.slice(0, 10), notes: short(j.notes, 200) });
export const dreamOut = (r) => tidy({ id: r.id, company: r.company, titles: r.titles, keywords: r.keywords, url: r.url, lastChecked: r.lastChecked?.slice(0, 10),
  openings: r.findings.filter((f) => f.match).slice(0, 5).map((f) => tidy({ title: f.title, url: f.url, firstSeen: f.firstSeen })) });

/** What a job alert found: the openings, never their whole text. */
export const alertOut = (r) => tidy({ titles: r.titles, country: r.country, lastChecked: r.lastChecked?.slice(0, 10),
  openings: r.findings.slice(0, 5).map((f) => tidy({ title: f.title, company: f.company, place: f.place, url: f.url, firstSeen: f.firstSeen, have: f.have, missing: f.missing })) });

export default [
  {
    name: "list_jobs", title: "List saved jobs and followed companies", area: "jobs",
    description: "Lists the jobs the person saved with their status, the companies they follow with the openings that fit them, and what their job alerts found, with the skills their log shows and lacks for each.",
    input: { status: oneOf(STATUSES), page: PAGE },
    async run(ctx, a) {
      if (a.status !== undefined && !STATUSES.includes(a.status)) throw new Refused("Unknown status.");
      const [{ jobs }, { watches }, { alerts }] = await Promise.all([jobsRead(ctx), watchesRead(ctx), alertsRead(ctx)]), { items, ...rest } = paged(jobs.filter((j) => !a.status || j.status === a.status), a.page, 25);
      return { jobs: items.map(jobOut), ...rest, ...(a.page > 1 ? {} : { dreamRoles: watches.map(dreamOut), alerts: alerts.map(alertOut) }) };
    },
  },
  {
    name: "get_job", title: "Read one saved job", area: "jobs",
    description: "One saved job in full: its posting text, requirements and the person's notes. A long posting comes in parts.",
    input: { id: text("The job's id."), part: whole("Which part of the text, from 1.", 1, 50) }, required: ["id"],
    async run(ctx, a) { const { job: j } = await jobRead(ctx, { id: a.id }); return { job: { ...jobOut(j), ...tidy({ notes: j.notes, requirements: j.requirements, text: part(j.text, 8000, a.part) }) } }; },
  },
  {
    name: "save_job", title: "Save a job", area: "jobs", writes: true, destructive: true,
    description: "Saves a job, or with `id` changes the fields sent on that one, such as its status or notes; the rest stay.",
    input: { id: text("Leave out to save a new job."), title: text("", LIMITS.jobTitle), company: text("", LIMITS.jobCompany), place: text("", LIMITS.jobPlace), url: text("The posting's web address.", LIMITS.linkLength), status: oneOf(STATUSES),
      text: text("The posting's own words.", LIMITS.pageText), requirements: texts("What it asks for, a line each.", LIMITS.requirements), notes: text("The person's notes. Replaces what is there.", LIMITS.jobNotes) },
    async run(ctx, a) { return { saved: jobOut((await jobWrite(ctx.full, a)).job) }; },
    route: () => ["job", {}],
  },
  {
    name: "save_dream_role", title: "Follow a company", area: "jobs", writes: true, destructive: true,
    description: "Adds a company the person wants to work at with the titles they want there, or with `id` changes the fields sent on that one.",
    input: { id: text("Leave out to add one."), company: text("", LIMITS.watchCompany), url: text("Its careers page.", LIMITS.linkLength), titles: texts("Titles wanted.", LIMITS.watchTitles), keywords: texts("Words to look for.", LIMITS.watchKeywords) },
    async run(ctx, a) { return { saved: dreamOut((await watchWrite(ctx.full, a)).watch) }; },
    route: () => ["watch", {}],
  },
  {
    name: "get_preparation", title: "Read interview preparation", area: "jobs",
    description: "For one saved job: what it asks for as themes, the log entries that answer each, the themes with none, the person's notes and a checklist.",
    input: { jobId: text("The job's id.") }, required: ["jobId"],
    async run(ctx, a) {
      const { prepare: p } = await prepareRead(ctx, { jobId: a.jobId }), w = await work(ctx);
      return { job: tidy(sent(p.job, ["id", "title", "company", "status"])), themes: p.themes.map((t) => tidy({ id: t.id, question: t.question, note: t.note, entries: t.evidence.map((x) => entryOut(x.entry, w)), gap: !t.evidence.length })),
        checklist: p.checklist, note: p.note || undefined };
    },
  },
  {
    name: "save_preparation", title: "Save interview preparation", area: "jobs", writes: true, destructive: true,
    description: 'Saves the person\'s own note for one theme of a job\'s preparation (or "general"), or ticks a line of its checklist. A note replaces the one there.',
    input: { jobId: text("The job's id."), themeId: text('A theme\'s id, or "general".'), note: text("", LIMITS.prepNote), check: oneOf(CHECKS, "A line of the checklist."), done: yes("For the checklist. Default true.") }, required: ["jobId"],
    async run(ctx, a) {
      if ((a.check === undefined) === (a.note === undefined)) throw new Refused("Send a note with its themeId, or a line of the checklist.");
      await prepareNote(ctx.full, a.check !== undefined ? { jobId: a.jobId, check: a.check, done: a.done ?? true } : { jobId: a.jobId, themeId: a.themeId ?? "general", note: a.note });
      return { saved: a.check !== undefined ? { check: a.check, done: a.done ?? true } : { themeId: a.themeId ?? "general", note: a.note } };
    },
    route: () => ["prepare-note", {}],
  },
];
