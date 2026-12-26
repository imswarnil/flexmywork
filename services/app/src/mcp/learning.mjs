// Skills, goals and the plan for Claude.
import { LIMITS } from "../limits.mjs";
import { Refused, LEVELS, GOAL_STATUSES } from "../check.mjs";
import { skillsRead, skillWrite } from "../work.mjs";
import { goalsRead, goalWrite, goalStep } from "../goals.mjs";
import { planRead, planStep } from "../plan.mjs";
import { text, oneOf, texts, yes, tidy, short, paged, DAY, PAGE } from "./kit.mjs";

export const skillOut = (s) => tidy({ name: s.name, level: s.level, lastUsed: s.lastUsed, handsOn: s.handsOn || undefined });
export const goalOut = (g) => tidy({ id: g.id, title: g.title, why: short(g.why, 500), target: g.target, status: g.status, steps: g.steps.map((s) => ({ id: s.id, text: s.text, done: s.done })), skills: g.skills });
export const planStepOut = (s) => tidy({ id: s.id, title: s.title, reason: s.reason, done: s.done });

export default [
  {
    name: "get_learning", title: "Read skills and goals", area: "learning",
    description: "The person's skills with their level, the skills they want to learn, and their goals with steps.",
    input: { page: { ...PAGE, description: "Which page of goals, from 1." } },
    async run(ctx, a) {
      const [{ skills }, { goals }] = await Promise.all([skillsRead(ctx), goalsRead(ctx)]), { items, ...rest } = paged(goals, a.page, 10);
      return { ...(a.page > 1 ? {} : { learning: skills.filter((s) => s.wantToLearn).map(skillOut), skills: skills.filter((s) => !s.wantToLearn).map(skillOut) }), goals: items.map(goalOut), ...rest };
    },
  },
  {
    name: "get_plan", title: "Read the plan", area: "learning",
    description: "The person's career plan, made by fixed rules from their log, skills, goals and saved jobs: the goal, next steps with the reason for each, and skills asked for that the log does not show.",
    input: {},
    async run(ctx) {
      const { plan } = await planRead(ctx);
      return { goal: tidy(plan.goal), steps: plan.steps.map(planStepOut), missing: plan.missing.slice(0, 30).map((m) => tidy({ name: m.name, jobs: m.jobs, dreamRoles: m.watches, wantsToLearn: m.wantToLearn })),
        shown: plan.have.slice(0, 40).map((h) => tidy({ name: h.name, entries: h.count, lastUsed: h.lastUsed.slice(0, 7), level: h.level })) };
    },
  },
  {
    name: "save_skill", title: "Save a skill", area: "learning", writes: true, destructive: true,
    description: "Adds a skill, or changes the one with that name: its level, when it was last used, whether they used it in real work, or whether they are learning it. A skill being learned has no level.",
    input: { name: text("", LIMITS.skillName), level: oneOf(LEVELS), wantToLearn: yes("true: a skill they are learning."), handsOn: yes("true: used in real work. Only when the person says so."), lastUsed: text("yyyy-mm or yyyy.", 7) }, required: ["name"],
    async run(ctx, a) { const { skill } = await skillWrite(ctx.full, a); return { saved: { ...skillOut(skill), wantToLearn: skill.wantToLearn } }; },
    route: () => ["skill", {}],
  },
  {
    name: "save_goal", title: "Save a goal", area: "learning", writes: true, destructive: true,
    description: "Adds a goal, or with `id` changes the fields sent on that one; the rest stay. `steps` replaces the whole list: send a step's id to keep it and its tick.",
    input: { id: text("Leave out to add a new goal."), title: text("", LIMITS.goalTitle), why: text("", LIMITS.goalWhy), target: text(`The day to reach it by, ${DAY}. "" for none.`), status: oneOf(GOAL_STATUSES),
      steps: { type: "array", maxItems: LIMITS.goalSteps, items: { type: "object", required: ["text"], additionalProperties: false, properties: { id: text("The step's id, for one that is there."), text: text("", LIMITS.goalStep), done: yes("") } } }, skills: texts("Skills it needs.", LIMITS.goalSkills) },
    async run(ctx, a) { return { saved: goalOut((await goalWrite(ctx.full, a)).goal) }; },
    route: () => ["goal", {}],
  },
  {
    name: "tick_step", title: "Tick a step", area: "learning", writes: true, idempotent: true,
    description: "Marks one step of a goal, or one step of the plan, as done or not done.",
    input: { goalId: text("The goal's id, for a step of a goal."), stepId: text("The step's id."), done: yes("Default true.") }, required: ["stepId"],
    async run(ctx, a) {
      const done = a.done ?? true;
      if (a.goalId !== undefined) return { saved: goalOut((await goalStep(ctx.full, { id: a.goalId, stepId: a.stepId, done })).goal) };
      await planStep(ctx.full, { id: a.stepId, done });   // the whole plan is read there, so no other tick is lost
      const step = (await planRead(ctx)).plan.steps.find((s) => s.id === a.stepId);
      return { saved: step ? planStepOut(step) : { id: a.stepId, done } };
    },
    route: () => ["goal-step", {}],
  },
];
