// Cases: what people write in the contact form, each with a number and one answer (services/DATA.md, section 3).
// The token and group are checked in handler.mjs. An answer goes out from admin@flexmywork.com with their words
// under it, and closes the case; the talk goes on in that mailbox. Rows from before cases had numbers read well too.
import { replyMail } from "./manage.mjs";
import { getTemplate } from "./templates.mjs";
import { bad, CONTACT_TABLE, DAY, deliver, EMAIL_RE, fill, firstName, flat, gone, isTime, line, newId, no, noteMail, ok, parse, row, save, scanAll, TABLE, words } from "./kit.mjs";

export const CATEGORIES = { question: "A question", bug: "Something is broken", idea: "An idea or request", privacy: "My data or privacy", press: "Press or partnership", other: "Something else" };
const PRIORITIES = ["low", "normal", "high"], MAX_SHOWN = 300, FIELDS = ["name", "first", "number", "date"];
const closed = (s) => ["closed", "done", "answered"].includes(s);   // one answer closes a case, so an older answered message is closed too

/** A row as a case. `account`: whether the person has an account now, which older rows did not write down. */
export function shape(m, account = false) {
  const replies = Array.isArray(m.replies) ? m.replies : [], shut = closed(m.status), last = replies.at(-1)?.at;
  const number = Number.isInteger(m.number) ? m.number : null, topic = Object.hasOwn(CATEGORIES, m.topic) ? m.topic : "other";
  return { id: m.id, number, ref: number === null ? `#${String(m.id).replace(/[^a-z0-9]/gi, "").slice(-4).toLowerCase()}` : `#${number}`, name: m.name || "", email: m.email || "", category: Object.hasOwn(CATEGORIES, m.category || "") ? m.category : topic, topic, message: String(m.message || ""), source: m.source || "",
    status: shut ? "closed" : "new", priority: PRIORITIES.includes(m.priority) ? m.priority : account && ["privacy", "bug"].includes(topic) ? "high" : "normal", createdAt: m.createdAt, ageHours: isTime(m.createdAt) ? Math.max(0, Math.floor((Date.now() - Date.parse(m.createdAt)) / 3600000)) : 0,
    hasAccount: account || m.accountAtOpen === true, accountAtOpen: typeof m.accountAtOpen === "boolean" ? m.accountAtOpen : null, answers: replies.length,
    closedAt: shut ? m.closedAt || last || m.updatedAt || null : null, closedBy: shut ? (["reply", "owner"].includes(m.closedBy) ? m.closedBy : replies.length ? "reply" : "owner") : "", caseNote: m.caseNote || "" };
}
const rows = async () => (await scanAll({ TableName: CONTACT_TABLE, FilterExpression: "attribute_exists(createdAt)" })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
const withAccount = async () => new Set((await scanAll({ TableName: TABLE, FilterExpression: "attribute_exists(accountId)", ProjectionExpression: "email" })).map((p) => p.email));
export async function caseRows() { const [all, acc] = await Promise.all([rows(), withAccount()]); return all.map((m) => shape(m, acc.has(m.email))); }
const ageOf = (c) => (c.ageHours < 24 ? "today" : c.ageHours < 7 * 24 ? "week" : "older");
const tally = (list, key, base = {}) => list.reduce((o, c) => { const k = key(c); o[k] = (o[k] || 0) + 1; return o; }, { ...base });

export async function casesRead(q = {}) {
  const [raw, acc] = await Promise.all([rows(), withAccount()]), all = raw.map((m) => shape(m, acc.has(m.email))), fresh = all.filter((c) => c.status === "new"), find = line(q.q, 80).toLowerCase();
  const hit = all.filter((c) => (!q.status || c.status === q.status) && (!q.category || c.category === q.category) && (!q.priority || c.priority === q.priority) && (!q.age || ageOf(c) === q.age)
    && (!find || [c.name, c.ref, c.message].some((t) => t.toLowerCase().includes(find))));
  const rank = (c) => (c.status === "new" ? PRIORITIES.length - PRIORITIES.indexOf(c.priority) : 9);
  // new ones first by how much they matter, then the closed ones; newest first inside each
  hit.sort((a, b) => rank(a) - rank(b) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const waits = raw.filter((m) => isTime(m.createdAt) && isTime(m.replies?.[0]?.at) && Date.now() - Date.parse(m.createdAt) < 90 * DAY).map((m) => (Date.parse(m.replies[0].at) - Date.parse(m.createdAt)) / 3600000);
  return ok({ cases: hit.slice(0, MAX_SHOWN), total: hit.length, counts: { status: tally(all, (c) => c.status, { new: 0, closed: 0 }), category: tally(fresh, (c) => c.category), priority: tally(fresh, (c) => c.priority, { low: 0, normal: 0, high: 0 }), age: tally(fresh, ageOf, { today: 0, week: 0, older: 0 }) },
    categories: Object.entries(CATEGORIES).map(([id, name]) => ({ id, name })), avgHours: waits.length ? Math.round((waits.reduce((a, h) => a + h, 0) / waits.length) * 10) / 10 : null });
}
/** Every case of one address, newest first. */
export const casesOf = async (email) => (await caseRows()).filter((c) => c.email.toLowerCase() === email);
const get = async (id) => { if (typeof id !== "string" || !id || id.length > 80 || id.startsWith("#")) return null; const m = await row(id, CONTACT_TABLE); return m?.createdAt ? m : null; };
const accountOf = async (m) => !!m.email && !!(await row(String(m.email).toLowerCase()))?.accountId;
/** `person(email)` gives the user beside the case (users.mjs). */
export async function caseRead(body, who, { person }) {
  const m = await get(body.id);
  if (!m) return bad("Unknown case.");
  const email = String(m.email || "").toLowerCase(), [p, others, saved] = await Promise.all([person(email), casesOf(email), answerRows()]);
  return ok({ case: { ...shape(m, !!(p?.accountId || p?.account)), replies: (Array.isArray(m.replies) ? m.replies : []).map((r) => ({ at: r.at, subject: r.subject || "", text: String(r.text || "") })) }, person: p, others: others.filter((c) => c.id !== m.id), answers: saved, fields: FIELDS });
}

// ---- The answer ----
const valuesOf = (m, c) => ({ name: flat(m.name) || "there", first: firstName(m.name) || "there", number: c.ref, date: String(m.createdAt).slice(0, 10) });
async function build(body, m) {
  const c = shape(m), values = valuesOf(m, c), text = fill(words(body.text, 5000), values), t = body.template ? await getTemplate(body.template) : null;
  if (body.template && !t) return null;
  const own = t && t.body.includes("{answer}");
  const mail = replyMail(own ? { subject: t.subject, body: t.body } : (await row("#email#reply")) || {}, { name: m.name, answer: text, date: values.date, message: m.message, number: c.ref, theme: t?.theme, subject: fill(line(body.subject, 150), values) });
  return { c, text, mail };
}
export async function casePreview(body) {
  const m = await get(body.id), b = m && await build({ ...body, text: words(body.text, 5000) || "Your answer shows here." }, m);
  return b ? ok({ subject: b.mail.subject, html: b.mail.html }) : bad(m ? "Unknown template." : "Unknown case.");
}
export async function caseReply(body) {
  const m = await get(body.id);
  if (!m || !EMAIL_RE.test(m.email || "")) return bad("Unknown case.");
  const b = await build(body, m);
  if (!b) return bad("Unknown template.");
  if (b.text.length < 2) return bad("Write your answer first.");
  const last = (Array.isArray(m.replies) ? m.replies : []).at(-1);
  if (last?.text === b.text && Date.now() - Date.parse(last.at) < 120000) return no("That answer has just gone out.");
  await deliver(m.email, b.mail);
  const at = new Date().toISOString(), reply = { at, subject: b.mail.subject, text: b.text };
  const kept = await save(m.id, { status: "closed", closedAt: at, closedBy: "reply", updatedAt: at, replies: [...(Array.isArray(m.replies) ? m.replies : []), reply] }, { table: CONTACT_TABLE });
  await noteMail(String(m.email).toLowerCase(), { subject: b.mail.subject, kind: "case", text: b.text });
  return ok({ case: shape(kept, await accountOf(m)), reply });
}
async function change(body, set, remove = []) {
  const m = await get(body.id);
  if (!m) return bad("Unknown case.");
  try { return ok({ case: shape(await save(m.id, { ...set, updatedAt: new Date().toISOString() }, { table: CONTACT_TABLE, remove, when: "attribute_exists(createdAt)" }), await accountOf(m)) }); }
  catch (err) { if (gone(err)) return bad("Unknown case."); throw err; }
}
export const caseClose = (body) => change(body, { status: "closed", closedAt: new Date().toISOString(), closedBy: "owner" });
export const caseReopen = (body) => change(body, { status: "new" }, ["closedAt", "closedBy"]);
export async function caseSet(body) {
  const set = {}, remove = [];
  if (body.priority !== undefined) { if (!PRIORITIES.includes(body.priority)) return bad("Unknown priority."); set.priority = body.priority; }
  if (body.category !== undefined) { if (!Object.hasOwn(CATEGORIES, body.category)) return bad("Unknown category."); set.category = body.category; }
  if (body.caseNote !== undefined) { const note = words(body.caseNote, 2000); if (note) set.caseNote = note; else remove.push("caseNote"); }
  return Object.keys(set).length || remove.length ? change(body, set, remove) : bad("Nothing to change.");
}

// ---- Saved answers: one row, `#answers` ----
const answerRows = async () => parse((await row("#answers"))?.list, []);
export const answersRead = async () => ok({ answers: await answerRows(), fields: FIELDS });
export async function answersWrite(body) {
  if (!Array.isArray(body.answers) || body.answers.length > 50) return bad("Keep 50 answers at most.");
  const answers = body.answers.map((a) => ({ id: /^[a-f0-9]{8}$/.test(a?.id || "") ? a.id : newId(), title: line(a?.title, 80), text: words(a?.text, 4000) }));
  if (answers.some((a) => !a.title || !a.text)) return bad("Each answer needs a title and some words.");
  if (JSON.stringify(answers).length > 150000) return bad("That is too much text. Make some answers shorter.");
  await save("#answers", { list: JSON.stringify(answers), updatedAt: new Date().toISOString() });
  return ok({ answers, fields: FIELDS });
}
