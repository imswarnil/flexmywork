// Companies and projects for Claude. What keeps a name hidden cannot be undone from here: a confidential
// company stays confidential, keeps its name and keeps its projects. Those changes are made in the app.
import { LIMITS } from "../limits.mjs";
import { Refused, PROJECT_STATUSES, PROJECT_KINDS } from "../check.mjs";
import { ID, get } from "../store.mjs";
import { work } from "../log.mjs";
import { companyWrite, projectWrite, projectRead, companiesRead, byName } from "../work.mjs";
import { companyWire, projectWire } from "../wires.mjs";
import { text, oneOf, texts, yes, whole, entryOut, when, sent, tidy, short, paged, MONTH, PAGE } from "./kit.mjs";

const IN_APP = "That company is confidential. Its name, and which projects are its own, are changed in the app only.";
export const companyOut = (c) => tidy({ id: c.id, name: c.name, role: c.role, industry: c.industry, place: c.place, start: c.start, end: c.end || (c.start ? "now" : ""), confidential: c.confidential });
export const projectOut = (p, w) => tidy({ id: p.id, name: p.name, company: w.companies.find((c) => c.id === p.companyId)?.name, side: !p.companyId, kind: p.kind, status: p.status, role: p.role, start: p.start, end: p.end, tech: p.tech, summary: short(p.summary || p.about, 200) });

export default [
  {
    name: "list_projects", title: "List projects and companies", area: "projects",
    description: "Lists the companies the person has worked at and their projects, side projects included, with ids.",
    input: { page: PAGE },
    async run(ctx, a) {
      const w = await work(ctx), list = paged([...w.projects].sort(byName), a.page, 40);
      const { items, ...rest } = list;
      return { ...(a.page > 1 ? {} : { companies: (await companiesRead(ctx)).companies.map(companyOut) }), projects: items.map((p) => projectOut(projectWire(p), w)), ...rest };
    },
  },
  {
    name: "get_project", title: "Read one project", area: "projects",
    description: "One project in full: what it is, the person's part, highlights, the problem, what changed and by how much, links, and its newest log entries.",
    input: { id: text("The project's id.") }, required: ["id"],
    async run(ctx, a) {
      const { project: p, company, entries } = await projectRead(ctx, { id: a.id }), w = await work(ctx);
      const days = entries.latest.map(when);
      return { project: { ...projectOut(p, w), ...tidy({ summary: p.summary, about: p.about, problem: p.problem, features: p.features, learned: p.learned, highlights: p.highlights, outcome: p.outcome, results: p.results.map(({ entryId, ...r }) => tidy(r)), teamSize: p.teamSize, links: p.linkList.map((l) => tidy(l)) }) },
        company: company ? companyOut(company) : undefined, entries: tidy({ count: entries.count, newest: days[0], latest: entries.latest.map((e) => entryOut(e, w)) }) };
    },
  },
  {
    name: "save_project", title: "Save a project", area: "projects", writes: true, destructive: true,
    description: "Adds a project, or with `id` changes the fields sent on that one; the rest stay. A list that is sent replaces the whole list.",
    input: { id: text("Leave out to add a new project."), name: text("", LIMITS.projectName), companyId: text("The company's id. Without one it is a side project."), about: text("What it is.", LIMITS.projectAbout), summary: text("One line.", LIMITS.projectSummary),
      role: text("The person's part in it.", LIMITS.projectRole), status: oneOf(PROJECT_STATUSES), kind: oneOf(PROJECT_KINDS), problem: text("What was wrong or missing.", LIMITS.projectStory), features: texts("What it does, a line each.", LIMITS.projectFeatures), learned: text("What the person learned, in their words.", LIMITS.projectStory), start: text(MONTH), end: text(MONTH), highlights: texts("What was done, a line each.", LIMITS.projectHighlights),
      outcome: text("What came of it.", LIMITS.projectOutcome), teamSize: whole("How many people.", 1, LIMITS.projectTeam), tech: texts("Tools and languages.", LIMITS.tech), links: texts("Web addresses.", LIMITS.projectLinks) },
    async run(ctx, a) {
      if (a.id !== undefined) {
        const w = await work(ctx.full), old = w.projects.find((p) => p.id === a.id);
        if (old && w.secret.has(old.id) && ((a.companyId !== undefined && a.companyId !== old.companyId) || (a.name !== undefined && a.name !== old.name))) throw new Refused(IN_APP);
      }
      const { project } = await projectWrite(ctx.full, a);
      return { saved: projectOut(project, await work({ ...ctx.full, work: undefined })) };
    },
    route: () => ["project", {}],
  },
  {
    name: "save_company", title: "Save a company", area: "projects", writes: true, destructive: true,
    description: "Adds a company the person worked at, or with `id` changes the fields sent on that one; the rest stay.",
    input: { id: text("Leave out to add a new company."), name: text("", LIMITS.companyName), role: text("The person's job there.", LIMITS.role), industry: text("", LIMITS.industry), place: text("", LIMITS.place), start: text(MONTH), end: text(`${MONTH}. "" for now.`),
      confidential: yes("true: its name is hidden outside the app from now on.") },
    async run(ctx, a) {
      if (a.confidential === false) throw new Refused("Only the person can make a company not confidential, in the app.");
      if (typeof a.id === "string" && ID.test(a.id) && a.name !== undefined) {
        const old = await get(ctx.full.db, ctx.sub, `COMPANY#${a.id}`);
        if (old?.confidential === true && old.name !== a.name) throw new Refused(IN_APP);
      }
      const { company } = await companyWrite(ctx.full, a);
      return { saved: companyOut(companyWire(company)) };
    },
    route: () => ["company", {}],
  },
];
