// Resume documents for Claude: read as plain text. They are the resume editor's own JSON, whose shape is
// the editor's to change (apps/app/src/data/resume-doc.ts), so nothing about it is taken for granted here:
// a field that is missing or of another kind is passed over. Nothing here changes a resume: what an assistant has to
// say about one goes into a copy made for a job, beside the one it came from (copyFor).
import { randomUUID } from "node:crypto";
import { LIMITS } from "../limits.mjs";
import { Refused } from "../check.mjs";
import { ID, get } from "../store.mjs";
import { resumesRead, resumeDocRead, resumeDocWrite } from "../rdocs.mjs";
import { madeUp } from "../writer-words.mjs";
import { heldBack } from "./gate.mjs";
import { text, texts, whole, part, tidy } from "./kit.mjs";

const str = (v) => (typeof v === "string" ? v.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*+/g, "").trim() : "");
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object" && x.hidden !== true) : []);
/** A resume as it reads, without what is hidden on it and without lines taken from entries in `held`. */
export function resumeText(doc, held = new Set()) {
  const out = [], say = (...parts) => { const s = parts.map(str).filter(Boolean).join(", "); if (s) out.push(s); };
  const lines = (v) => { for (const b of list(v)) { if (held.has(b.from?.id)) continue; const s = [str(b.label), str(b.text)].filter(Boolean).join(": "); if (s) out.push(`- ${s}`); } };
  const h = doc?.header && typeof doc.header === "object" ? doc.header : {};
  say(h.name); say(h.title); lines(h.contact);
  for (const s of list(doc?.sections)) {
    const at = out.length;
    say(s.text);
    for (const i of list(s.items)) {
      say(i.title, i.org, i.place);
      const from = str(i.start), to = str(i.end) || (from ? "now" : "");
      if (from || to) out.push([from, to].filter(Boolean).join(" to "));
      lines(i.bullets); say(i.tech); say(i.link);
    }
    lines(s.bullets);
    if (out.length > at) out.splice(at, 0, "", `## ${str(s.title) || str(s.kind) || "Section"}`);
  }
  return out.join("\n").trim();
}
/** The same resume in pieces for the search over everything (memory.mjs): one for each job or project on it. Never its top, its links or its references. */
export function resumePieces(r, held) {
  const name = str(r.name) || "Resume", at = { id: `resume:${r.id}`, day: r.updatedAt?.slice(0, 10) || "" }, out = [];
  const lines = (v) => list(v).filter((b) => !held.has(b.from?.id)).map((b) => [str(b.label), str(b.text)].filter(Boolean).join(": ")).filter(Boolean);
  for (const s of list(r.doc?.sections)) {
    if (["links", "references"].includes(s.kind)) continue;
    const own = [str(s.text), ...lines(s.bullets)].filter(Boolean).join("\n");
    if (own) out.push({ ...at, title: `${name}, ${str(s.title) || str(s.kind)}`, text: own });
    for (const i of list(s.items)) {
      const said = [[str(i.title), str(i.org)].filter(Boolean).join(", "), ...lines(i.bullets), str(i.tech)].filter(Boolean).join("\n");
      if (said) out.push({ ...at, title: `${name}, ${str(i.title) || str(i.org) || str(s.title)}`, text: said, org: str(i.org), ...(i.ref?.kind === "company" ? { companyId: i.ref.id } : i.ref?.kind === "project" ? { projectId: i.ref.id } : {}) });
    }
  }
  return out;
}

const plain = (v) => str(v).replace(/\s+/g, " ").toLowerCase();
const rowsOf = (v, what) => { if (v === undefined) return []; if (!Array.isArray(v) || v.length > LIMITS.resumeChanges || v.some((x) => !x || typeof x !== "object" || Array.isArray(x))) throw new Refused(`\`${what}\` is a list of up to ${LIMITS.resumeChanges}.`); return v; };
const said = (v, what, max = 400) => { const t = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : ""; if (!t || t.length > max) throw new Refused(`${what} is a text of up to ${max} characters.`); return t; };
/**
 * A copy of a resume with the changes an assistant worked out with the person. The rules of our own help hold here too: a new line may
 * hold no figure and no name that is not in the line it replaces or in the entry it names. All of it is checked before anything is saved.
 */
async function copyFor(ctx, a) {
  const { resume } = await resumeDocRead(ctx.full, { id: a.id }), doc = resume.doc, held = await heldBack(ctx);
  if (!doc || !Array.isArray(doc.sections)) throw new Refused("This resume cannot be read. Open it in Flexmywork first.");
  const change = rowsOf(a.change, "change"), add = rowsOf(a.add, "add"), leave = Array.isArray(a.leaveOut) ? a.leaveOut : [];
  if (!change.length && !add.length && !leave.length && a.summary === undefined) throw new Refused("Say what should be different: change, add, leaveOut or summary.");
  const items = doc.sections.flatMap((s) => (s && Array.isArray(s.items) ? s.items.filter((i) => i && typeof i === "object").map((i) => ({ s, i })) : []));
  const bullets = [...doc.sections.flatMap((s) => (Array.isArray(s?.bullets) ? s.bullets : [])), ...items.flatMap(({ i }) => (Array.isArray(i.bullets) ? i.bullets : []))].filter((b) => b && typeof b === "object" && !held.has(b.from?.id));
  const find = (was) => bullets.find((b) => plain(b.text) === plain(was) && b.hidden !== true), wrong = [];
  const entry = async (id) => { const key = typeof id === "string" ? id.replace(/^entry:/, "") : ""; return ID.test(key) ? await get(ctx.db, ctx.sub, `ENTRY#${key}`) : null; };   // through the filter: a Personal entry is not there
  const true_ = (line, source, what) => { const extra = madeUp(line, source); if (extra) wrong.push(`${what}: "${extra}" is not in the line it replaces or in the entry it names.`); return line; };
  for (const c of change) {
    const b = find(said(c.was, "`was`", 1000)), line = said(c.text, "`text`"), e = c.entryId === undefined ? null : await entry(c.entryId);
    if (!b) { wrong.push(`Not on this resume: "${String(c.was).slice(0, 80)}".`); continue; }
    if (c.entryId !== undefined && !e) { wrong.push(`No entry with the id ${String(c.entryId).slice(0, 60)}.`); continue; }
    true_(line, `${str(b.text)}\n${e?.text || ""}`, `"${line.slice(0, 60)}"`);
    b.text = line;
    if (e) b.from = { id: e.id, date: e.date };
  }
  for (const x of add) {
    const line = said(x.text, "`text`"), e = await entry(x.entryId), at = items.find(({ i }) => i.hidden !== true && [i.title, i.org, [str(i.title), str(i.org)].filter(Boolean).join(", ")].some((n) => plain(n) && plain(n) === plain(x.under)));
    if (!e) { wrong.push(`"${line.slice(0, 60)}" needs the entry it comes from, in entryId.`); continue; }
    if (!at) { wrong.push(`There is no job or project called "${String(x.under ?? "").slice(0, 80)}" on this resume.`); continue; }
    true_(line, e.text, `"${line.slice(0, 60)}"`);
    (at.i.bullets ||= []).push({ id: randomUUID().slice(0, 8), text: line, from: { id: e.id, date: e.date } });
  }
  for (const was of leave) { const b = typeof was === "string" ? find(was) : null; if (b) b.hidden = true; else wrong.push(`Not on this resume: "${String(was).slice(0, 80)}".`); }
  if (a.summary !== undefined) {
    const line = said(a.summary, "The summary", 800);
    true_(line, `${resumeText(doc, held)}\n${add.length ? bullets.map((b) => str(b.text)).join("\n") : ""}`, "The summary");
    const at = doc.sections.find((s) => s?.kind === "summary");
    if (at) Object.assign(at, { text: line, hidden: false });
    else doc.sections.unshift({ id: randomUUID().slice(0, 8), kind: "summary", title: "Summary", column: "main", text: line, items: [], bullets: [] });
  }
  if (wrong.length) throw new Refused(`Nothing was saved. ${wrong.slice(0, 6).join(" ")}`);
  const job = a.jobId === undefined ? null : typeof a.jobId === "string" && ID.test(a.jobId) ? await get(ctx.db, ctx.sub, `JOB#${a.jobId}`) : undefined;
  if (job === undefined) throw new Refused("There is no saved job with that id.");
  if (job) doc.job = { id: job.id, title: job.title, company: job.company || "", text: job.text || "", ...(job.requirements?.length ? { asks: job.requirements } : {}) };
  const name = a.name === undefined ? [resume.name, job ? [job.title, job.company].filter(Boolean).join(", ") : "copy"].filter(Boolean).join(" for ").slice(0, LIMITS.resumeName) : said(a.name, "The name", LIMITS.resumeName);
  const { resume: made } = await resumeDocWrite(ctx.full, { name, doc: { ...doc, id: randomUUID(), name, updatedAt: Date.now() } });
  return { saved: resumeOut(made), madeFrom: resumeOut(resume), changed: change.length, added: add.length, leftOut: leave.length, open: `${APP}/resume?open=${made.id}` };
}
const APP = (process.env.APP_ORIGIN || "https://app.flexmywork.com").replace(/\/+$/, "");
const each = (description, properties, required) => ({ type: "array", maxItems: LIMITS.resumeChanges, description, items: { type: "object", properties, required, additionalProperties: false } });

export const resumeOut = (r) => ({ id: r.id, name: r.name, changed: r.updatedAt?.slice(0, 10) });

export default [
  {
    name: "list_resumes", title: "List resumes", area: "resumes",
    description: "Lists the resumes the person has made in Flexmywork: name, id and when each last changed.",
    input: {},
    async run(ctx) { return { resumes: (await resumesRead(ctx)).resumes.map(resumeOut) }; },
  },
  {
    name: "get_resume", title: "Read one resume", area: "resumes",
    description: "One resume as plain text. A long one comes in parts.",
    input: { id: text("The resume's id."), part: whole("Which part, from 1.", 1, 50) }, required: ["id"],
    async run(ctx, a) {
      const { resume } = await resumeDocRead(ctx, { id: a.id });
      return tidy({ ...resumeOut(resume), text: part(resumeText(resume.doc, await heldBack(ctx)) || "(empty)", 20000, a.part) });
    },
  },
  {
    name: "save_tailored_resume", title: "Save a resume for one job", area: "resumes", writes: true,
    description: "Saves a changed copy of a resume, for example fitted to one job. The one it is made from stays as it is. Show the person the changes first. A new line may only say what its old line or the entry it names says.",
    input: {
      id: text("The resume to copy."), jobId: text("The saved job it is for."), name: text("Name of the copy.", LIMITS.resumeName), summary: text("New summary.", 800),
      change: each("Lines to say better.", { was: text("The line as get_resume gives it, without the dash."), text: text(""), entryId: text("The entry that backs it.") }, ["was", "text"]),
      add: each("Lines to add.", { under: text("The job or project on the resume it belongs to."), text: text(""), entryId: text("The entry it comes from.") }, ["under", "text", "entryId"]),
      leaveOut: texts("Lines to leave out, as get_resume gives them.", LIMITS.resumeChanges),
    }, required: ["id"],
    run: copyFor,
    route: () => [],
  },
];
