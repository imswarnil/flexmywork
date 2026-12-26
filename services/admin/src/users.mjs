// Users: the list and the sign-in accounts as one. The token and group are checked in handler.mjs.
// The master row (services/DATA.md, section 1) and the account are joined by address. Addresses go to the
// signed-in owner only, and are never logged. The secret in a person's email links is never returned.
import { ALL_SEGMENTS, ALL_TOPICS } from "../../api/src/topics.mjs";
import * as accounts from "./accounts.mjs";
import * as manage from "./manage.mjs";
import { planOf, tellApp } from "./plan.mjs";
import * as support from "./support.mjs";
import { countryName, DEVICES, forgetVisitors, visitsOf } from "./signals.mjs";
import { bad, CONTACT_TABLE, day, DAY, drop, each, EMAIL_RE, gone, isTime, known, line, no, ok, rangeOf, row, rowsOf, save, scanAll, soft, TABLE, words } from "./kit.mjs";

const PEOPLE_MAX = 5000, TAGS_MAX = 20, POWER_DAYS = 8;
const list = (v) => [...(v || [])];
export const personKey = (v) => { const e = String(v || "").trim().toLowerCase(); return EMAIL_RE.test(e) && !e.startsWith("#") && e.length <= 254 ? e : null; };
const initials = (name, email) => { const w = (name || email.split("@")[0].replace(/[._-]+/g, " ")).split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)); return ((w[0]?.[0] || "") + (name && w.length > 1 ? w.at(-1)[0] : "")).toUpperCase() || "?"; };
export const daysSince = (t, now = Date.now()) => (isTime(t) ? (now - Date.parse(t)) / DAY : null);

export function stageOf({ status, account, accountId, openedAt, lastSeenAt }, now = Date.now()) {
  const d = daysSince(lastSeenAt || openedAt, now);
  if (d !== null) return d <= 7 ? "active" : d <= 30 ? "quiet" : "away";
  if (account === "invited") return "invited";
  if (account || accountId) return "never";
  return status === "active" ? "newsletter" : status === "unsubscribed" ? "left" : "known";
}
export const STAGES = { active: "Active", quiet: "Quiet", away: "Away", never: "Never opened the app", invited: "Invited", newsletter: "Newsletter only", known: "Wrote to us", left: "Left" };
// When a person joined the list. A row made by a message or by the app is older than that, and `consentAt`
// moves when someone fills in the form again, so the first welcome email is the better clock where there is one.
function joinedList(p) {
  if (!p?.token || p.status === "none") return null;
  const agreed = isTime(p.consentAt) ? p.consentAt : null, welcomed = isTime(p.welcomeSentAt) ? p.welcomeSentAt : null;
  if (welcomed) return agreed && agreed < welcomed ? agreed : welcomed;
  return ["contact", "app"].includes(p.source) && agreed ? agreed : p.createdAt || null;
}
const waiting = (s) => !["closed", "done", "answered"].includes(s);

/** One person from their row (may be missing) and their account (may be missing). Holds more than the page is given: see `shown`. */
export function merge(p, a, talk, who) {
  const email = p?.email || a.email.toLowerCase(), account = a ? (a.status === "waiting" ? "invited" : a.status) : null, name = line(p?.name, 80);
  const m = {
    email, name, initials: initials(name, email), status: p?.status || "none", account, accountId: a?.id || null,
    group: a?.groups?.includes("owner") ? "owner" : a?.groups?.includes("admin") ? "admin" : "", you: !!a && accounts.isSelf(who, a), locked: !!a?.groups?.includes("owner"),
    plan: p?.plan === "premium" ? "premium" : "free", planBy: ["dodo", "owner"].includes(p?.planBy) ? p.planBy : "", source: p ? p.source || "landing" : "app", firstFrom: p?.firstFrom || "", firstPage: p?.firstPage || "", country: p?.country || "", region: p?.region || "", device: p?.device || "",
    joined: p?.createdAt || a?.created || null, accountAt: a?.created || p?.accountAt || null, lastSeenAt: p?.lastSeenAt || null, leftAt: p?.unsubscribedAt || null,
    opens: p?.opens || 0, entries: p?.entries || 0, tags: list(p?.tags).sort(), segments: list(p?.segments), topics: list(p?.topics), sent: p?.sentCount || 0, lastSentAt: p?.lastSentAt || null, lastEmail: p?.lastEmail || null,
    cases: talk === null ? null : Math.max(p?.caseCount || 0, talk?.n || 0), openCases: talk === null ? null : talk?.open || 0, note: !!p?.wall, ownerNote: !!p?.note_owner,
    // kept here, not given to the page as they are
    visitors: list(p?.visitors).slice(0, 5), seenDays: list(p?.seenDays).sort(), joinedList: joinedList(p), accountMade: a?.created || p?.accountAt || null, openedAt: p?.accountAt || p?.lastSeenAt || null, lastClosedAt: talk?.closedAt || null, raw: p || null,
  };
  m.stage = stageOf(p?.accountId && !a ? { ...m, accountId: p.accountId } : m);
  const edge = day(Date.now() - 29 * DAY);
  m.power = m.stage === "active" && m.seenDays.filter((d) => d >= edge).length >= POWER_DAYS;
  return m;
}
export const shown = ({ visitors, seenDays, joinedList: _j, accountMade, openedAt, lastClosedAt, raw, ...p }) => p;

const FIELDS = ["status", "email", "topics", "segments", "token", "createdAt", "consentAt", "welcomeSentAt", "source", "wall", "noteAt", "scoreAt", "sentCount", "lastSentAt", "lastEmail", "unsubscribedAt", "name", "accountId", "plan", "planBy", "accountAt", "lastSeenAt", "seenDays", "opens", "entries",
  "visitors", "country", "region", "device", "firstFrom", "firstPage", "tags", "note_owner", "caseCount", "labelAt", "journeyMailAt"];
const masterRows = () => scanAll({ TableName: TABLE, FilterExpression: "attribute_exists(#f0) AND NOT begins_with(#f1, :h)", ExpressionAttributeValues: { ":h": "#" },
  ExpressionAttributeNames: Object.fromEntries(FIELDS.map((f, i) => [`#f${i}`, f])), ProjectionExpression: FIELDS.map((_, i) => `#f${i}`).join(", ") });
// how many messages each address sent, and when one of theirs was last closed. Nothing they wrote is read.
async function talks() {
  const by = new Map();
  for (const m of await scanAll({ TableName: CONTACT_TABLE, FilterExpression: "attribute_exists(createdAt)", ProjectionExpression: "email, #s, closedAt, updatedAt, createdAt", ExpressionAttributeNames: { "#s": "status" } })) {
    const t = by.get(m.email) || { n: 0, open: 0, closedAt: null };
    t.n += 1; if (waiting(m.status)) t.open += 1; else { const at = m.closedAt || m.updatedAt || null; if (at && at > (t.closedAt || "")) t.closedAt = at; }
    by.set(m.email, t);
  }
  return by;
}
/** Everyone: rows and accounts joined. An account nobody opened yet has no row, and still shows. */
export async function everyone(who, { withAccounts = true, withTalk = true } = {}) {
  const [rows, acc, talk] = await Promise.all([masterRows(), withAccounts ? soft("accounts", accounts.accountRows) : { accounts: [], more: false }, withTalk ? soft("message counts", talks) : new Map()]);
  const byEmail = new Map((acc?.accounts || []).filter((a) => a.email).map((a) => [a.email.toLowerCase(), a]));
  const people = rows.map((p) => { const a = byEmail.get(p.email); byEmail.delete(p.email); return merge(p, a, talk && talk.get(p.email), who); });
  for (const [email, a] of byEmail) people.push(merge(null, a, talk && talk.get(email), who));
  people.sort((a, b) => String(b.joined).localeCompare(String(a.joined)) || a.email.localeCompare(b.email));
  return { people, accountsRead: !!acc, accountsMore: acc?.more === true };
}
export async function people(who) {
  const all = await everyone(who), saved = manage.savedOf(await row("#admin#saved"));
  return ok({ people: all.people.slice(0, PEOPLE_MAX).map(shown), topics: ALL_TOPICS, segments: ALL_SEGMENTS, tags: [...new Set(all.people.flatMap((p) => p.tags))].sort(), saved, accountsRead: all.accountsRead, accountsMore: all.accountsMore });
}
/** Names for these addresses, from the master rows: Map(address, name). For the support inbox and the guestbook. */
export async function namesOf(emails) {
  const all = [...new Set(emails.map(personKey).filter(Boolean))].slice(0, 300), out = new Map();
  await each(all, 16, async (e) => { const name = line((await soft("name", () => row(e)))?.name, 80); if (name) out.set(e, name); });
  return out;
}

// ---- Numbers about everyone, and what they suggest ----
/** Does a person fit a filter? The page does the same with the list it has (API.md, "Filter"). */
export function fits(p, f = {}) {
  return (!f.status || p.status === f.status) && (!f.stage?.length || f.stage.includes(p.stage)) && (!f.plan || p.plan === f.plan) && (!f.source || p.source === f.source) && (!f.country || p.country === f.country) && (!f.region || p.region === f.region) && (!f.device || p.device === f.device)
    && (!f.account || (f.account === "any" ? !!p.account : f.account === "none" ? !p.account : p.account === f.account)) && (!f.tag || p.tags.includes(f.tag)) && (!f.segment || p.segments.includes(f.segment)) && (!f.topic || p.topics.includes(f.topic))
    && (!f.power || p.power) && (!f.note || p.note) && (!f.cases || (f.cases === "open" ? p.openCases > 0 : p.cases > 0)) && (!f.joinedWithin || (daysSince(p.joined) ?? 1e9) <= f.joinedWithin) && (!f.leftWithin || (p.status === "unsubscribed" && (daysSince(p.leftAt) ?? 1e9) <= f.leftWithin));
}
const some = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export async function peopleStats(q, who) {
  const days = rangeOf(q), { people: all, accountsRead } = await everyone(who), now = Date.now(), then = now - days * DAY;
  const count = (f) => all.filter((p) => fits(p, f)).length, inside = (t, from, to) => isTime(t) && Date.parse(t) > from && Date.parse(t) <= to;
  const during = (pick, from = then, to = now) => all.filter((p) => inside(pick(p), from, to)).length, was = (f) => all.filter(f).length;
  // the days the app was opened are kept for 60 days, so an earlier moment can be counted only inside that
  const canSay = days + 7 <= 60, seen = (p, from, to) => p.seenDays.some((d) => d > day(from) && d <= day(to));
  const wasActive = (p) => seen(p, then - 7 * DAY, then), wasOpened = (p) => isTime(p.openedAt) && Date.parse(p.openedAt) <= then, left = (p) => (p.status === "unsubscribed" ? p.leftAt : null);
  const notActive = Object.keys(STAGES).filter((s) => s !== "active"), w = (id, label, filter, change) => ({ id, label, n: count(filter), change, filter });
  const fresh = during((p) => p.joined), leavers = during(left);
  const widgets = [
    w("total", "Everyone", {}, fresh), w("list", "On the list", { status: "active" }, during((p) => p.joinedList) - leavers), w("accounts", "Accounts", { account: "any" }, during((p) => (p.account ? p.accountMade : null))),
    w("active", "Active this week", { stage: ["active"] }, canSay ? count({ stage: ["active"] }) - was(wasActive) : null),
    w("inactive", "Not seen for a week", { stage: ["quiet", "away"] }, canSay ? count({ stage: ["quiet", "away"] }) - was((p) => wasOpened(p) && !wasActive(p)) : null),
    w("never", "Never opened the app", { stage: ["never", "invited"] }, count({ stage: ["never", "invited"] }) - was((p) => p.accountMade && Date.parse(p.accountMade) <= then && !wasOpened(p))),
    w("premium", "Premium", { plan: "premium" }, null), w("premiumIdle", "Premium, not using it", { plan: "premium", stage: notActive }, null), w("power", "Most active", { power: true }, null),
    w("new", "New", { joinedWithin: days }, fresh - during((p) => p.joined, then - days * DAY, then)), w("left", "Left the list", { leftWithin: days }, leavers - during(left, then - days * DAY, then)),
  ];
  const group = (pick, name = (x) => x) => { const by = {}; for (const p of all) { const k = pick(p); by[k] = (by[k] || 0) + 1; } return Object.entries(by).map(([id, n]) => ({ id, name: id ? name(id) : "Not known", n })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id)).slice(0, 60); };
  const perDay = Array.from({ length: days }, (_, i) => day(now - (days - 1 - i) * DAY)).map((d) => ({ day: d, joined: was((p) => String(p.joinedList).startsWith(d)), accounts: was((p) => p.account && String(p.accountMade).startsWith(d)), left: was((p) => String(left(p)).startsWith(d)) }));
  const say = (id, filter, text, todo) => { const n = count(filter); return n ? { id, text: text(n), n, filter, do: todo } : null; };
  const suggestions = [
    say("openCases", { cases: "open" }, (n) => `${some(n, "person is", "people are")} waiting for an answer.`, "look"),
    accountsRead && say("never", { stage: ["never"] }, (n) => `${some(n, "person", "people")} signed up and never opened the app.`, "journey"),
    accountsRead && say("invited", { stage: ["invited"] }, (n) => `${some(n, "person was", "people were")} invited and ${n === 1 ? "has" : "have"} not signed in yet.`, "invite"),
    say("premiumIdle", { plan: "premium", stage: notActive }, (n) => `${some(n, "person has", "people have")} premium and ${n === 1 ? "was" : "were"} not here this week.`, "email"),
    say("quiet", { stage: ["quiet"] }, (n) => `${some(n, "person was", "people were")} active, and not seen for a week or more.`, "email"),
    say("power", { power: true, plan: "free" }, (n) => `${some(n, "person opens", "people open")} the app often and ${n === 1 ? "is" : "are"} on the free plan. Ask what they like.`, "email"),
    accountsRead && say("noAccount", { status: "active", account: "none" }, (n) => `${some(n, "person is", "people are")} on the list without an account.`, "invite"),
  ].filter(Boolean);
  const place = (p) => (p.region ? `${p.region}${p.country ? `, ${countryName(p.country)}` : ""}` : "");
  // paid and given apart, where the row says which: `planBy` is written by whoever changed the plan last
  const premium = { paid: was((p) => p.plan === "premium" && p.planBy === "dodo"), given: was((p) => p.plan === "premium" && p.planBy === "owner"), unknown: was((p) => p.plan === "premium" && !p.planBy) };
  return ok({ days, accountsRead, premium, widgets, perDay, suggestions, by: { source: group((p) => p.source), country: group((p) => p.country, countryName), region: group((p) => p.region, (r) => place(all.find((p) => p.region === r))), device: group((p) => p.device, (d) => DEVICES[d] || d), stage: group((p) => p.stage, (s) => STAGES[s]), plan: group((p) => p.plan, (x) => (x === "premium" ? "Premium" : "Free")) } });
}

// ---- One person ----
/** The merged person, or null when we know nobody by that address. */
export async function one(email, who) {
  const [p, a, talk] = await Promise.all([row(email), soft("account", () => accounts.byEmail(email)), soft("message counts", talks)]);
  return p?.status || a ? merge(p?.status ? p : null, a, talk && talk.get(email), who) : null;
}
// what the older console page reads from the same answer
const older = (p) => ({ note: p?.wall ? { message: String(p.message || ""), gif: !!p.gif, at: p.noteAt || null } : null, score: typeof p?.score === "number" ? { score: p.score, wpm: p.wpm ?? null, at: p.scoreAt || null, onBoard: !!p.game } : null, agreedAt: p?.consentAt || null, welcomeAt: p?.welcomeSentAt || null });
/** `casesOf` and `runsOf` come from handler.mjs, so this file does not have to know them. */
export async function personRead(body, who, { casesOf, runsOf }) {
  const email = personKey(body.email), p = email && await one(email, who);
  if (!p) return bad("Unknown person.");
  const [visits, cases, journeys, billing, thread] = await Promise.all([soft("visits", () => visitsOf(p.visitors), []), soft("cases", () => casesOf(email), []), soft("journey runs", () => runsOf(email), []), soft("plan", () => planOf(p.raw?.accountId || p.accountId)),
    p.accountId ? soft("chat", async () => (await support.threadRows()).find((t) => t.email.toLowerCase() === email) || null) : null]);
  const r = p.raw || {}, old = older(p.raw), t = [];
  const put = (at, kind, text, more = {}) => { if (isTime(at)) t.push({ at, kind, text, ...more }); };
  put(p.joinedList, "joined", "Joined the list"); put(p.accountMade, "account", "Got an account"); put(r.accountAt, "seen", "Opened the app for the first time"); if (p.lastSeenAt !== r.accountAt) put(p.lastSeenAt, "seen", "Last opened the app"); put(p.leftAt, "left", "Unsubscribed");
  const mails = Array.isArray(r.mails) ? r.mails : [];
  put(old.welcomeAt, "email", "We sent the welcome email");
  for (const m of mails) put(m.at, "email", `We wrote: ${line(m.subject, 150)}`, m.text ? { detail: m.text } : {});
  if (p.lastEmail && p.lastEmail !== "welcome" && !mails.some((m) => m.at === p.lastSentAt)) put(p.lastSentAt, "email", `We wrote: ${line(p.lastEmail, 150)}`);
  for (const c of cases) { put(c.createdAt, "case", `Wrote to us, ${c.ref}`, { id: c.id, detail: line(c.message, 200) }); put(c.closedAt, "caseClosed", `Case ${c.ref} was closed`, { id: c.id }); }
  if (old.note) put(old.note.at, "note", "Wrote in the guestbook", { detail: line(old.note.message, 280) });
  if (old.score) put(old.score.at, "score", `Typing score: ${old.score.score}`);
  for (const j of journeys) put(j.at, "journey", `Started the journey ${j.name}`, { id: j.id });
  for (const v of visits.slice(0, 30)) put(v.at, "visit", v.site === "app" ? "Used the app" : "Visited the site", { detail: some(v.steps.length, "step", "steps") });
  return ok({ person: { ...shown(p), ...old, note_owner: String(r.note_owner || ""), headline: line(r.headline, 200), place: line(r.place, 120), nameBy: r.nameBy || "", seenDays: p.seenDays, hasVisits: visits.length > 0, billing, chat: thread && { status: thread.status, lastAt: thread.lastAt, count: thread.count, unread: thread.unread } },
    timeline: t.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 120), visits: visits.slice(0, 30).map(({ vid, ...v }) => v), cases, journeys });
}

/** A row for someone who only has an account, so that something can be kept about them. It never puts them on the list. */
export async function ensureRow(email, created) {
  const now = new Date().toISOString();
  try { return await save(email, { status: "none", createdAt: created || now, updatedAt: now, source: "app" }, { when: "attribute_not_exists(email)" }); } catch (err) { if (!gone(err)) throw err; return row(email); }
}
const cleanTags = (v) => [...new Set(v.map((t) => line(t, 24)).filter(Boolean))].slice(0, TAGS_MAX);
export async function personWrite(body, who) {
  const email = personKey(body.email);
  if (!email) return bad("Unknown person.");
  if (body.plan !== undefined && !["free", "premium"].includes(body.plan)) return bad("A plan is free or premium.");
  if (body.tags !== undefined && !Array.isArray(body.tags)) return bad("Tags are a list.");
  let p = await row(email);
  if (!p?.status) {
    const a = await accounts.byEmail(email);
    if (!a) return bad("Unknown person.");
    p = await ensureRow(email, a.created);
  }
  // Only the person can join. Someone who joined once has the secret their email links carry; a row made by a message or the app has none.
  if (body.status === "active" && !p.token) return bad("Only they can join the list. This person never did.");
  // The plan first: when it may not be changed, nothing else is. The billing function writes `plan` here as well.
  let plan = null;
  if (body.plan !== undefined) {
    plan = await tellApp(p.accountId || (await accounts.byEmail(email))?.sub, body.plan);
    if (plan.refuse) return no(plan.refuse);
  }
  const set = {}, remove = [], at = new Date().toISOString(), added = [];
  if (body.name !== undefined) { const name = line(body.name, 80); if (name) { set.name = name; set.nameBy = "owner"; } else remove.push("name", "nameBy"); }
  if (plan) { set.plan = body.plan; set.planBy = plan.paid ? "dodo" : "owner"; }
  if (body.note_owner !== undefined) { const note = words(body.note_owner, 2000); if (note) set.note_owner = note; else remove.push("note_owner"); }
  if (body.tags !== undefined) { const tags = cleanTags(body.tags); if (tags.length) set.tags = new Set(tags); else remove.push("tags"); added.push(...tags.filter((t) => !list(p.tags).includes(t))); }
  if (Array.isArray(body.segments)) added.push(...body.segments.filter((g) => ALL_SEGMENTS.includes(g) && !list(p.segments).includes(g)));
  if (added.length) set.labelAt = { ...(p.labelAt || {}), ...Object.fromEntries(added.map((l) => [l, at])) };   // when a label was put on: a journey may start from it
  if (body.status !== undefined || body.topics !== undefined || body.segments !== undefined) { const out = await manage.personWrite(body); if (out.statusCode !== 200) return out; }
  if (Object.keys(set).length || remove.length) await save(email, { ...set, updatedAt: at }, { remove, ...known });
  return ok(plan ? { appTold: plan.told, note: plan.note } : {});
}

// everything kept beside a person's row goes with it: their visits, and where they were in a journey
const forgetVisits = async (p) => (list(p?.visitors).length ? forgetVisitors(list(p.visitors)) : 0);
async function forgetRuns(emails) {
  const mine = new Set(emails), runs = (await rowsOf("#run#")).filter((r) => mine.has(r.id.slice(r.id.indexOf("#") + 1)));
  await each(runs, 10, (r) => drop(`#run#${r.id}`));
}
export async function personRemove(body, who) {
  const email = personKey(body.email);
  if (!email) return bad("Unknown person.");
  // if the sign-in service cannot be asked, the error goes up and nothing is deleted
  const a = await accounts.byEmail(email);
  if (email === String(who?.email || "").toLowerCase() || (a && accounts.isSelf(who, a))) return bad("You cannot delete yourself.");
  if (a?.groups.includes("owner")) return bad("An owner cannot be deleted from here.");
  // the visits first: were the row gone first, nothing would say which visits were theirs
  const visitsRemoved = await forgetVisits(await row(email));
  await forgetRuns([email]);
  await drop(email);
  return ok({ visitsRemoved, accountStays: !!a });
}
export async function peopleBulk(body, who) {
  const emails = [...new Set((Array.isArray(body.emails) ? body.emails : []).map(personKey).filter(Boolean))], fine = emails.length > 0 && emails.length <= 500 && emails.length === body.emails.length;
  if (fine && body.action === "delete" && String(body.confirm || "").trim().toLowerCase() === `delete ${emails.length}`) {
    const keep = new Set((await accounts.accountRows()).accounts.filter((a) => a.groups.includes("owner") || accounts.isSelf(who, a)).map((a) => a.email.toLowerCase()));
    keep.add(String(who?.email || "").toLowerCase());
    const go = emails.filter((e) => !keep.has(e));
    if (!go.length) return ok({ done: 0, skipped: emails.length });
    await each(go, 8, async (e) => forgetVisits(await row(e)));
    await forgetRuns(go);
    const out = await manage.peopleBulk({ action: "delete", emails: go, confirm: `delete ${go.length}` }), r = JSON.parse(out.body);
    return out.statusCode === 200 ? ok({ done: r.done, skipped: r.skipped + emails.length - go.length }) : out;
  }
  const before = fine && body.action === "add-segment" ? await each(emails, 16, (e) => row(e)) : [];
  const out = await manage.peopleBulk(body);
  if (out.statusCode === 200) {
    const at = new Date().toISOString();
    await each(before.filter((p) => p?.status && !list(p.segments).includes(body.segment)), 16, (p) => soft("label time", () => save(p.email, { labelAt: { ...(p.labelAt || {}), [body.segment]: at } }, known)));
  }
  return out;
}
