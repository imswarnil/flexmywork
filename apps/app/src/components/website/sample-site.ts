// The made-up person's site, for the sample build and a guest: what is chosen when the page opens, and
// the public page that comes out of it, made by the same rules as the API (services/app/src/site.mjs).
// Nothing here is sent anywhere, and nobody's real log is read by it.
import { publicName } from '@/data/live';
import { HANDLE, WEBSITE_LOG } from '@/data/sample';

import type { Parts } from './parts';
import { emptySite, picked, type PublicPage, type PublicProject, type Site } from './site';

export const sampleSite = (): Site => {
  const base = emptySite();
  return {
    ...base, handle: HANDLE, published: true, publishedAt: new Date(Date.now() - 41 * 86400000).toISOString(),
    sections: {
      ...base.sections, log: { show: true, items: WEBSITE_LOG }, education: { show: true }, open: { show: true, looking: 'A staff engineer role on a platform team, remote in Europe or in Lisbon.' },
      projects: { show: true, items: ['p-tracking-api', 'p-postgres-16-migration', 'p-dispatch-console', 'p-booking-service', 'p-design-system', 'p-billing-rewrite', 'p-pagewatch', 'p-queue-notes'] },
      pictures: { show: true, items: ['s-cover-0', 's-cover-1', 's-cover-2', 's-cover-5', 's-cover-6', 's-cover-7'] },
    },
    chat: {
      ...base.chat, ask: true, write: true,
      answers: [{ q: 'What is your notice period?', a: 'Two months. It can be a little shorter when the handover is done early.' }, { q: 'Do you need a visa to work in the EU?', a: 'No. I live in Lisbon and may work anywhere in the EU.' }],
    },
  };
};

const noMail = (text = '') => text.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '').replace(/[ \t]{2,}/g, ' ').trim();
const web = (link: string) => /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(link.trim());
const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'project';

/** `media` says where each picked picture is: file id to address. */
export function buildSample(site: Site, parts: Parts, media: ReadonlyMap<string, string>): PublicPage {
  const s = site.sections, { profile } = parts;
  const company = (id?: string) => parts.companies.find((c) => c.id === id);
  const pictures = new Set(s.pictures.show ? s.pictures.items : []);
  const src = (id: string) => (pictures.has(id) ? media.get(id) : undefined);
  const jobs = s.experience.show ? picked(s.experience, parts.companies.map((c) => c.id)) : [];
  const shown = (s.projects.show ? picked(s.projects, parts.projects.map((p) => p.id)) : []).flatMap((id) => parts.projects.find((p) => p.id === id) ?? []);
  const project = (p: Parts['projects'][number]): PublicProject => {
    const c = company(p.companyId);
    if (c?.confidential) return { name: `a project at ${publicName(c)}`, about: noMail(p.about), tech: p.tech, links: [] };
    const links = p.linkList.filter((l) => web(l.url));
    const base = { name: p.name, about: noMail(p.about), tech: p.tech, links: links.map((l) => l.url) };
    if (!s.cases.show) return base;
    const images = p.images.flatMap((i) => { const at = src(i.fileId); return at ? [{ src: at, caption: noMail(i.caption), alt: noMail(s.pictures.alts?.[i.fileId]) || undefined }] : []; });
    return {
      ...base, slug: slugOf(p.name), role: noMail(p.role), summary: noMail(p.summary), highlights: p.highlights.map((h) => noMail(h)), outcome: noMail(p.outcome), start: p.start, end: p.end, status: p.status || undefined,
      teamSize: p.teamSize ?? undefined,
      ...(s.cases.story ? { problem: noMail(p.problem), features: p.features.map((f) => noMail(f)), learned: noMail(p.learned), featureShots: p.featureList.map((f) => (f.fileId ? src(f.fileId) : undefined) ?? ''),
        results: p.results.map((r) => ({ label: noMail(r.label), value: noMail(r.value), before: noMail(r.before), after: noMail(r.after), how: noMail(r.how) })) } : {}), linkNames: links.some((l) => l.label) ? links.map((l) => l.label) : undefined, cover: src(p.cover) ?? images[0]?.src, images: images.length > 1 ? images : undefined,
    };
  };
  const named = (id?: string) => { const p = parts.projects.find((x) => x.id === id); return p ? project(p).name : undefined; };
  return {
    handle: site.handle, theme: site.theme, font: site.font, accent: site.accent, order: site.order, design: site.design, find: site.find,
    name: profile.name, headline: noMail(profile.headline), place: profile.place ?? '', photo: s.photo.show ? profile.avatarUrl || undefined : undefined, photoAlt: s.photo.alt, top: s.cover.show ? media.get(s.cover.fileId) : undefined, topAlt: s.cover.alt, resume: s.resume.show ? media.get(s.resume.fileId) : undefined,
    open: s.open.show ? { looking: noMail(s.open.looking) } : undefined,
    about: s.about.show ? noMail(profile.about) : '', links: s.links.show ? (profile.links ?? []).filter(web) : [], contact: s.contact.show,
    experience: jobs.flatMap((id) => { const c = company(id); return c ? [{ company: publicName(c), role: c.role, industry: c.industry, place: c.place, start: c.start, end: c.end, projects: shown.filter((p) => p.companyId === id).map(project) }] : []; }),
    projects: shown.filter((p) => !p.companyId || !jobs.includes(p.companyId)).map(project),
    skills: s.skills.show ? picked(s.skills, parts.skills.map((k) => k.id)).flatMap((id) => { const k = parts.skills.find((x) => x.id === id); return k ? [{ name: k.name, level: k.level }] : []; }) : [],
    entries: s.log.show ? s.log.items.flatMap((id) => { const e = parts.entries.find((x) => x.id === id); return e ? [{ date: e.date, text: noMail(e.text), kind: e.kind, tags: e.tags, skills: e.skills, project: named(e.projectId) }] : []; }) : [],
    education: s.education.show ? (profile.education ?? []).map((e) => ({ school: e.school, degree: e.degree, start: e.start, end: e.end })) : [],
    certificates: s.certificates.show ? s.certificates.items.flatMap((id) => { const d = parts.certificates.find((x) => x.id === id); return d ? [{ name: d.name, date: d.date }] : []; }) : [],
    publishedAt: site.publishedAt,
  };
}
