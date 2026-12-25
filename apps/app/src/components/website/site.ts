// The Website page's data: what the person chose to show (`Site`), the page that comes out of it
// (`PublicPage`), and the calls that keep both for a signed-in person. The shapes are the ones in
// services/app/API.md, "Website". `buildPage` makes the same page here, from what the app already
// holds, so the preview answers at once and a guest can try it on the sample person; for a signed-in
// person the API's own preview replaces it as soon as it arrives, and that one is the truth.
import type { Source } from '@/data/resume-doc';
import { api } from '@/lib/api';

export const SITE_THEMES = ['paper', 'ink', 'mono', 'serif', 'bold', 'grid'] as const;
export type SiteTheme = (typeof SITE_THEMES)[number];
export const THEME_INFO: Record<SiteTheme, { name: string; says: string; colors: [string, string, string] }> = {
  paper: { name: 'Paper', says: 'Warm and plain. Our own look.', colors: ['#f6f4ee', '#14161a', '#ff5a1f'] },
  ink: { name: 'Ink', says: 'Dark, with one bright colour.', colors: ['#14161a', '#f6f4ee', '#ff5a1f'] },
  mono: { name: 'Mono', says: 'Monospace, like a readme.', colors: ['#ffffff', '#1b1d22', '#0f766e'] },
  serif: { name: 'Serif', says: 'Like a printed page.', colors: ['#fbf8f1', '#221c18', '#8a1c3c'] },
  bold: { name: 'Bold', says: 'A big band of colour on top.', colors: ['#2456c9', '#ffffff', '#f2b705'] },
  grid: { name: 'Grid', says: 'Everything in tidy cards.', colors: ['#eef0f3', '#14161a', '#1fa59c'] },
};

export type Pick = { show: boolean; items: 'all' | string[] };
export type Site = {
  handle: string; published: boolean; publishedAt: string; theme: SiteTheme;
  sections: { about: { show: boolean }; links: { show: boolean }; experience: Pick; projects: Pick; skills: Pick; log: { show: boolean; items: string[] } };
  updatedAt: string;
};
export type PublicProject = { name: string; about: string; tech: string[]; links: string[] };
export type PublicPage = {
  handle: string; theme: SiteTheme; name: string; headline: string; place: string; about: string; links: string[];
  experience: { company: string; role: string; industry: string; place: string; start: string; end: string; projects: PublicProject[] }[];
  projects: PublicProject[];
  skills: { name: string; level?: string; icon?: string }[];
  entries: { date: string; text: string; kind: string; tags: string[]; skills: string[]; project?: string }[];
  publishedAt: string;
};
export const LOG_LIMIT = 30;

export const emptySite = (): Site => ({
  handle: '', published: false, publishedAt: '', theme: 'paper', updatedAt: '',
  sections: { about: { show: true }, links: { show: true }, experience: { show: true, items: 'all' }, projects: { show: true, items: 'all' }, skills: { show: true, items: 'all' }, log: { show: false, items: [] } },
});

/** The handle as the API will keep it, and what is wrong with it, if anything. */
export function checkHandle(raw: string): { handle: string; problem: string | null } {
  const handle = raw.trim().toLowerCase();
  if (!handle) return { handle, problem: null };
  if (handle.length < 3 || handle.length > 30) return { handle, problem: 'Use 3 to 30 characters.' };
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(handle) || handle.includes('--')) return { handle, problem: 'Use small letters, numbers and single dashes. Start and end with a letter or a number.' };
  return { handle, problem: null };
}

/** The ids a pick stands for, in the order to show. `all` is every id, in the order given. */
export const picked = (pick: Pick, all: string[]) => (pick.items === 'all' ? all : pick.items.filter((id) => all.includes(id)));

const web = (link: string) => /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(link.trim());
const noMail = (text: string) => text.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '').replace(/[ \t]{2,}/g, ' ').trim();

/** The entries that may be chosen for the page: never a private one (those are already left out of
 *  `source`), and never one whose project belongs to a confidential company. */
export function entriesToChoose(source: Source) {
  const hidden = new Set(source.companies.filter((c) => c.confidential).map((c) => c.id));
  const secret = new Set(source.projects.filter((p) => p.companyId && hidden.has(p.companyId)).map((p) => p.id));
  return source.entries.filter((e) => !e.projectId || !secret.has(e.projectId));
}

/** The public page, made here by the same rules as the API. */
export function buildPage(site: Site, source: Source): PublicPage {
  const s = site.sections;
  const company = (id?: string) => source.companies.find((c) => c.id === id);
  // A confidential company's projects lose their names and links.
  const project = (id: string): PublicProject | null => {
    const p = source.projects.find((x) => x.id === id);
    if (!p) return null;
    const c = company(p.companyId);
    return c?.confidential ? { name: `a project at ${c.name}`, about: noMail(p.about), tech: p.tech, links: [] } : { name: p.name, about: noMail(p.about), tech: p.tech, links: p.links.filter(web) };
  };
  const jobs = s.experience.show ? picked(s.experience, source.companies.map((c) => c.id)) : [];
  const projects = s.projects.show ? picked(s.projects, source.projects.map((p) => p.id)) : [];
  const under = (cid: string) => projects.filter((id) => source.projects.find((p) => p.id === id)?.companyId === cid);
  const chosen = new Map(entriesToChoose(source).map((e) => [e.id, e]));
  return {
    handle: site.handle, theme: site.theme, name: source.name, headline: noMail(source.headline), place: source.place,
    about: s.about.show ? noMail(source.about) : '',
    links: s.links.show ? source.links.filter(web) : [],
    experience: jobs.flatMap((id) => { const c = company(id); return c ? [{ company: c.name, role: c.role, industry: c.industry, place: c.place, start: c.start, end: c.end, projects: under(id).flatMap((pid) => project(pid) ?? []) }] : []; }),
    projects: projects.filter((id) => { const cid = source.projects.find((p) => p.id === id)?.companyId; return !cid || !jobs.includes(cid); }).flatMap((id) => project(id) ?? []),
    skills: s.skills.show ? picked(s.skills, source.skillRows.map((k) => k.id)).flatMap((id) => { const k = source.skillRows.find((x) => x.id === id); return k ? [{ name: k.name, level: k.level }] : []; }) : [],
    entries: s.log.show ? s.log.items.flatMap((id) => { const e = chosen.get(id); return e ? [{ date: e.date, text: noMail(e.text), kind: e.kind, tags: e.tags, skills: e.skills, project: e.projectId ? project(e.projectId)?.name : undefined }] : []; }) : [],
    publishedAt: site.publishedAt,
  };
}

type Answer = { site: Site; preview: PublicPage };
export const siteApi = {
  load: () => api.get<Answer>('/site'),
  save: (change: Partial<Pick_<Site, 'handle' | 'theme'>> & { sections?: Partial<Site['sections']> }) => api.post<Answer>('/site', change),
  publish: (published: boolean) => api.post<Answer>('/site-publish', { published }),
};
type Pick_<T, K extends keyof T> = { [P in K]: T[P] };
