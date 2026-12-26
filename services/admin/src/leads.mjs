// People the owner wants to reach: `#lead#<id>` rows. The token and group are checked in handler.mjs.
//
// WE NEVER SEND THE FIRST HELLO. Our email service forbids mail nobody asked for, and the same sending
// address carries every sign-in code: a few complaints would lock people out of the app. So this gives back
// the words, and the owner sends them from their own mailbox or LinkedIn. There is no bulk action, nothing is
// read from other sites and no address is guessed.
// "Do not contact" is for good. The address and the link are kept as a scramble (`#dnc#<hash>`), so they are
// known again after the lead is deleted, without keeping who it was.
import { createHash } from "node:crypto";
import { meField, needsName, owner } from "./letter.mjs";
import { getTemplate, plain, templateRows } from "./templates.mjs";
import { bad, day, DAY, drop, EMAIL_RE, firstName, flat, isDate, known, line, newId, no, ok, row, rowsOf, save, words } from "./kit.mjs";

export const STAGES = { found: "Found", contacted: "Contacted", replied: "Replied", trying: "Trying it", customer: "Customer", notnow: "Not now", dnc: "Do not contact" };
const ID = /^[a-f0-9]{8}$/, MAX = 1000, MAX_HISTORY = 100, STALE = 3;
const cleanLink = (v) => { const s = String(v ?? "").trim(); try { const u = new URL(s); return u.protocol === "https:" && s.length <= 300 ? u.href : ""; } catch { return ""; } };
const same = (link) => { try { const u = new URL(link); return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase(); } catch { return ""; } };
const mark = (kind, v) => `#dnc#${createHash("sha256").update(`${kind}|${v}`).digest("hex").slice(0, 40)}`;
const marksOf = ({ email, link }) => [email && mark("email", email), link && same(link) && mark("link", same(link))].filter(Boolean);
/** Did the person at this address, or with this page, ask not to be contacted? */
export async function isDnc(lead) { return (await Promise.all(marksOf(lead).map((k) => row(k)))).some(Boolean); }

const today = () => day();
const isDue = (l) => l.stage !== "dnc" && !!l.nextAt && l.nextAt <= today();
const shape = (r, users) => {
  const l = { id: r.id, name: r.name || "", found: r.found || "", link: r.link || "", email: r.mail || "", why: r.why || "", stage: Object.hasOwn(STAGES, r.stage) ? r.stage : "found", nextStep: r.nextStep || "", nextAt: r.nextAt || null, notes: r.notes || "", history: Array.isArray(r.history) ? r.history : [], createdAt: r.createdAt || null, updatedAt: r.updatedAt || null };
  return { ...l, isUser: !!(l.email && users?.has(l.email)), due: isDue(l) };
};
export const leadRows = async (users) => (await rowsOf("#lead#")).map((r) => shape(r, users)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
const get = async (id) => { const r = typeof id === "string" && ID.test(id) ? await row(`#lead#${id}`) : null; return r ? { ...r, id } : null; };
// what is worth doing today, the most overdue first. Built from what the owner wrote down, nothing else.
function todoOf(leads) {
  const who = (l) => l.name || "someone", out = [];
  for (const l of leads.filter((x) => x.due).sort((a, b) => a.nextAt.localeCompare(b.nextAt))) out.push({ id: l.id, text: `${l.nextStep || "Take the next step"}: ${who(l)}` });
  const quiet = (l, d) => !l.nextAt && Date.now() - Date.parse(l.updatedAt || l.createdAt) > d * DAY;
  for (const l of leads) {
    if (l.stage === "replied" && quiet(l, 0)) out.push({ id: l.id, text: `Answer ${who(l)}` });
    else if (l.stage === "found" && quiet(l, STALE)) out.push({ id: l.id, text: `Say hello to ${who(l)}, or let them go` });
    else if (l.stage === "trying" && quiet(l, 7)) out.push({ id: l.id, text: `Ask ${who(l)} how it is going` });
  }
  return out.slice(0, 30);
}
/** `users()` gives a Set of every address we know (users.mjs). */
export async function leadsRead(users) {
  const leads = await leadRows(await users());
  const templates = (await templateRows()).filter((t) => t.kind === "outreach" && !t.archived).map(({ id, name }) => ({ id, name }));
  return ok({ leads, stages: Object.entries(STAGES).map(([id, name]) => ({ id, name, n: leads.filter((l) => l.stage === id).length })), todo: todoOf(leads), templates });
}
const history = (r, what, text) => [...(Array.isArray(r?.history) ? r.history : []), { at: new Date().toISOString(), what, ...(text ? { text } : {}) }].slice(-MAX_HISTORY);
/** The stage "do not contact": remembered for good, and the person leaves the list if they are on it. */
async function forGood(l) {
  const at = new Date().toISOString();
  for (const k of marksOf(l)) await save(k, { at });
  if (l.email && (await row(l.email))?.status === "active") await save(l.email, { status: "unsubscribed", unsubscribedAt: at, updatedAt: at }, { ...known, remove: ["wall", "game"] });
}
export async function leadWrite(body, who, { users }) {
  const old = body.id ? await get(body.id) : null;
  if (body.id && !old) return bad("Unknown lead.");
  const have = (k, v, base) => (body[k] === undefined ? old?.[k === "email" ? "mail" : k] ?? base : v);
  const l = { name: have("name", line(body.name, 80), ""), found: have("found", line(body.found, 120), ""), link: have("link", cleanLink(body.link), ""), email: have("email", String(body.email || "").trim().toLowerCase(), ""), why: have("why", line(body.why, 300), ""),
    stage: have("stage", body.stage, "found"), nextStep: have("nextStep", line(body.nextStep, 160), ""), nextAt: have("nextAt", body.nextAt || null, null), notes: have("notes", words(body.notes, 4000), "") };
  if (l.name.length < 2) return bad("Give the lead a name.");
  if (body.link && !l.link) return bad("The link must start with https://.");
  if (l.email && (!EMAIL_RE.test(l.email) || l.email.startsWith("#") || l.email.length > 254)) return bad("That does not look like an email address.");
  if (!Object.hasOwn(STAGES, l.stage)) return bad("Unknown stage.");
  if (l.nextAt && !isDate(l.nextAt)) return bad("The date must look like 2027-01-31.");
  if (old?.stage === "dnc" && l.stage !== "dnc") return no("They asked not to be contacted. That is for good.");
  if (old?.stage !== "dnc" && await isDnc(l)) return no("They asked not to be contacted before. Please leave them be.");
  if (l.email && l.email !== old?.mail && (await users()).has(l.email)) return no("This person is a user already. Write to them from their page.", { duplicate: { kind: "user", id: l.email } });
  const all = await rowsOf("#lead#"), twin = all.find((r) => r.id !== old?.id && ((l.email && r.mail === l.email) || (l.link && same(r.link) === same(l.link))));
  if (twin) return no("You have this person already.", { duplicate: { kind: "lead", id: twin.id } });
  if (!old && all.length >= MAX) return no(`Keep ${MAX} leads at most.`);
  if (l.stage === "dnc") { await forGood(l); l.nextStep = ""; l.nextAt = null; }
  const id = old?.id || newId(), at = new Date().toISOString(), { email, ...rest } = l;
  const moved = !old ? history(null, "Added") : old.stage !== l.stage ? history(old, `Moved to ${STAGES[l.stage]}`) : undefined;
  return ok({ lead: shape({ id, ...(await save(`#lead#${id}`, { ...rest, mail: email, updatedAt: at, createdAt: old?.createdAt || at, history: moved })) }, await users()) });
}
export async function leadDraft(body) {
  const l = await get(body.id);
  if (!l) return bad("Unknown lead.");
  if (l.stage === "dnc" || await isDnc({ email: l.mail, link: l.link })) return no("They asked not to be contacted.");
  const t = await getTemplate(body.template || "first-hello");
  if (!t) return bad("Unknown template.");
  const o = await owner(), d = plain({ subject: line(body.subject, 150) || t.subject, body: words(body.body, 6000) || t.body }, { name: flat(l.name) || "there", first: firstName(l.name) || "there", why: flat(l.why) || "I think you would have good advice", found: flat(l.found) || "your work", ...meField(o) });
  if (needsName(`${d.subject} ${d.text}`)) return no(needsName("{me}"));
  if (o.name) d.text = `${d.text}\n\n${[o.name, o.line].filter(Boolean).join("\n")}`;
  return ok({ ...d, mailto: l.mail ? `mailto:${encodeURIComponent(l.mail).replace(/%40/g, "@")}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.text)}` : "" });
}
const change = async (l, set) => ok({ lead: shape({ id: l.id, ...(await save(`#lead#${l.id}`, { ...set, updatedAt: new Date().toISOString() }, { when: "attribute_exists(email)" })) }) });
export async function leadMark(body) {
  const l = await get(body.id), how = { email: "Wrote an email", linkedin: "Wrote on LinkedIn", other: "Got in touch" }[body.how];
  if (!l) return bad("Unknown lead.");
  if (!how) return bad("Say how you wrote: email, linkedin or other.");
  if (l.stage === "dnc") return no("They asked not to be contacted.");
  return change(l, { stage: l.stage === "found" ? "contacted" : l.stage, contactedAt: new Date().toISOString(), history: history(l, how) });
}
export async function leadNote(body) {
  const l = await get(body.id), text = words(body.text, 1000);
  if (!l) return bad("Unknown lead.");
  return text ? change(l, { history: history(l, "Note", text) }) : bad("Write the note first.");
}
export async function leadRemove(body) {
  const l = await get(body.id);
  if (!l) return bad("Unknown lead.");
  await drop(`#lead#${l.id}`);   // what was asked for good stays, as a scramble
  return ok({});
}
