// Finding, for an assistant that wants the right lines in as few calls as it can (memory.mjs does the looking):
//
//   get_evidence     everything a job asks for, held against the whole log, the projects and the resumes at once. One call, where asking
//                    for each point on its own would take a dozen; each entry is given once, however many points it answers.
//   search, fetch    the pair ChatGPT looks for by these names, with the shapes it reads (developers.openai.com/api/docs/mcp): results with an
//                    id, a title and an address, and one thing in full. Other assistants can use them as well.
//
// An id here says what it is of: "entry:...", "project:...", "resume:...", "job:...".
import { LIMITS } from "../limits.mjs";
import { Refused } from "../check.mjs";
import { ID, all, get } from "../store.mjs";
import { wire, work } from "../log.mjs";
import { asksOf, skillFinder, jobWords } from "../plan.mjs";
import { duties } from "../prepare.mjs";
import { jobRead, projectRead } from "../work.mjs";
import { resumesRead, resumeDocRead } from "../rdocs.mjs";
import { recall } from "../memory.mjs";
import { heldBack } from "./gate.mjs";
import { text, texts, whole, entryOut, tidy, short, when } from "./kit.mjs";
import { jobOut } from "./jobs.mjs";
import { resumePieces, resumeText } from "./resumes.mjs";

const APP = (process.env.APP_ORIGIN || "https://app.flexmywork.com").replace(/\/+$/, "");
const WHERE = { entry: "log?entry=", project: "projects?project=", resume: "resume?open=", job: "jobs?job=" };
const split = (id) => { const m = typeof id === "string" ? id.match(/^(entry|project|resume|job):(.+)$/) : null; return m && ID.test(m[2]) ? [m[1], m[2]] : null; };
const addressOf = (id) => { const [kind, own] = split(id); return `${APP}/${WHERE[kind]}${own}`; };
const one = (v) => String(v || "").replace(/\s+/g, " ").trim();   // on one line; a title is shortened by `short`, after names are replaced

/** The resumes used last, cut into pieces. */
async function resumes(ctx) {
  if (!ctx.settings.areas.resumes) return [];
  const [{ resumes: list }, held] = await Promise.all([resumesRead(ctx), heldBack(ctx)]);
  const docs = await Promise.all(list.slice(0, LIMITS.memoryResumes).map((r) => resumeDocRead(ctx, { id: r.id }).catch(() => null)));
  return docs.filter(Boolean).flatMap(({ resume }) => resumePieces(resume, held));
}
/** Saved jobs as pieces: found by the words of what they ask for, without an embedding (`plain`). Only their start is looked at, and none of it is answered. */
const jobs = async (ctx) => (ctx.settings.areas.jobs ? await all(ctx.db, ctx.sub, "JOB#") : []).map((j) => ({ id: `job:${j.id}`, plain: true, title: [j.title, j.company].filter(Boolean).join(", "), text: [...(j.requirements || []), j.text].filter(Boolean).join("\n").slice(0, 1200), day: j.createdAt?.slice(0, 10) || "" })).filter((p) => p.text);

/** What a job asks for, in its own words: its requirement lines, then the skills it names that none of those lines holds. */
async function asks(ctx, job) {
  const lines = duties(job), finder = skillFinder(await all(ctx.db, ctx.sub, "SKILL#"), (await work(ctx)).projects), low = lines.join("\n").toLowerCase();
  const skills = [...asksOf(finder, jobWords(job), job.company).values()].filter((name) => !low.includes(name.toLowerCase()));
  return [...lines, ...skills].slice(0, LIMITS.proofPoints);
}

const RESULT = { type: "object", properties: { id: { type: "string" }, title: { type: "string" }, url: { type: "string" } }, required: ["id", "title", "url"] };
export default [
  {
    name: "get_evidence", title: "Find proof for a job", area: "log",
    description: "Holds everything a saved job asks for, or your own list of points, against the log, projects and resumes in one call. For each point the best matches, or a gap. Use it first for a resume, a cover letter or an interview.",
    input: { jobId: text("A saved job's id."), points: texts("Or the points to look for, in plain words.", LIMITS.proofPoints), perPoint: whole("Default 3.", 1, LIMITS.proofEach) },
    async run(ctx, a) {
      if ((a.jobId === undefined) === (a.points === undefined)) throw new Refused("Send a jobId, or a list of points.");
      const job = a.jobId === undefined ? null : (await jobRead(ctx, { id: a.jobId })).job;
      const points = (job ? await asks(ctx, job) : Array.isArray(a.points) ? a.points.slice(0, LIMITS.proofPoints).filter((p) => typeof p === "string").map(one) : []).filter((p) => p.length > 1 && p.length <= LIMITS.requirementLength);
      if (!points.length) throw new Refused(job ? "This job was saved without its text. Ask the person for the posting and save it with save_job, or send points." : "Say at least one point.");
      if (a.perPoint !== undefined && (!Number.isInteger(a.perPoint) || a.perPoint < 1 || a.perPoint > LIMITS.proofEach)) throw new Refused(`\`perPoint\` is 1 to ${LIMITS.proofEach}.`);
      const [r, j] = await Promise.all([resumes(ctx), jobs(ctx)]), { mode, found, w } = await recall(ctx, points, { each: a.perPoint || 3, more: [...r, ...j], kinds: ["entry", "project", "resume"] }), things = new Map();
      for (const list of found) for (const m of list) if (!things.has(m.id)) things.set(m.id, m.entry ? { ...entryOut({ ...m.entry, links: [] }, w), text: short(m.text, LIMITS.proofText), id: m.id } : tidy({ id: m.id, title: m.title, text: short(m.text, LIMITS.proofText) }));
      return tidy({ job: job ? jobOut({ ...job, notes: "" }) : undefined, matchedBy: mode, points: points.map((asked, i) => ({ asked, ...(found[i].length ? { proof: found[i].map((m) => ({ id: m.id, match: Math.round(m.score * 100) })) } : { gap: true }) })), things: [...things.values()],
        note: "`match` is how alike the words or the meaning are, up to 100. Read each text and judge for yourself whether it proves the point." });
    },
  },
  {
    name: "search", title: "Search everything", area: "log", shaped: true,
    description: "Searches the log, projects, resumes and saved jobs at once, by meaning and by words. Gives an id, a title and a link for each match; read one with fetch.",
    input: { query: text("What to look for.", LIMITS.searchQuery) }, required: ["query"],
    output: { type: "object", properties: { results: { type: "array", items: RESULT } }, required: ["results"] },
    async run(ctx, a) {
      if (typeof a.query !== "string" || !a.query.trim() || a.query.length > LIMITS.searchQuery) throw new Refused(`Say what to look for, in up to ${LIMITS.searchQuery} characters.`);
      const [r, j] = await Promise.all([resumes(ctx), jobs(ctx)]), { found: [list] } = await recall(ctx, [a.query.trim()], { each: 10, more: [...r, ...j] });
      return { results: list.map((m) => ({ id: m.id, title: short(m.entry ? `${when(m.entry)}: ${one(m.text)}` : m.title, 120), url: addressOf(m.id) })) };
    },
  },
  {
    name: "fetch", title: "Read one thing in full", area: "log", shaped: true,
    description: "One entry, project, resume or saved job in full, by the id that search or get_evidence gave.",
    input: { id: text('Like "entry:..." or "project:...".') }, required: ["id"],
    output: { type: "object", properties: { ...RESULT.properties, text: { type: "string" }, metadata: { type: "object" } }, required: ["id", "title", "text", "url"] },
    async run(ctx, a) {
      const at = split(a.id);
      if (!at) throw new Refused("Use an id that search or get_evidence gave.");
      const [kind, id] = at, w = await work(ctx), out = (title, body, metadata) => ({ id: a.id, title: short(one(title), 120), text: short(body, 20000) ?? "", url: addressOf(a.id), metadata: tidy(metadata) });
      if (kind === "entry") {
        const row = await get(ctx.db, ctx.sub, `ENTRY#${id}`);
        if (!row) throw new Refused("That entry is not in the log you can read.");
        const e = entryOut(wire(row), w);
        return out(`${e.date}: ${e.text}`, e.text, { kind: e.kind, date: e.date, project: e.project, company: e.company, skills: e.skills?.join(", ") });
      }
      if (kind === "project") {
        const { project: p } = await projectRead(ctx, { id });
        const list = (title, v) => (v?.length ? `${title}: ${v.join(". ")}` : "");
        return out(p.name, [p.about, p.summary, p.problem && `The problem: ${p.problem}`, list("What was done", p.highlights), list("Features", p.features), p.outcome && `What changed: ${p.outcome}`, p.learned && `Learned: ${p.learned}`, list("Built with", p.tech)].filter(Boolean).join("\n"),
          { role: p.role, start: p.start, end: p.end, status: p.status, company: w.companies.find((c) => c.id === p.companyId)?.name });
      }
      if (kind === "resume") { const { resume } = await resumeDocRead(ctx, { id }); return out(resume.name, resumeText(resume.doc, await heldBack(ctx)) || "(empty)", { changed: resume.updatedAt?.slice(0, 10) }); }
      const { job: j } = await jobRead(ctx, { id });
      return out([j.title, j.company].filter(Boolean).join(", "), [...(j.requirements || []), j.text].filter(Boolean).join("\n"), { status: j.status, place: j.place, posting: j.url });
    },
  },
];
