// Reads every made-up resume and counts, field by field, how many the reader got exactly right.
// `node test/resumes/score.mjs` prints the table; the test keeps the figures from slipping.
import { readResume } from "../../src/resume.mjs";

const same = (a, b) => String(a ?? "").toLowerCase().replace(/\s+/g, " ").trim() === String(b ?? "").toLowerCase().replace(/\s+/g, " ").trim();
export function score(set) {
  const got = {}, misses = [];
  const mark = (field, ok, id, want, had) => { const g = got[field] ||= { right: 0, of: 0 }; g.of += 1; if (ok) g.right += 1; else misses.push({ id, field, want, had }); };
  const listed = (field, id, want, had) => { for (const w of want) mark(field, had.some((h) => same(h, w)), id, w, had); mark(`${field} (nothing extra)`, had.every((h) => want.some((w) => same(h, w))), id, want, had); };
  for (const { id, text, want } of set) {
    const r = readResume(text), v = (f) => f?.value ?? "";
    mark("name", same(v(r.name), want.name), id, want.name, v(r.name));
    mark("headline", same(v(r.headline), want.headline), id, want.headline, v(r.headline));
    mark("place", same(v(r.place), want.place), id, want.place, v(r.place));
    if (want.links) listed("links", id, want.links, r.links.map(v));
    mark("number of jobs", r.jobs.length === want.jobs.length, id, want.jobs.length, r.jobs.map((j) => `${v(j.title)} @ ${v(j.company)}`));
    want.jobs.forEach((w, i) => {
      const j = r.jobs[i] || {};
      ["title", "company", "place", "start", "end"].forEach((k, n) => mark(`job ${k}`, same(v(j[k]), w[n]), id, w[n], v(j[k])));
      mark("job points", (j.points || []).length === w[5], id, w[5], (j.points || []).map((p) => p.text));
      mark("job is current", (j.current === true) === (w[4] === ""), id, w[4], j.current);
    });
    for (const p of want.points || []) mark("whole points", r.jobs.some((j) => j.points.some((x) => x.text === p)), id, p, "");
    if (want.groups) listed("projects under a job", id, want.groups, r.jobs.flatMap((j) => j.groups.map((g) => g.name)));
    if (want.education) {
      mark("number of studies", r.education.length === want.education.length, id, want.education.length, r.education.map((e) => `${v(e.school)} / ${v(e.degree)}`));
      want.education.forEach((w, i) => { const e = r.education[i] || {}; ["school", "degree", "start", "end"].forEach((k, n) => mark(`study ${k}`, same(v(e[k]), w[n]), id, w[n], v(e[k]))); });
    }
    if (want.skills) listed("skills", id, want.skills, r.skills.map(v));
    if (want.languages) listed("languages", id, want.languages, r.languages.map(v));
    if (want.projects) listed("projects", id, want.projects, r.projects.map((p) => v(p.name)));
    if (want.certificates) mark("certificates", r.certificates.length === want.certificates, id, want.certificates, r.certificates.map(v));
  }
  const total = Object.values(got).reduce((t, g) => ({ right: t.right + g.right, of: t.of + g.of }), { right: 0, of: 0 });
  return { got, misses, total };
}
if (process.argv[1]?.endsWith("score.mjs")) {
  const { SET_A } = await import("./set-a.mjs"), { SET_B } = await import("./set-b.mjs");
  for (const [name, set] of [["A, used to tune the rules", SET_A], ["B, kept aside", SET_B]]) {
    const s = score(set);
    console.log(`\nSet ${name}: ${set.length} resumes, ${s.total.right} of ${s.total.of} fields right (${(100 * s.total.right / s.total.of).toFixed(1)}%)`);
    for (const [k, g] of Object.entries(s.got)) console.log(`  ${k.padEnd(34)} ${g.right}/${g.of}`);
    if (process.argv.includes("--misses") && name[0] === (process.argv[3] || "A")) for (const m of s.misses) console.log(JSON.stringify(m));
  }
}
