// One compact map of what the person has, for the start of a conversation. A part that is off, or empty,
// is simply not in it.
import { LIMITS } from "../limits.mjs";
import { kindNow } from "../check.mjs";
import { get, all, today } from "../store.mjs";
import { work, wire } from "../log.mjs";
import { skillsRead, companiesRead, jobsRead } from "../work.mjs";
import { goalsRead } from "../goals.mjs";
import { planRead } from "../plan.mjs";
import { watchesRead } from "../watch.mjs";
import { resumesRead } from "../rdocs.mjs";
import { profileWire, projectWire } from "../wires.mjs";
import { entryOut, when, tidy, short } from "./kit.mjs";
import { companyOut, projectOut } from "./projects.mjs";
import { planStepOut } from "./learning.mjs";
import { resumeOut } from "./resumes.mjs";

const tally = (list, of) => list.reduce((n, x) => { const k = of(x); n[k] = (n[k] || 0) + 1; return n; }, {});

export default [{
  name: "get_overview", title: "Overview", area: null,
  description: "A short map of everything in the person's Flexmywork: profile, counts, current companies and projects, skills, what they are learning, open goals, next steps of the plan, saved jobs, and the newest log entries.",
  input: {},
  async run(ctx) {
    const { areas, write } = ctx.settings, on = (area, read) => (areas[area] ? read(ctx) : null);
    const [row, w, rows, companies, skills, goals, plan, jobs, watches, resumes] = await Promise.all([get(ctx.db, ctx.sub, "PROFILE"), work(ctx), all(ctx.db, ctx.sub, "ENTRY#", LIMITS.searchScan),
      on("projects", companiesRead), on("learning", skillsRead), on("learning", goalsRead), on("learning", planRead), on("jobs", jobsRead), on("jobs", watchesRead), on("resumes", resumesRead)]);
    const me = profileWire(row), entries = rows.map(wire), open = goals?.goals.filter((g) => g.status === "open") || [];
    const days = entries.filter((e) => when(e) === e.date).map((e) => e.date).sort();   // only days that are really known
    const lately = new Map();   // project -> its newest entry, to say which projects are in use
    for (const e of entries) if (e.projectId && !(lately.get(e.projectId) > e.date)) lately.set(e.projectId, e.date);
    const current = w.projects.filter((p) => !p.end && p.status !== "shipped" && p.status !== "paused").sort((a, b) => (lately.get(b.id) || "").localeCompare(lately.get(a.id) || "") || a.name.localeCompare(b.name));
    return tidy({
      today: today(),
      canWrite: write ? "yes" : "no, reading only",
      switchedOff: Object.entries(areas).filter(([, v]) => !v).map(([a]) => a),
      profile: tidy({ name: me.name, headline: me.headline, wantsToBe: me.targetRole, place: me.place, about: short(me.about, 600), links: me.links, education: me.education.map((e) => tidy(e)) }),
      log: areas.log ? tidy({ entries: entries.length, byKind: tally(entries, (e) => kindNow(e.kind)), firstDay: days[0], lastDay: days.at(-1), newest: entries.slice(0, 5).map((e) => entryOut(e, w)) }) : null,
      companies: companies ? { total: companies.companies.length, now: companies.companies.filter((c) => !c.end).slice(0, 5).map(companyOut) } : null,
      projects: areas.projects ? { total: w.projects.length, current: current.slice(0, 10).map((p) => projectOut(projectWire(p), w)) } : null,
      skills: skills ? { total: skills.skills.length, learning: skills.skills.filter((s) => s.wantToLearn).map((s) => s.name).slice(0, 20), known: skills.skills.filter((s) => !s.wantToLearn).map((s) => s.name).slice(0, 40) } : null,
      goals: goals ? { total: goals.goals.length, open: open.slice(0, 5).map((g) => tidy({ id: g.id, title: g.title, target: g.target, done: `${g.steps.filter((s) => s.done).length} of ${g.steps.length} steps`, next: g.steps.find((s) => !s.done)?.text })) } : null,
      plan: plan ? tidy({ goal: plan.plan.goal.title, next: plan.plan.steps.filter((s) => !s.done).slice(0, 3).map(planStepOut) }) : null,
      jobs: jobs ? { total: jobs.jobs.length, byStatus: tally(jobs.jobs, (j) => j.status), newest: jobs.jobs.slice(0, 5).map((j) => tidy({ id: j.id, title: j.title, company: j.company, status: j.status })) } : null,
      dreamRoles: watches ? watches.watches.slice(0, 5).map((r) => tidy({ company: r.company, titles: r.titles })) : null,
      resumes: resumes ? resumes.resumes.slice(0, 5).map(resumeOut) : null,
    });
  },
}];
