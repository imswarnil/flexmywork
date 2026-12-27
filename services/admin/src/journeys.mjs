// Email journeys: a few emails that go out by themselves when something happens to a person. The token and
// group are checked in handler.mjs; the timer (infra/create-admin-schedule.sh) calls `tick` every 15 minutes.
//
//   #journey#<id>              name, on, kind, topic, trigger, conditions, steps, startedAt, includeExisting, counts
//   #run#<journey>#<email>     where one person is: state, step, dueAt, claims (the steps already sent)
//   #journeys                  ids of the ones that are on, and when the timer last looked
//
// The rules that keep this safe:
//   - A send is claimed in the table before it goes out (`claims` on the run). Two timers at once, or a timer
//     called twice, cannot send one step twice. If the function dies in between, the email is missed, not doubled.
//   - One journey email per person in 24 hours, claimed on the person's own row, over all journeys. The same
//     write checks that they are still on the list, at that moment.
//   - Turning a journey on starts from now. People who fit already are left alone unless the owner chose them.
//   - Marketing goes only to `active` people who chose the topic. Nobody who unsubscribed gets anything.
//   - While the main email switch is off, nothing is sent and nobody moves on.
import { ALL_SEGMENTS, ALL_TOPICS } from "../../api/src/topics.mjs";
import { GetAccountCommand } from "@aws-sdk/client-sesv2";
import { PERSONAL } from "./letter.mjs";
import { draw, getTemplate, personFields } from "./templates.mjs";
import { daysSince, ensureRow, everyone, personKey } from "./users.mjs";
import { bad, DAY, deliver, drop, each, emailStopped, gone, isTime, known, leaveLink, line, newId, no, noteMail, ok, row, rowsOf, save, ses } from "./kit.mjs";

export const LIMITS = { perRun: 40, perPersonDays: 1, steps: 20 };
const MAX = 50, MAX_CONDITIONS = 10, MAX_ENTER = 500, RUN_MS = 20000, GAP_MS = Number(process.env.JOURNEY_GAP_MS ?? 110), ID = /^[a-z0-9-]{4,40}$/, HOUR = 3600000;
export const TRIGGERS = { joined: ["Joined the list", ""], account: ["Got an account", ""], never: ["Has an account and never opened the app", "days"], away: ["Not seen for a while", "days"], caseClosed: ["A case was closed", ""], notePinned: ["Wrote in the guestbook", ""], label: ["Got a label or tag", "label"] };
const FIELDS = {
  status: ["On the list", "choice", ["active", "unsubscribed", "none"]], plan: ["Plan", "choice", ["free", "plus", "premium"]], account: ["Has an account", "choice", ["yes", "no"]], topic: ["Chose the topic", "choice", ALL_TOPICS], label: ["Has the label or tag", "text"], tag: ["Has the tag", "text"],
  country: ["Country", "text"], source: ["Joined from", "text"], daysSinceJoined: ["Days since they joined", "number"], daysSinceSeen: ["Days since they opened the app", "number"], daysSinceAccount: ["Days since they got an account", "number"], opens: ["Days they opened the app", "number"], entries: ["Entries they saved", "number"],
};
// Three that come ready, all off. They have no row until they are changed or turned on.
const READY = {
  "ready-open-the-app": { name: "Signed up, never opened the app", kind: "service", topic: "product", trigger: { type: "never", days: 3 }, conditions: { match: "all", list: [] }, steps: [{ id: "send1", type: "send", template: "open-the-app" }] },
  "ready-first-tip": { name: "After joining the list", kind: "marketing", topic: "tips", trigger: { type: "joined" }, conditions: { match: "all", list: [] }, steps: [{ id: "wait1", type: "wait", days: 3 }, { id: "send1", type: "send", template: "first-tip" }] },
  "ready-come-back": { name: "A month away", kind: "marketing", topic: "tips", trigger: { type: "away", days: 30 }, conditions: { match: "all", list: [{ field: "entries", op: "over", value: 0 }] }, steps: [{ id: "send1", type: "send", template: "come-back" }] },
};

// ---- What a journey may hold ----
const whole = (v, min, max) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.max(min, Math.min(max, Math.round(Number(v)))) : null);
function cleanCondition(c) {
  const f = Object.hasOwn(FIELDS, c?.field || "") && FIELDS[c.field];
  if (!f) return null;
  if (f[1] === "number") { const value = whole(c.value, 0, 100000); return ["over", "under"].includes(c.op) && value !== null ? { field: c.field, op: c.op, value } : null; }
  const value = line(c.value, 40);
  return ["is", "not"].includes(c.op) && value && (f[1] === "text" || f[2].includes(value)) ? { field: c.field, op: c.op, value } : null;
}
const freshId = (used) => { let id; do id = `s${newId(3)}`; while (used.has(id)); used.add(id); return id; };
/** The journey as it is kept, or { error } with what to put right. */
function clean(b) {
  const name = line(b.name, 60), t = b.trigger || {}, used = new Set();
  if (name.length < 2) return { error: "Give the journey a name." };
  if (!Object.hasOwn(TRIGGERS, t.type || "")) return { error: "Choose what starts the journey." };
  const trigger = { type: t.type }, needs = TRIGGERS[t.type][1];
  if (needs === "days") { trigger.days = whole(t.days, 1, 365); if (trigger.days === null) return { error: "Say after how many days it starts." }; }
  if (needs === "label") { trigger.label = line(t.label, 24); if (!trigger.label) return { error: "Choose the label that starts it." }; }
  const given = Array.isArray(b.conditions?.list) ? b.conditions.list : [], list = given.map(cleanCondition);
  if (list.length > MAX_CONDITIONS) return { error: `Keep ${MAX_CONDITIONS} conditions at most.` };
  if (list.some((c) => !c)) return { error: "One of the conditions is not finished." };
  if (!Array.isArray(b.steps) || b.steps.length > LIMITS.steps) return { error: `A journey has ${LIMITS.steps} steps at most.` };
  const steps = [];
  for (const s of b.steps) {
    const id = /^[a-z0-9]{2,12}$/.test(s?.id || "") && !used.has(s.id) ? s.id : freshId(used);
    used.add(id);
    if (s?.type === "wait") { const days = whole(s.days ?? 0, 0, 365) || 0, hours = whole(s.hours ?? 0, 0, 23) || 0; if (!days && !hours) return { error: "A wait needs days or hours." }; steps.push({ id, type: "wait", ...(days ? { days } : {}), ...(hours ? { hours } : {}) }); }
    else if (s?.type === "send") { if (!ID.test(s.template || "")) return { error: "Choose a template for each email." }; steps.push({ id, type: "send", template: s.template }); }
    else if (s?.type === "label") { const label = line(s.label, 24); if (!label || !["add", "remove"].includes(s.do)) return { error: "Choose the label to add or remove." }; steps.push({ id, type: "label", do: s.do, label }); }
    else if (s?.type === "stopif") { const c = cleanCondition(s); if (!c) return { error: "A stop needs a finished condition." }; steps.push({ id, type: "stopif", ...c }); }
    else return { error: "One of the steps is not known." };
  }
  return { name, kind: b.kind === "service" ? "service" : "marketing", topic: ALL_TOPICS.includes(b.topic) ? b.topic : "product", trigger, conditions: { match: b.conditions?.match === "any" ? "any" : "all", list }, steps };
}
const countOf = (r, k) => Math.max(0, r?.[k] || 0);
const shape = (id, r) => {
  const entered = countOf(r, "nEntered"), finished = countOf(r, "nFinished"), stopped = countOf(r, "nStopped"), steps = r.steps || [];
  return { id, name: r.name, on: r.on === true, kind: r.kind, topic: r.topic, trigger: r.trigger, conditions: r.conditions, steps, includeExisting: r.includeExisting === true, startedAt: r.startedAt || null, ready: Object.hasOwn(READY, id), updatedAt: r.updatedAt || null,
    counts: { entered, going: Math.max(0, entered - finished - stopped), finished, stopped, sent: countOf(r, "nSent"), steps: Object.fromEntries(steps.map((s) => [s.id, countOf(r, `n_${s.id}`)])) } };
};
export async function getJourney(id) {
  if (typeof id !== "string" || !ID.test(id)) return null;
  const r = await row(`#journey#${id}`);
  return r ? shape(id, r) : Object.hasOwn(READY, id) ? shape(id, READY[id]) : null;
}
export async function journeyRows() {
  const saved = (await rowsOf("#journey#")).map((r) => shape(r.id, r)), have = new Set(saved.map((j) => j.id));
  return [...saved.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))), ...Object.keys(READY).filter((id) => !have.has(id)).map((id) => shape(id, READY[id]))];
}
/** The names of the journeys that send this template. */
export const sending = async (template) => (await journeyRows()).filter((j) => j.steps.some((s) => s.type === "send" && s.template === template)).map((j) => j.name);

// ---- Who fits ----
const has = (p, label) => p.tags.includes(label) || p.segments.includes(label);
function holds(p, c, now) {
  const num = { daysSinceJoined: () => daysSince(p.joined, now), daysSinceSeen: () => daysSince(p.lastSeenAt || p.openedAt, now), daysSinceAccount: () => daysSince(p.accountMade, now), opens: () => p.opens, entries: () => p.entries }[c.field];
  if (num) { const v = num(); return v !== null && (c.op === "over" ? v > c.value : v < c.value); }   // what we do not know fits neither side
  const yes = { status: () => p.status === c.value, plan: () => p.plan === c.value, account: () => (p.account || p.raw?.accountId ? "yes" : "no") === c.value, topic: () => p.topics.includes(c.value), label: () => has(p, c.value), tag: () => p.tags.includes(c.value),
    country: () => p.country.toUpperCase() === c.value.toUpperCase(), source: () => p.source === c.value }[c.field]();
  return c.op === "is" ? yes : !yes;
}
const fitsAll = (p, { match, list }, now) => !list.length || (match === "any" ? list.some((c) => holds(p, c, now)) : list.every((c) => holds(p, c, now)));
// labels the public side puts on happen at a moment that is on the row already
const labelTime = (p, label) => p.raw?.labelAt?.[label] || { wall: p.raw?.noteAt, player: p.raw?.scoreAt, waitlist: p.joinedList, user: p.accountMade }[label] || "";
const after = (t, days, now) => { if (!isTime(t)) return null; const at = Date.parse(t) + days * DAY; return at <= now ? new Date(at).toISOString() : null; };
/** When the thing that starts the journey happened to this person: a time, "" when it did but nobody wrote down when, or null when it did not. */
function moment(p, t, now) {
  const time = (v) => (isTime(v) ? v : null);
  if (t.type === "joined") return p.status === "active" ? time(p.joinedList) : null;
  if (t.type === "account") return p.account || p.raw?.accountId ? time(p.accountMade) : null;
  if (t.type === "never") return ["never", "invited"].includes(p.stage) ? after(p.accountMade, t.days, now) : null;
  if (t.type === "away") return after(p.lastSeenAt, t.days, now);
  if (t.type === "caseClosed") return time(p.lastClosedAt);
  if (t.type === "notePinned") return p.note ? time(p.raw?.noteAt) : null;
  return has(p, t.label) ? labelTime(p, t.label) : null;
}
/** Why this person may not be written to by this journey, or "". */
function blocked(p, j) {
  if (p.status === "unsubscribed") return "They unsubscribed.";
  if (p.account === "disabled") return "Their account is disabled.";
  if (j.kind !== "marketing") return "";
  if (p.status !== "active" || !p.raw?.token) return "They are not on the list.";
  return p.topics.includes(j.topic) ? "" : "They did not choose this topic.";
}
const enters = (p, j, now, all) => { if (blocked(p, j) || !fitsAll(p, j.conditions, now)) return false; const at = moment(p, j.trigger, now); return at !== null && (all || (at !== "" && at > (j.startedAt || "9"))); };

// ---- The console's side ----
export async function journeysRead() {
  const [journeys, meta, stopped] = await Promise.all([journeyRows(), row("#journeys"), emailStopped()]), lastAt = meta?.lastAt || null, late = !lastAt || Date.now() - Date.parse(lastAt) > HOUR;
  return ok({ journeys, triggers: Object.entries(TRIGGERS).map(([id, [name, needs]]) => ({ id, name, needs })), fields: Object.entries(FIELDS).map(([id, [name, kind, choices]]) => ({ id, name, kind, ...(choices ? { choices } : {}) })),
    timer: { lastAt, sent: meta?.lastSent || 0, note: !lastAt ? "The timer has not run yet, so no journey can send." : late ? "The timer has not run for an hour. Nothing goes out until it does." : "We look every 15 minutes." }, limits: LIMITS, emailStopped: stopped });
}
export async function journeySave(body) {
  const j = clean(body);
  if (j.error) return bad(j.error);
  const old = body.id ? await getJourney(body.id) : null;
  if (body.id && !old) return bad("Unknown journey.");
  if (!old && (await journeyRows()).length >= MAX) return no(`Keep ${MAX} journeys at most.`);
  if (old?.on) { const problem = await ready(j); if (problem) return no(problem); }
  const id = old?.id || newId(), at = new Date().toISOString();
  return ok({ journey: shape(id, await save(`#journey#${id}`, { ...j, updatedAt: at, on: old?.on === true, ...(old ? {} : { createdAt: at }) })) });
}
async function ready(j) {
  if (!j.steps.length) return "Add a step first.";
  for (const s of j.steps) if (s.type === "send") { const t = await getTemplate(s.template); if (!t || t.archived) return "One of the templates is gone. Choose another one."; if (PERSONAL.includes(t.kind)) return `The template ${t.name} is a letter you write yourself. Choose one made for a journey.`; if (!t.body || !t.subject) return `The template ${t.name} has no subject or no words.`; }
  return "";
}
export async function journeySwitch(body) {
  const j = await getJourney(body.id);
  if (!j) return bad("Unknown journey.");
  if (typeof body.on !== "boolean") return bad("Say on or off.");
  if (!body.on) {
    await save("#journeys", {}, { take: { ids: new Set([j.id]) } });
    return ok({ journey: shape(j.id, await save(`#journey#${j.id}`, { ...bare(j), on: false, updatedAt: new Date().toISOString() })), waiting: 0 });
  }
  const problem = await ready(j);
  if (problem) return no(problem);
  const all = body.includeExisting === true, now = Date.now(), started = new Date(now).toISOString();
  const runs = all ? new Set((await rowsOf(`#run#${j.id}#`)).map((r) => r.id)) : null, waiting = all ? (await everyone()).people.filter((p) => !runs.has(p.email) && enters(p, j, now, true)).length : 0;
  const kept = await save(`#journey#${j.id}`, { ...bare(j), on: true, includeExisting: all, startedAt: started, updatedAt: started });
  await save("#journeys", {}, { add: { ids: new Set([j.id]) } });
  return ok({ journey: shape(j.id, kept), waiting });
}
const bare = ({ name, kind, topic, trigger, conditions, steps }) => ({ name, kind, topic, trigger, conditions, steps });
export async function journeyCopy(body) {
  const j = await getJourney(body.id);
  return j ? journeySave({ ...bare(j), name: `${j.name} copy`.slice(0, 60) }) : bad("Unknown journey.");
}
export async function journeyRemove(body) {
  const j = await getJourney(body.id);
  if (!j) return bad("Unknown journey.");
  if (j.on) return no("Turn the journey off first.");
  // One that comes ready keeps its runs: it is the same journey when it is turned on again, and nobody gets it twice.
  if (!j.ready) await each(await rowsOf(`#run#${j.id}#`), 10, (r) => drop(`#run#${j.id}#${r.id}`));
  await drop(`#journey#${j.id}`);
  return ok({});
}
const says = async (s) => (s.type === "wait" ? `Wait ${[s.days && `${s.days} ${s.days === 1 ? "day" : "days"}`, s.hours && `${s.hours} ${s.hours === 1 ? "hour" : "hours"}`].filter(Boolean).join(" and ")}` : s.type === "send" ? `Send "${(await getTemplate(s.template))?.name || "a template that is gone"}"` : s.type === "label" ? `${s.do === "add" ? "Add" : "Remove"} the label ${s.label}` : `Stop if ${FIELDS[s.field][0].toLowerCase()} ${{ is: "is", not: "is not", over: "is over", under: "is under" }[s.op]} ${s.value}`);
/** A dry run: who fits now, and what would happen to one person if they came in today. Nothing is sent or saved. */
export async function journeyTry(body) {
  let j = await getJourney(body.id);
  if (body.journey && typeof body.journey === "object") { const c = clean(body.journey); if (c.error) return bad(c.error); j = { ...j, ...c }; }
  if (!j) return bad("Unknown journey.");
  const now = Date.now(), { people } = await everyone(), hit = people.filter((p) => enters(p, j, now, true)), email = body.email ? personKey(body.email) : null;
  let person = null;
  if (body.email) {
    const p = people.find((x) => x.email === email);
    if (!p) return bad("Unknown person.");
    const why = [], stop = blocked(p, j), at = moment(p, j.trigger, now), had = j.id && await row(`#run#${j.id}#${p.email}`);
    if (stop) why.push(stop);
    if (at === null) why.push("What starts the journey has not happened to them.");
    if (!fitsAll(p, j.conditions, now)) why.push("They do not fit the conditions.");
    if (had) why.push("They have been in this journey already.");
    let clock = now, last = isTime(p.raw?.journeyMailAt) ? Date.parse(p.raw.journeyMailAt) : 0, going = !why.length;
    const steps = [];
    for (const s of j.steps) {
      if (s.type === "wait") clock += (s.days || 0) * DAY + (s.hours || 0) * HOUR;
      if (s.type === "send") { clock = Math.max(clock, last + LIMITS.perPersonDays * DAY); }
      const stops = s.type === "stopif" && holds(p, s, clock);
      steps.push({ id: s.id, type: s.type, at: new Date(clock).toISOString(), text: await says(s) + (stops ? ": it would stop here" : ""), would: going });
      if (s.type === "send") last = clock;
      if (stops) going = false;
    }
    person = { email: p.email, enters: !why.length, why, steps };
  }
  return ok({ match: hit.length, sample: hit.slice(0, 20).map(({ email: e, name }) => ({ email: e, name })), person });
}
export async function journeyRuns(body) {
  const j = await getJourney(body.id);
  if (!j) return bad("Unknown journey.");
  const runs = (await rowsOf(`#run#${j.id}#`)).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 100);
  const names = await each(runs, 16, async (r) => line((await row(r.id))?.name, 80));
  return ok({ runs: runs.map((r, i) => ({ email: r.id, name: names[i], state: r.state, step: r.step || null, at: r.at, dueAt: r.dueAt || null, why: r.why || "" })) });
}
/** The journeys one person has been in. */
export async function runsOf(email) {
  const all = await journeyRows(), runs = await each(all, 10, (j) => row(`#run#${j.id}#${email}`));
  return all.flatMap((j, i) => (runs[i] ? [{ id: j.id, name: j.name, state: runs[i].state, step: runs[i].step || null, at: runs[i].at, dueAt: runs[i].dueAt || null }] : []));
}

// ---- The timer ----
/** The one shape the timer sends. A call from the web always carries requestContext, so it can never look like this. */
export const isTimer = (e) => !!e && typeof e === "object" && Object.keys(e).sort().join() === "job,source" && e.source === "flexmywork.schedule" && e.job === "journeys";
const runKey = (j, email) => `#run#${j.id}#${email}`;
/** One look: lets people in, moves everyone on who is due, sends at most `perRun` emails. */
export async function tick({ now = Date.now() } = {}) {
  const began = Date.now(), iso = (ms) => new Date(ms).toISOString(), done = { entered: 0, sent: 0, failed: 0, stopped: "" };
  const finish = async () => { await save("#journeys", { lastAt: iso(now), lastSent: done.sent }); console.log("journeys", JSON.stringify({ entered: done.entered, sent: done.sent, failed: done.failed, stopped: done.stopped })); return done; };
  if (await emailStopped()) { done.stopped = "email is off"; return finish(); }
  const ids = [...((await row("#journeys"))?.ids || [])];
  const journeys = (await each(ids, 10, getJourney)).filter((j) => j?.on);
  if (!journeys.length) return finish();
  const [{ people, accountsRead }, runs] = await Promise.all([everyone(), rowsOf("#run#")]), byEmail = new Map(people.map((p) => [p.email, p])), counts = new Map(journeys.map((j) => [j.id, {}]));
  const tell = (j, k, n = 1) => { const c = counts.get(j.id); c[k] = (c[k] || 0) + n; };
  const known2 = new Set(runs.map((r) => r.id)), queue = runs.filter((r) => r.state === "going").map((r) => ({ ...r, jid: r.id.slice(0, r.id.indexOf("#")), email: r.id.slice(r.id.indexOf("#") + 1) }));

  // let in who it happened to since the journey was turned on
  for (const j of journeys) for (const p of people) {
    if (done.entered >= MAX_ENTER) break;
    if (known2.has(`${j.id}#${p.email}`) || !enters(p, j, now, j.includeExisting)) continue;
    const run = { state: "going", step: j.steps[0]?.id || "", at: iso(now), dueAt: iso(now) };
    try { await save(runKey(j, p.email), run, { when: "attribute_not_exists(email)" }); } catch (err) { if (gone(err)) continue; throw err; }
    done.entered += 1; tell(j, "nEntered");
    queue.push({ ...run, jid: j.id, email: p.email });
  }

  // how many the email service still takes today; the sign-in codes go first, so some are always left for them
  let room = LIMITS.perRun, inARow = 0;
  const due = queue.filter((r) => counts.has(r.jid) && String(r.dueAt) <= iso(now)).sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt)));
  if (due.length) { const q = (await ses.send(new GetAccountCommand({}))).SendQuota || {}; room = Math.min(room, Math.max(0, Math.floor((q.Max24HourSend ?? 0) * 0.8 - (q.SentLast24Hours ?? 0)))); }

  for (const r of due) {
    if (Date.now() - began > RUN_MS || inARow >= 3) break;
    const j = journeys.find((x) => x.id === r.jid), p = byEmail.get(r.email), key = runKey(j, r.email);
    const end = async (state, why = "") => { await save(key, { state, why, endedAt: iso(now) }, { remove: ["dueAt"], when: "attribute_exists(email)" }); tell(j, state === "done" ? "nFinished" : "nStopped"); };
    try {
      // an account that could not be read is not a person who is gone: wait for the next look
      if (!p) { if (accountsRead) await end("stopped", "We do not know this person any more."); continue; }
      let i = r.step ? j.steps.findIndex((s) => s.id === r.step) : 0;
      if (i < 0) { await end("done"); continue; }   // the step they were at was taken out
      for (; ; i++) {
        const s = j.steps[i], next = j.steps[i + 1]?.id || "end";
        if (!s || r.step === "end") { await end("done"); break; }
        if (s.type === "wait") { const dueAt = iso(now + (s.days || 0) * DAY + (s.hours || 0) * HOUR); await save(key, { step: next, dueAt }, { when: "attribute_exists(email)" }); tell(j, `n_${s.id}`); break; }
        if (s.type === "stopif") { tell(j, `n_${s.id}`); if (holds(p, s, now)) { await end("stopped", await says(s)); break; } }
        if (s.type === "label") {
          await label(p, s, iso(now)); tell(j, `n_${s.id}`);
        }
        if (s.type === "send") {
          const stop = blocked(p, j);
          if (stop) { await end("stopped", stop); break; }
          if (r.claims && [...r.claims].includes(s.id)) { await save(key, { step: next }); continue; }   // sent before; a look that ended early did not move them on
          const t = await getTemplate(s.template);
          if (!t || t.archived) { await end("stopped", "The template is gone."); break; }
          if (room <= 0) break;   // still due: the next look takes it up
          const got = await claim(p, j, now);
          if (got === "wait") { const last = Date.parse((await row(p.email))?.journeyMailAt || iso(now)); await save(key, { step: s.id, dueAt: iso(last + LIMITS.perPersonDays * DAY) }, { when: "attribute_exists(email)" }); break; }
          if (got !== "yes") { await end("stopped", got); break; }
          try { await save(key, { step: s.id }, { add: { claims: new Set([s.id]) }, when: "#st = :going AND (attribute_not_exists(claims) OR NOT contains(claims, :id))", names: { "#st": "state" }, values: { ":going": "going", ":id": s.id } }); }
          catch (err) { if (gone(err)) break; throw err; }   // another look has it
          room -= 1;
          const link = leaveLink(p.raw || { email: p.email }), mail = draw(t, personFields(p), { unsubscribeUrl: link, reason: j.kind === "marketing" ? "You are getting this because you joined the list at flexmywork.com." : "You are getting this because of something you did at flexmywork.com." });
          try { await deliver(p.email, mail, link); done.sent += 1; inARow = 0; tell(j, "nSent"); tell(j, `n_${s.id}`); await noteMail(p.email, { subject: mail.subject, kind: "journey", template: t.id }); }
          catch (err) { done.failed += 1; inARow += 1; console.error("journey send error", err?.name || "error"); }   // never the address, and never tried twice
          if (GAP_MS) await new Promise((x) => setTimeout(x, GAP_MS));
        }
        r.step = next;
        await save(key, { step: next }, { when: "attribute_exists(email)" });
      }
    } catch (err) { if (!gone(err)) console.error("journey run error", err?.name || "error"); }   // one person's trouble does not hold up the rest
  }
  for (const [id, c] of counts) if (Object.keys(c).length) await save(`#journey#${id}`, {}, { add: c, when: "attribute_exists(email)" }).catch((err) => { if (!gone(err)) throw err; });
  return finish();
}
// The day's one journey email for this person: "yes", "wait", or why not. Read and written in one step on their
// row, so someone who unsubscribed a second ago is not written to, and two journeys cannot both have today.
async function claim(p, j, now) {
  if (!p.raw) p.raw = await ensureRow(p.email, p.accountMade);
  const cut = new Date(now - LIMITS.perPersonDays * DAY).toISOString();
  try {
    await save(p.email, { journeyMailAt: new Date(now).toISOString() }, { when: `${j.kind === "marketing" ? "#st = :st" : "attribute_exists(#st) AND #st <> :st"} AND (attribute_not_exists(journeyMailAt) OR journeyMailAt <= :cut)`, names: { "#st": "status" }, values: { ":st": j.kind === "marketing" ? "active" : "unsubscribed", ":cut": cut } });
    return "yes";
  } catch (err) {
    if (!gone(err)) throw err;
    const r = await row(p.email);
    if (!r?.status) return "We do not know this person any more.";
    return r.status === "unsubscribed" ? "They unsubscribed." : j.kind === "marketing" && r.status !== "active" ? "They are not on the list." : "wait";
  }
}
// one of our own labels goes with the labels, anything else is a tag
async function label(p, s, at) {
  const field = ALL_SEGMENTS.includes(s.label) ? "segments" : "tags", there = p[field].includes(s.label);
  if ((s.do === "add") === there || (s.do === "add" && field === "tags" && p.tags.length >= 20)) return;
  if (!p.raw) p.raw = await ensureRow(p.email, p.accountMade);
  const one = { [field]: new Set([s.label]) };
  const labelAt = { ...(p.raw.labelAt || {}), [s.label]: at };
  if (s.do === "add") { await save(p.email, { labelAt }, { add: one, ...known }); p.raw.labelAt = labelAt; p[field].push(s.label); }
  else { await save(p.email, {}, { take: one, ...known }); p[field] = p[field].filter((l) => l !== s.label); }
}
