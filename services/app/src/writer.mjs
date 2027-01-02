// Help with writing (docs/writing.md): `GET writer` says what is left, `POST write` does one job of writer-tasks.mjs.
// A job runs only when a person presses for it, and answers a suggestion. Nothing is saved here and nothing is
// changed: the app shows it beside what was there, and the person takes it or not.
//
// What it may cost is held in four ways, and all of them count whether or not the limits of the plans are on:
//   the job    how much is sent and written back (writer-tasks.mjs)
//   the day    so many jobs a person, fewer of the heavy ones
//   the month  credits of the plan. The most a job can cost is taken first, in one step, and what it did not use given back
//   everybody  so many credits a day for the whole product (LIMITS.writerDay, or the setting WRITER_DAY)
// An answer we could not use costs the person nothing, up to LIMITS.writerMisses of them a month.
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";
import { SITECHAT_TABLE } from "./scope.mjs";
import { all, bump, get, page, today } from "./store.mjs";
import { mayLeave, work } from "./log.mjs";
import { redactor } from "./redact.mjs";
import { settingsWire } from "./mcp/settings.mjs";
import { measure } from "./usage.mjs";
import { CREDIT_USD } from "./plan-limits.mjs";
import { countMonth, creditsNow, giveBack, takeCredits, usedThisMonth } from "./plan-gate.mjs";
import { priceOf, tokensOf, writerOn } from "./model.mjs";
import { RULES, TASKS, isId, within } from "./writer-tasks.mjs";
import { voiceOf } from "./writer-words.mjs";

/** Credits for an amount of money: one for each started CREDIT_USD, at least one. */
export const creditsFor = (usd) => Math.max(1, Math.ceil(usd / CREDIT_USD - 1e-9));
export const mostOf = (task) => creditsFor(priceOf(TASKS[task].size, TASKS[task].sent, TASKS[task].most));
const COSTS = Object.fromEntries(Object.keys(TASKS).map((t) => [t, mostOf(t)]));

/** What a job may use to read the person's things. Each is read once, and only when a job asks for it. */
export function toolsFor(ctx) {
  const { db, sub } = ctx;
  let newest, settings;
  const known = () => (settings ||= Promise.all([get(db, sub, "CLAUDE"), work(ctx)]).then(([row, w]) => ({ w, names: redactor({ companies: w.companies, projects: w.projects, hide: settingsWire(row).hide, given: row?.names || {} }) })));
  const recent = () => (newest ||= Promise.all([page(db, sub, "ENTRY#", { limit: LIMITS.writerRecent }), known()]).then(([{ items }, { w }]) => items.filter((r) => mayLeave(r, w) && r.text).map((r) => r.text)));
  let names;
  return {
    ready: async () => { ({ names } = await known()); },
    hide: (text) => names.mask(text), show: (text) => names.unmask(text),
    /** The newest entries that may leave, as they are: hide them before they are sent. */
    recent,
    voice: async () => within(names.mask(voiceOf(await recent())), 330),
    /** The entries behind these ids that may leave, in this order. */
    async entries(ids) {
      const { w } = await known(), list = [...new Set(ids.filter(isId))].slice(0, LIMITS.writerLines + LIMITS.writerEntries);
      return (await Promise.all(list.map((id) => get(db, sub, `ENTRY#${id}`)))).filter((r) => r && mayLeave(r, w)).map((r) => ({ id: r.id, date: r.date, text: r.text || "" }));
    },
    /** The newest rows that may leave and have a day, for jobs that choose among them. */
    async log() {
      const [{ items }, { w }] = await Promise.all([page(db, sub, "ENTRY#", { limit: LIMITS.writerLog }), known()]);
      return items.filter((r) => r.date && r.text && mayLeave(r, w)).map((r) => ({ id: r.id, date: r.date, text: r.text, projectId: r.projectId || "", project: r.project || "", companyId: r.companyId || "" }));
    },
    /** Who they are, for jobs that look ahead: what they want, can do and are learning, and the jobs they saved. Never pay, strengths or notes. */
    async me() {
      const [profile, skills, jobs, { w }] = await Promise.all([get(db, sub, "PROFILE"), all(db, sub, "SKILL#", LIMITS.skills), all(db, sub, "JOB#", 20), known()]);
      return { role: profile?.targetRole || "", skills: skills.filter((s) => !s.wantToLearn).map((s) => s.name), learning: skills.filter((s) => s.wantToLearn).map((s) => s.name), asked: jobs.filter((j) => j.status !== "closed").map((j) => j.title), projects: w.projects.filter((p) => mayLeave({ projectId: p.id }, w)).map((p) => p.name) };
    },
    /** Their projects that may be named. */
    async projects() { const { w } = await known(); return w.projects.filter((p) => mayLeave({ projectId: p.id }, w)).map((p) => ({ id: p.id, name: p.name, companyId: p.companyId || "" })); },
    /** One project as it is kept, and refused like any text of it when it belongs to a confidential company. */
    async project(id) {
      const row = isId(id) ? await get(db, sub, `PROJECT#${id}`) : null;
      if (!row) throw new Refused("That project is no longer here.", 400);
      if (!mayLeave({ companyId: row.companyId, projectId: id }, (await known()).w)) throw new Refused("This project belongs to a confidential company, so it is never sent. You can still write it yourself.");
      return row;
    },
    /** Refuses a text that belongs to something private or confidential, whatever the app thought. */
    async mayLeave({ id, private: hidden, companyId, projectId }) {
      const { w } = await known(), row = isId(id) ? await get(db, sub, `ENTRY#${id}`) : null;
      if (hidden === true || (row && !mayLeave(row, w)) || !mayLeave({ companyId, projectId }, w)) throw new Refused("This is private or belongs to a confidential company, so it is never sent. You can still change it yourself.");
    },
  };
}

// ---- The whole product's day ----
const dayMost = () => { const n = Number(process.env.WRITER_DAY); return Number.isInteger(n) && n > 0 ? n : LIMITS.writerDay; };
export async function countAll(ctx, n, max = dayMost()) {
  try {
    await ctx.own().send(new UpdateCommand({ TableName: SITECHAT_TABLE, Key: { pk: "SEEN#writer", sk: today() }, UpdateExpression: "SET expiresAt = if_not_exists(expiresAt, :x) ADD #c :n",
      ...(max ? { ConditionExpression: "attribute_not_exists(#c) OR #c < :max" } : {}), ExpressionAttributeNames: { "#c": "credits" }, ExpressionAttributeValues: { ":n": n, ":x": Math.floor(Date.now() / 1000) + 2 * 86400, ...(max ? { ":max": max } : {}) } }));
    return true;
  } catch (err) { if (err?.name === "ConditionalCheckFailedException") return false; throw err; }
}

export async function writerRead(ctx) {
  if (!writerOn()) return { on: false };
  return { on: true, ...(await creditsNow(ctx)), costs: COSTS };
}

export async function write(ctx, body) {
  if (!writerOn() || !ctx.deps.model) throw new Refused("Help with writing is not switched on.");
  if (!Object.hasOwn(TASKS, body.task ?? "")) throw new Refused("Invalid request.", 400);
  const { db, sub } = ctx, task = TASKS[body.task], tools = toolsFor(ctx);
  await tools.ready();
  const { user, read, most: room = task.most } = await task.prepare(ctx, body, tools);
  const rules = task.rules || RULES, asks = tokensOf(rules) + tokensOf(user), longest = Math.min(room, task.most);
  if (asks > task.sent) throw new Refused("This is too long to work on at once. Try a part of it.");

  if (!(await bump(db, sub, "writes", LIMITS.writesPerDay)) || (task.size === "heavy" && !(await bump(db, sub, "writesHeavy", LIMITS.heavyWritesPerDay)))) throw new Refused("That is all the help with writing for today. It starts again tomorrow.", 429);
  const most = creditsFor(priceOf(task.size, asks, longest));   // the most this one can cost, never more than mostOf(task)
  await takeCredits(ctx, most);
  let used = 0;
  try {
    if (!(await countAll(ctx, most))) throw new Refused("Help with writing is resting until tomorrow. Nothing was used.", 429);
    const said = await ctx.deps.model({ size: task.size, system: rules, user, most: longest, ms: task.ms });
    const out = said.text === null ? null : read(said.text);
    measure("Written", { Task: body.task, Result: out ? "good" : said.text === null ? "none" : "unusable" });
    if (said.usd > 0) measure("WriterCost", { Size: task.size }, said.usd * 1000, "None");   // thousandths of a dollar
    const cost = Math.min(most, creditsFor(said.usd));
    if (!out) {
      const free = said.text === null || (await usedThisMonth(ctx, "misses")) < LIMITS.writerMisses;
      if (said.text !== null) await countMonth(ctx, "misses");
      if (!free) used = cost;
      if (!free) await giveBack(ctx, most - used);
      throw new Refused(said.text === null ? "We could not get an answer just now. Nothing was used. Try again in a minute." : `What came back was not true to your words, so we threw it away. ${free ? "Nothing was used." : `It used ${cost} ${cost === 1 ? "credit" : "credits"}.`} Try again, or change the text a little.`);
    }
    used = cost;
    return { task: body.task, ...out, credits: used, left: await giveBack(ctx, most - used) };
  } catch (err) {
    if (!used) await giveBack(ctx, most).catch(() => {});
    throw err;
  } finally {
    if (used && used < most) await countAll(ctx, used - most, 0).catch(() => {});
  }
}
