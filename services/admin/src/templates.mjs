// Templates the owner makes, and saved pieces to build with. The token and group are checked in handler.mjs.
// One row each: `#template#<id>` and `#component#<id>`. A few templates come with the console (READY): they
// have no row until they are changed, and removing the row puts them back. The emails the site sends by
// itself (welcome, update, reply) are in manage.mjs.
import { cleanTheme, FONTS, renderEmail, THEME } from "../../api/src/emails/layout.mjs";
import { COLOURS, mdBody, mdText } from "../../api/src/emails/md.mjs";
import { drawLetter, fromOwner, meField, owner, PERSONAL } from "./letter.mjs";
import * as manage from "./manage.mjs";
import { bad, deliver, drop, EMAIL_RE, fill, firstName, flat, gone, line, newId, no, ok, row, rowsOf, save, SITE, words } from "./kit.mjs";

export const KINDS = { newsletter: "Newsletter", case: "Answer to a case", journey: "Email journey", "one-to-one": "To one person", outreach: "First hello" };
const PIECES = ["title", "picture", "text", "button", "video", "mix"];
const MAX = 200, ID = /^[a-z0-9-]{4,40}$/;
export const FIELDS = [
  { key: "name", label: "Their name", sample: "Sam Rao", kinds: ["case", "journey", "one-to-one", "outreach"] }, { key: "first", label: "Their first name", sample: "Sam", kinds: ["case", "journey", "one-to-one", "outreach"] },
  { key: "me", label: "Your first name", sample: "Alex", kinds: PERSONAL },
  { key: "answer", label: "Your answer", sample: "It opens on 1 January.", kinds: ["case"] }, { key: "number", label: "The case number", sample: "#123", kinds: ["case"] }, { key: "date", label: "The day they wrote", sample: "2027-01-02", kinds: ["case"] },
  { key: "why", label: "Why them", sample: "you write about keeping a work diary", kinds: ["outreach"] }, { key: "found", label: "Where you found them", sample: "a talk", kinds: ["outreach"] },
];
const APP = "https://app.flexmywork.com";
const READY = {
  "open-the-app": { name: "Your log is waiting", kind: "journey", subject: "Your work log is ready", preheader: "One line is enough to begin.", heading: "One line is enough.",
    body: `Hi {first},\n\nYou have an account at Flexmywork and have not opened it yet. Here is the smallest way to begin: write down one thing you did today.\n\n:::button accent left\n[Write the first line](${APP})\n:::\n\nIf something stopped you, answer this email and tell us. A person reads it.` },
  "first-tip": { name: "A first tip", kind: "journey", subject: "What to write in a work log", preheader: "Three kinds of line that pay off later.", heading: "Three lines worth writing.",
    body: "Hi {first},\n\nMost of us forget half of what we did within a month. A line a day is enough to keep it.\n\n- **What changed** because of your work\n- **A number**, when there is one\n- **Who it was for**\n\nThat is all a good resume is made of later." },
  "come-back": { name: "It has been a while", kind: "journey", subject: "What did you finish this month?", preheader: "It takes a minute to catch up.", heading: "Catch up in a minute.",
    body: `Hi {first},\n\nIt has been a few weeks since your last visit. You do not have to fill the gap. Write the one thing from this month you would like to remember.\n\n:::button accent left\n[Open your log](${APP})\n:::` },
  "case-follow-up": { name: "Did that help?", kind: "journey", subject: "Did our answer help?", preheader: "Answer with one word.", heading: "",
    body: "Hi {first},\n\nA few days ago we answered your message. Did it help?\n\nAnswer this email with yes or no. If it is no, we will look again." },
  "short-note": { name: "A short note", kind: "one-to-one", subject: "A quick question", preheader: "", heading: "", body: "Hi {first},\n\nI am {me}, and I make Flexmywork.\n\nWrite here what you want to say." },
  "hello-from-me": { name: "Hello from me", kind: "one-to-one", subject: "Hello from Flexmywork", preheader: "", heading: "", body: "Hi {first},\n\nI am {me}, and I make Flexmywork. I saw your name on the list and wanted to say hello myself.\n\nMay I ask one thing? What made you want to keep a log of your work?\n\nJust answer this email. It comes to me." },
  "never-opened": { name: "You have not opened it yet", kind: "one-to-one", subject: "Did something get in the way?", preheader: "", heading: "", body: `Hi {first},\n\nI am {me}, and I make Flexmywork. You made an account and I think you have not opened it since.\n\nThat is fine. But if something was broken or unclear, I would like to fix it. What happened?\n\nIf you only forgot, it is here: [app.flexmywork.com](${APP})` },
  "ask-how-it-goes": { name: "How is it going?", kind: "one-to-one", subject: "How is it going?", preheader: "", heading: "", body: "Hi {first},\n\nI am {me}, and I make Flexmywork. You have used it for a while now, so I would like to hear the truth from you.\n\nWhat is the one thing you would change?\n\nOne line is enough." },
  "your-idea": { name: "Your idea is in", kind: "one-to-one", subject: "The thing you asked for is there", preheader: "", heading: "", body: "Hi {first},\n\n{me} here, from Flexmywork. You asked for something, and it is in the app now:\n\nWrite here what it is and where to find it.\n\nThank you for telling me. Is it how you meant it?" },
  "sorry-it-broke": { name: "Sorry, that was our mistake", kind: "one-to-one", subject: "Sorry about that", preheader: "", heading: "", body: "Hi {first},\n\nI am {me}, and I make Flexmywork. Something went wrong for you, and it was our mistake.\n\nWrite here what happened and what you did about it.\n\nIf anything still looks wrong, answer this and I will look myself." },
  "first-hello": { name: "First hello", kind: "outreach", subject: "A small tool for remembering your work", preheader: "", heading: "", body: "Hi {first},\n\nI am {me}. I found you through {found}, and I am writing because {why}.\n\nI am building Flexmywork: a work log that turns into a resume when you need one. Would you try it for a week and tell me what is wrong with it?\n\nIf not, no answer is needed and I will not write again." },
};

const MAX_BODY = 20000;
const cleanTemplate = (v) => ({ name: line(v?.name, 60), kind: Object.hasOwn(KINDS, v?.kind || "") ? v.kind : "one-to-one", subject: line(v?.subject, 150), preheader: line(v?.preheader, 200), heading: line(v?.heading, 120), body: words(v?.body, MAX_BODY), theme: cleanTheme(v?.theme) });
const shape = (id, r) => ({ id, ...cleanTemplate(r), archived: r.archived === true, ready: Object.hasOwn(READY, id), changed: !Object.hasOwn(READY, id) || !!r.updatedAt, updatedAt: r.updatedAt || null });
/** One template by id, or null. */
export async function getTemplate(id) {
  if (typeof id !== "string" || !ID.test(id)) return null;
  const r = await row(`#template#${id}`);
  return r ? shape(id, r) : Object.hasOwn(READY, id) ? shape(id, READY[id]) : null;
}
export async function templateRows() {
  const saved = new Map((await rowsOf("#template#")).map((r) => [r.id, r]));
  return [...[...saved].map(([id, r]) => shape(id, r)), ...Object.keys(READY).filter((id) => !saved.has(id)).map((id) => shape(id, READY[id]))].sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")) || a.name.localeCompare(b.name));
}
export const componentRows = async () => (await rowsOf("#component#")).map((c) => ({ id: c.id, name: c.name, kind: c.kind, body: c.body || "", updatedAt: c.updatedAt })).sort((a, b) => a.name.localeCompare(b.name));

/** What a person's fields are filled with. Their name is their own words, so it goes in as plain ones. */
export const personFields = (p) => ({ name: flat(p?.name) || "there", first: firstName(p?.name) || "there" });
/** A template as an email. `values` are already plain; `reason` is the line that says why they got it. */
export function draw(t, values, { reason = "You are getting this because you have an account at flexmywork.com.", unsubscribeUrl = "" } = {}) {
  const subject = line(fill(t.subject, values), 150) || "Flexmywork";
  return renderEmail({ subject, preheader: line(fill(t.preheader, values), 200) || subject, heading: line(fill(t.heading, values), 120), paragraphs: [], body: mdBody(fill(t.body, values)), theme: t.theme, reason, siteUrl: SITE, unsubscribeUrl });
}
const samples = () => Object.fromEntries(FIELDS.map((f) => [f.key, f.sample]));
export const plain = (t, values) => ({ subject: line(fill(t.subject, values), 150), text: mdText(fill(t.body, values)).trim() });

/** Added to what `GET templates` gives for the emails the site sends by itself. */
export async function templatesRead() {
  const [base, custom, components] = await Promise.all([manage.templateRead(), templateRows(), componentRows()]);
  return ok({ ...JSON.parse(base.body), custom, components, kinds: Object.entries(KINDS).map(([id, name]) => ({ id, name })), fonts: Object.entries(FONTS).map(([id, [name, css]]) => ({ id, name, css })), themeDefault: THEME,
    colours: Object.entries(COLOURS).map(([id, c]) => ({ id, name: id[0].toUpperCase() + id.slice(1), hex: c[0] })), fields: FIELDS });
}
async function room(prefix) { return (await rowsOf(prefix)).length < MAX; }
export async function templateSave(body) {
  const t = cleanTemplate(body), id = body.id || newId();
  if (t.name.length < 2) return bad("Give the template a name.");
  if (!Object.hasOwn(KINDS, body.kind || "")) return bad("Choose what the template is for.");
  if (body.id && !(await getTemplate(body.id))) return bad("Unknown template.");
  if (!body.id && !(await room("#template#"))) return no(`Keep ${MAX} templates at most. Delete one you no longer use.`);
  const at = new Date().toISOString(), old = await row(`#template#${id}`);
  return ok({ template: shape(id, await save(`#template#${id}`, { ...t, updatedAt: at, createdAt: old?.createdAt || at })) });
}
export async function templateCopy(body) {
  let from = await getTemplate(body.id);
  if (!from) {   // one of the emails the site sends by itself: its words become a template of its own
    const base = JSON.parse((await manage.templateRead()).body).templates.find((t) => t.id === body.id);
    if (!base) return bad("Unknown template.");
    const v = Object.fromEntries(base.fields.map((f) => [f.key, f.value]));
    from = { ...v, name: base.name, kind: base.id === "reply" ? "case" : "newsletter" };
  }
  return templateSave({ ...from, id: undefined, name: line(body.name, 60) || `${from.name} copy`.slice(0, 60) });
}
export async function templateArchive(body) {
  const t = await getTemplate(body.id);
  if (!t) return bad("Unknown template.");
  return ok({ template: shape(t.id, await save(`#template#${t.id}`, { ...cleanTemplate(t), archived: body.on !== false, updatedAt: new Date().toISOString() })) });
}
/** `usedIn(id)` gives the names of the journeys that send it. */
export async function templateRemove(body, who, { usedIn }) {
  const t = await getTemplate(body.id);
  if (!t) return bad("Unknown template.");
  const used = t.ready ? [] : await usedIn(t.id);
  if (used.length) return no("A journey sends this template. Take it out of the journey first.", { usedIn: used });
  await drop(`#template#${t.id}`);
  return ok({});
}
const asked = async (body) => (body.template && typeof body.template === "object" ? cleanTemplate(body.template) : getTemplate(body.id));
async function sampleMail(t) {
  const unsubscribeUrl = ["newsletter", "journey"].includes(t.kind) ? `${SITE}/unsubscribe` : "";
  if (!PERSONAL.includes(t.kind)) return { mail: draw(t, samples(), { unsubscribeUrl }) };
  const o = await owner(), values = { ...samples(), ...meField(o) };
  return { mail: drawLetter({ subject: line(fill(t.subject, values), 150) || "Flexmywork", text: fill(t.body, values), owner: o, reason: "You are getting this because you joined the list at flexmywork.com." }), from: fromOwner(o) };
}
export async function templateLook(body) {
  const t = await asked(body);
  if (!t) return bad("Unknown template.");
  const { mail } = await sampleMail(t);
  return ok({ subject: mail.subject, html: mail.html });
}
/** A test, to the person signed in and nobody else. */
export async function templateTry(body, who) {
  const t = await asked(body);
  if (!t) return bad("Unknown template.");
  if (!EMAIL_RE.test(who?.email || "")) return bad("Your sign-in has no email address.");
  const { mail, from } = await sampleMail(t);
  await deliver(who.email, { ...mail, subject: `[Test] ${mail.subject}`.slice(0, 160) }, "", from);
  return ok({});
}

// ---- Saved pieces ----
export async function componentsRead() { return ok({ components: await componentRows() }); }
export async function componentSave(body) {
  const name = line(body.name, 60), text = words(body.body, 6000), id = body.id || newId();
  if (name.length < 2) return bad("Give the piece a name.");
  if (!text) return bad("The piece is empty.");
  if (typeof id !== "string" || !ID.test(id)) return bad("Unknown piece.");
  if (!body.id && !(await room("#component#"))) return no(`Keep ${MAX} pieces at most. Delete one you no longer use.`);
  try {
    const c = await save(`#component#${id}`, { name, kind: PIECES.includes(body.kind) ? body.kind : "mix", body: text, updatedAt: new Date().toISOString() }, body.id ? { when: "attribute_exists(email)" } : {});
    return ok({ component: { id, name: c.name, kind: c.kind, body: c.body, updatedAt: c.updatedAt } });
  } catch (err) { if (gone(err)) return bad("Unknown piece."); throw err; }
}
export async function componentRemove(body) {
  if (typeof body.id !== "string" || !ID.test(body.id) || !(await row(`#component#${body.id}`))) return bad("Unknown piece.");
  await drop(`#component#${body.id}`);
  return ok({});
}
export const componentLook = async (body) => ok({ html: draw({ subject: "Piece", preheader: "", heading: "", body: words(body.body, 6000), theme: body.theme }, samples()).html });
