// The review of an imported resume as plain data: the proposal, changed by the person, and what of it
// would be saved. Every function takes the whole thing and answers a new one, so the page stays simple
// and this file can be tested on its own. No screen and no network here.
import type { Confirmed, JobRead, Point, ProjectRead, Proposal, Read } from '../../data/import-api';
import type { Profile } from '../../data/repo';
import type { Kind } from '../../data/sample';

export type Part = 'title' | 'company' | 'place' | 'start' | 'end';
export type PersonPart = 'name' | 'headline' | 'place' | 'about';
export type ListPart = 'links' | 'certificates' | 'languages';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** What the person wrote is no longer a guess. */
const typed = (f: Read, value: string): Read => ({ ...f, value, sure: value.trim() ? 'sure' : 'none' });

const job = (p: Proposal, id: string, fn: (j: JobRead) => JobRead): Proposal => ({ ...p, jobs: p.jobs.map((j) => (j.id === id ? fn(j) : j)) });
const point = (p: Proposal, id: string, fn: (x: Point) => Point): Proposal => ({ ...p, jobs: p.jobs.map((j) => (j.points.some((x) => x.id === id) ? { ...j, points: j.points.map((x) => (x.id === id ? fn(x) : x)) } : j)) });

export const setPerson = (p: Proposal, part: PersonPart, value: string): Proposal => ({ ...p, profile: { ...p.profile, [part]: { ...typed(p.profile[part], value), was: p.profile[part].was, on: p.profile[part].on || (!p.profile[part].was && !!value.trim()) } } });
export const takePerson = (p: Proposal, part: PersonPart, on: boolean): Proposal => ({ ...p, profile: { ...p.profile, [part]: { ...p.profile[part], on } } });
export const setJob = (p: Proposal, id: string, part: Part, value: string): Proposal => job(p, id, (j) => ({ ...j, [part]: typed(j[part], value), ...(part === 'end' ? { current: !value } : {}) }));
/** Still there: no end, and that is an answer. */
export const setCurrent = (p: Proposal, id: string, current: boolean): Proposal => job(p, id, (j) => ({ ...j, current, end: current ? { ...j.end, value: '', sure: 'none' } : j.end }));
/** Title and company the wrong way round, put right in one press. */
export const swap = (p: Proposal, id: string): Proposal => job(p, id, (j) => ({ ...j, title: { ...j.company, sure: 'sure' }, company: { ...j.title, sure: 'sure' }, savedId: '' }));
export const takeJob = (p: Proposal, id: string, on: boolean): Proposal => job(p, id, (j) => ({ ...j, on }));
export const sendTo = (p: Proposal, ids: string[], savedId: string): Proposal => ({ ...p, jobs: p.jobs.map((j) => (ids.includes(j.id) ? { ...j, savedId } : j)) });
/** We think it is right after a look: "check this" goes away. */
export const looksRight = (p: Proposal, id: string): Proposal => job(p, id, (j) => ({ ...j, title: ok(j.title), company: ok(j.company), place: ok(j.place), start: ok(j.start), end: ok(j.end) }));
const ok = (f: Read): Read => (f.sure === 'check' ? { ...f, sure: 'sure' } : f);

export const setPoint = (p: Proposal, id: string, change: Partial<Pick<Point, 'text' | 'kind' | 'tags' | 'skills' | 'on'>>): Proposal => point(p, id, (x) => ({ ...x, ...change, kindSure: change.kind ? 'sure' : x.kindSure }));
export const fileUnder = (p: Proposal, ids: string[], project: string): Proposal => ({ ...p, jobs: p.jobs.map((j) => ({ ...j, points: j.points.map((x) => (ids.includes(x.id) ? { ...x, project, projectSure: project ? 'sure' : 'none', projectWhy: '' } : x)) })) });
/** One change to every ticked point of a job. */
export function toAll(p: Proposal, id: string, change: { kind?: Kind; tag?: string; on?: boolean; project?: string }): Proposal {
  return job(p, id, (j) => ({ ...j, points: j.points.map((x) => {
    if (change.on !== undefined) return { ...x, on: change.on && !x.twin ? true : change.on ? x.on : false };
    if (!x.on) return x;
    return { ...x, ...(change.kind ? { kind: change.kind, kindSure: 'sure' as const } : {}), ...(change.tag && !x.tags.includes(change.tag) ? { tags: [...x.tags, change.tag].slice(0, 10) } : {}), ...(change.project !== undefined ? { project: change.project, projectSure: change.project ? 'sure' as const : 'none' as const, projectWhy: '' as const } : {}) };
  }) }));
}
/** Where a point could be cut in two: between sentences, or at "; ", or at an "and" near the middle. */
export function halves(text: string): [string, string] | null {
  const at = [...text.matchAll(/[.;]\s+(?=\S)|,?\s+and\s+(?=\p{Ll}+(?:ed|ing|t|e)\b)/gu)].map((m) => [m.index, m.index + m[0].length, /and/.test(m[0])] as const).filter(([a, b]) => a > 8 && text.length - b > 8);
  if (!at.length) return null;
  const mid = text.length / 2, [from, to, word] = at.sort((a, b) => (Number(a[2]) - Number(b[2])) || Math.abs(a[0] - mid) - Math.abs(b[0] - mid))[0];
  const rest = text.slice(to);
  return [text.slice(0, text[from] === '.' ? from + 1 : from).trim(), word ? rest[0].toUpperCase() + rest.slice(1) : rest.trim()];
}
export function splitPoint(p: Proposal, id: string, parts: [string, string]): Proposal {
  return { ...p, jobs: p.jobs.map((j) => ({ ...j, points: j.points.flatMap((x) => (x.id === id ? [{ ...x, text: parts[0] }, { ...x, id: `${x.id}b`, text: parts[1], twin: '' }] : [x])) })) };
}
/** A point and the one after it, as one. The tags and skills of both are kept. */
export function mergeNext(p: Proposal, id: string): Proposal {
  return { ...p, jobs: p.jobs.map((j) => {
    const i = j.points.findIndex((x) => x.id === id), next = j.points[i + 1];
    if (i < 0 || !next) return j;
    const a = j.points[i], text = `${a.text.trim()}${/[.!?;,]$/.test(a.text.trim()) ? '' : '.'} ${next.text.trim()}`;
    return { ...j, points: [...j.points.slice(0, i), { ...a, text, to: next.to, twin: '', on: true, tags: [...new Set([...a.tags, ...next.tags])].slice(0, 10), skills: [...new Set([...a.skills, ...next.skills])].slice(0, 10), project: a.project || next.project, projectSure: a.project ? a.projectSure : next.projectSure }, ...j.points.slice(i + 2)] };
  }) };
}

export const setProject = (p: Proposal, id: string, change: Partial<ProjectRead>): Proposal => ({ ...p, projects: p.projects.map((x) => (x.id === id ? { ...x, ...change, sure: change.name ? 'sure' : x.sure } : x)) });
/** A project by name: the one already in the review or saved, or a new one. Answers its key. */
export function addProject(p: Proposal, name: string, jobId: string, savedId = ''): [Proposal, string] {
  const clean = name.trim().slice(0, 100), have = p.projects.find((x) => (savedId && x.savedId === savedId) || same(x.name, clean));
  if (have) return [have.on || have.savedId ? p : setProject(p, have.id, { on: true }), have.id];
  const id = `r${p.projects.reduce((n, x) => Math.max(n, Number(x.id.slice(1)) + 1), 0)}`;
  return [{ ...p, projects: [...p.projects, { id, name: clean, sure: 'sure', line: null, job: savedId ? '' : jobId, about: '', highlights: [], tech: [], links: [], start: '', end: '', savedId, on: !savedId }] }, id];
}
export const setSkill = (p: Proposal, name: string, on: boolean): Proposal => ({ ...p, skills: p.skills.map((s) => (s.name === name ? { ...s, on } : s)) });
export const allSkills = (p: Proposal, on: boolean): Proposal => ({ ...p, skills: p.skills.map((s) => (s.have ? s : { ...s, on })) });
export const setStudy = (p: Proposal, i: number, change: Partial<Proposal['education'][number]>): Proposal => ({ ...p, education: p.education.map((e, n) => (n === i ? { ...e, ...change, sure: 'on' in change ? e.sure : 'sure' } : e)) });
export const setListed = (p: Proposal, part: ListPart, i: number, change: { value?: string; on?: boolean }): Proposal => ({ ...p, [part]: p[part].map((x, n) => (n === i ? { ...x, ...change, sure: change.value ? 'sure' : x.sure } : x)) });

// ---- With or without projects ----
/** A project the resume writes about by itself, not only a name we saw in a point. */
export const ownProject = (r: ProjectRead) => !r.savedId && (r.job === '' || r.about !== '' || r.highlights.length > 0);
/** Does this resume sort its work by project? Most do not, and then nobody should be asked about it. */
export const sortsByProject = (p: Proposal) => p.jobs.some((j) => j.points.some((x) => x.project && (x.projectWhy === 'heading' || x.projectWhy === 'saved')));
/** The same review with every point filed under its job only. Projects the resume writes about stay. */
export const withoutProjects = (p: Proposal): Proposal => ({
  ...p, projects: p.projects.filter(ownProject),
  jobs: p.jobs.map((j) => ({ ...j, points: j.points.map((x) => (x.project ? { ...x, project: '', projectSure: 'none' as const, projectWhy: '' as const } : x)) })),
});

// ---- What it comes to ----
/** The projects that will exist after this: ticked new ones, and saved ones that a point is filed under. */
const live = (p: Proposal) => p.projects.filter((x) => (x.savedId ? taken(p).some((t) => t.point.project === x.id) : x.on && x.name.trim()));
/** Every ticked point of a ticked job, with its job. */
export const taken = (p: Proposal) => p.jobs.filter((j) => j.on).flatMap((j) => j.points.filter((x) => x.on && x.text.trim()).map((x) => ({ job: j, point: x })));

/** Things a person should look at, in the order of the page. */
export function toCheck(p: Proposal) {
  const out: { where: string; id: string; what: string }[] = [];
  for (const k of ['name', 'headline', 'place', 'about'] as const) if (p.profile[k].sure === 'check') out.push({ where: 'person', id: k, what: k });
  for (const j of p.jobs) for (const k of ['title', 'company', 'place', 'start', 'end'] as const) if (j[k].sure === 'check') out.push({ where: 'job', id: j.id, what: k });
  p.education.forEach((e, i) => { if (e.sure === 'check') out.push({ where: 'study', id: String(i), what: 'education' }); });
  return out;
}
/** What stands in the way of saving, each with the step where it is put right. */
export function problems(p: Proposal) {
  const out: { step: number; id: string; text: string }[] = [];
  for (const j of p.jobs.filter((x) => x.on)) {
    const named = j.title.value || j.company.value || 'One job';
    if (!j.company.value.trim() && !j.savedId) out.push({ step: 1, id: j.id, text: `${named} needs a company, or untick it.` });
    if (!j.start.value && !j.end.value && j.points.some((x) => x.on)) out.push({ step: 1, id: j.id, text: `Say roughly when you were at ${j.company.value || named}. The year is enough.` });
    if (j.start.value && j.end.value && j.end.value < j.start.value.slice(0, j.end.value.length)) out.push({ step: 1, id: j.id, text: `${j.company.value || named} ends before it starts.` });
  }
  return out;
}

const uniq = (list: string[]) => list.filter((x, i) => x && list.findIndex((y) => same(x, y)) === i);
/** The part of the profile that would change, with what is there already kept in lists. */
export function profileOf(p: Proposal, now: Profile): Partial<Profile> | undefined {
  const out: Partial<Profile> = {};
  for (const k of ['name', 'headline', 'place', 'about'] as const) if (p.profile[k].on && p.profile[k].value.trim() && p.profile[k].value.trim() !== (now[k] ?? '')) out[k] = p.profile[k].value.trim().slice(0, { name: 80, headline: 160, place: 80, about: 1000 }[k]);
  const merged = (have: string[] = [], add: Proposal['links'], max: number, each: number) => { const more = add.filter((x) => x.on && x.value.trim()).map((x) => x.value.trim().slice(0, each)); const all = uniq([...have, ...more]).slice(0, max); return all.length > have.length ? all : undefined; };
  const links = merged(now.links, p.links, 8, 300), languages = merged(now.languages, p.languages, 20, 60), certificates = merged(now.certificates, p.certificates, 40, 200);
  if (links) out.links = links;
  if (languages) out.languages = languages;
  if (certificates) out.certificates = certificates;
  const studies = p.education.filter((e) => e.on && (e.school.trim() || e.degree.trim())).map(({ school, degree, start, end }) => ({ school: school.slice(0, 120), degree: degree.slice(0, 160), start, end }));
  if (studies.length) out.education = [...(now.education ?? []), ...studies].slice(0, 10);
  return Object.keys(out).length ? out : undefined;
}
export function confirmed(p: Proposal, importId: string, name: string, now: Profile): Confirmed {
  const projects = live(p), keys = new Set(projects.map((x) => x.id)), jobs = p.jobs.filter((j) => j.on), jobKeys = new Set(jobs.map((j) => j.id));
  const cut = (s: string, n: number) => s.trim().slice(0, n);
  return {
    importId, name: name.slice(0, 120), profile: profileOf(p, now),
    jobs: jobs.map((j) => (j.savedId ? { key: j.id, savedId: j.savedId } : { key: j.id, name: cut(j.company.value, 100), role: cut(j.title.value, 100), place: cut(j.place.value, 80), start: j.start.value, end: j.current ? '' : j.end.value })),
    projects: projects.map((x) => (x.savedId ? { key: x.id, savedId: x.savedId } : { key: x.id, name: cut(x.name, 100), job: jobKeys.has(x.job) ? x.job : '', about: cut(x.about, 500), highlights: uniq(x.highlights.map((h) => cut(h, 300))).slice(0, 12), tech: uniq(x.tech.map((t) => cut(t, 40))).slice(0, 20), links: uniq(x.links.map((l) => cut(l, 300))).slice(0, 8), start: x.start, end: x.end })),
    skills: p.skills.filter((s) => s.on && !s.have).map((s) => ({ name: cut(s.name, 40) })),
    entries: taken(p).map(({ job: j, point: x }) => ({ text: x.text.trim().slice(0, 2000), kind: x.kind, tags: x.tags, skills: x.skills.slice(0, 10).map((s) => cut(s, 40)), job: j.id, project: keys.has(x.project) ? x.project : '', from: j.start.value || j.end.value, to: j.current ? '' : j.end.value || (j.start.value ? '' : j.end.value) })),
  };
}
/** The numbers on the last page. Skills named on a point are added to the list too, so they are counted. */
export function counts(c: Confirmed, have: string[]) {
  const known = new Set(have.map((s) => s.toLowerCase())), skills = new Set([...c.skills.map((s) => s.name), ...c.entries.flatMap((e) => e.skills)].map((s) => s.toLowerCase()).filter((s) => !known.has(s)));
  return { entries: c.entries.length, companies: c.jobs.filter((j) => !j.savedId).length, merged: c.jobs.filter((j) => j.savedId).length, projects: c.projects.filter((p) => !p.savedId).length, skills: skills.size, profile: c.profile ? Object.keys(c.profile).length : 0 };
}
