// Resume documents for Claude: read as plain text. They are the resume editor's own JSON, whose shape is
// the editor's to change (apps/app/src/data/resume-doc.ts), so nothing about it is taken for granted here:
// a field that is missing or of another kind is passed over. Writing one waits until that shape is settled.
import { resumesRead, resumeDocRead } from "../rdocs.mjs";
import { heldBack } from "./gate.mjs";
import { text, whole, part, tidy } from "./kit.mjs";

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
];
