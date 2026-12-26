// The Website page's data: what the person chose to show (`Site`), the page that comes out of it
// (`PublicPage`), and the calls that keep both for a signed-in person. The shapes are the ones in
// services/app/API.md, "Website". For a signed-in person the page is always the one the API made: the
// app never makes one of its own from their log. `sample-site.ts` makes a guest's, from made-up data.
import { api } from '@/lib/api';

import { RESERVED } from '../../../../../services/app/src/names.mjs';

export const SITE_THEMES = ['paper', 'ink', 'mono', 'serif', 'bold', 'grid', 'side', 'poster'] as const;
export type SiteTheme = (typeof SITE_THEMES)[number];
/** Ground, ink and accent, for the small picture of each theme. */
export const THEME_INFO: Record<SiteTheme, { name: string; says: string; colors: [string, string, string] }> = {
  paper: { name: 'Paper', says: 'Warm and wide, with your name large. Our own look.', colors: ['#f6f4ee', '#14161a', '#d9430c'] },
  ink: { name: 'Ink', says: 'Always dark. Each project is a wide picture.', colors: ['#0f1114', '#f1efe8', '#ff6a33'] },
  mono: { name: 'Mono', says: 'A readme. Words only, and pictures when a project is opened.', colors: ['#fdfdfc', '#1b1d22', '#0f766e'] },
  serif: { name: 'Serif', says: 'Set like a book, down the middle.', colors: ['#fbf8f1', '#221c18', '#8a1c3c'] },
  bold: { name: 'Bold', says: 'A big band of colour on top.', colors: ['#2456c9', '#ffffff', '#f2b705'] },
  grid: { name: 'Grid', says: 'Everything in tidy tiles.', colors: ['#eceff3', '#14161a', '#0f766e'] },
  side: { name: 'Side', says: 'You on the left, your work beside it.', colors: ['#ffffff', '#1a1c20', '#6d3fc0'] },
  poster: { name: 'Poster', says: 'Your name as large as it goes.', colors: ['#ffd84d', '#111111', '#111111'] },
};
export const SITE_FONTS = ['theme', 'grotesk', 'sans', 'space', 'serif', 'book', 'mono'] as const;
export type SiteFont = (typeof SITE_FONTS)[number];
export const FONT_NAME: Record<SiteFont, string> = { theme: 'From the theme', grotesk: 'Grotesk', sans: 'Plain', space: 'Space', serif: 'Serif', book: 'Book', mono: 'Mono' };
export const SITE_ACCENTS = ['theme', 'orange', 'teal', 'blue', 'violet', 'rose', 'green', 'gold'] as const;
export type SiteAccent = (typeof SITE_ACCENTS)[number];
export const ACCENT_COLOR: Record<Exclude<SiteAccent, 'theme'>, string> = { orange: '#c2410c', teal: '#0f766e', blue: '#2456c9', violet: '#6d3fc0', rose: '#b3264e', green: '#2f6f3a', gold: '#f2b705' };
export const SITE_ORDER = ['about', 'experience', 'projects', 'log', 'skills', 'education', 'contact'] as const;
export type SitePart = (typeof SITE_ORDER)[number];
export const PART_NAME: Record<SitePart, string> = { about: 'About', experience: 'Experience', projects: 'Projects', log: 'Recent work', skills: 'Skills', education: 'Education and certificates', contact: 'Contact' };
export const SITE_USES = ['about', 'experience', 'projects', 'skills', 'log', 'education'] as const;
export type SiteUse = (typeof SITE_USES)[number];

export type Pick = { show: boolean; items: 'all' | string[] };
export type Shown = { show: boolean };
export type Sections = {
  about: Shown; links: Shown; experience: Pick; projects: Pick; skills: Pick; log: { show: boolean; items: string[] };
  education: Shown; certificates: { show: boolean; items: string[] }; contact: Shown; open: { show: boolean; looking: string };
  /** Each project opens as a window with its whole story. */ cases: Shown;
  photo: Shown; /** File ids of the project pictures that may be copied to the public place. */ pictures: { show: boolean; items: string[] }; resume: { show: boolean; fileId: string };
};
export type Prepared = { q: string; a: string };
export type ChatSettings = { ask: boolean; write: boolean; use: SiteUse[]; answers: Prepared[] };
export type Site = {
  handle: string; published: boolean; publishedAt: string; theme: SiteTheme; font: SiteFont; accent: SiteAccent; order: SitePart[];
  /** Search engines may list the page. */ find: boolean;
  sections: Sections; chat: ChatSettings; updatedAt: string;
};
export type PublicProject = {
  name: string; about: string; tech: string[]; links: string[]; linkNames?: string[]; slug?: string; role?: string; summary?: string; highlights?: string[]; outcome?: string;
  start?: string; end?: string; status?: string; teamSize?: number; cover?: string; images?: { src: string; caption: string }[];
};
export type PublicPage = {
  handle: string; theme: SiteTheme; font: SiteFont; accent: SiteAccent; order: SitePart[]; find: boolean;
  name: string; headline: string; place: string; photo?: string; resume?: string; open?: { looking: string }; about: string; links: string[]; contact: boolean;
  experience: { company: string; role: string; industry: string; place: string; start: string; end: string; projects: PublicProject[] }[];
  projects: PublicProject[];
  skills: { name: string; level?: string; icon?: string }[];
  entries: { date: string; text: string; kind: string; tags: string[]; skills: string[]; project?: string }[];
  education: { school: string; degree: string; start: string; end: string }[]; certificates: { name: string; date: string }[];
  publishedAt: string;
};
/** What is switched on for everyone. */
export type Can = { pictures: boolean; chat: boolean; mail: boolean };
export const LOG_LIMIT = 30, ANSWER_LIMIT = 12, PICTURE_LIMIT = 24, CERTIFICATE_LIMIT = 20;
/** The page is at this address with the handle after it. */
export const HOST = 'flexmywork.com/';

export const emptySite = (): Site => ({
  handle: '', published: false, publishedAt: '', theme: 'paper', font: 'theme', accent: 'theme', order: [...SITE_ORDER], find: false, updatedAt: '',
  sections: {
    about: { show: true }, links: { show: true }, experience: { show: true, items: 'all' }, projects: { show: true, items: 'all' }, skills: { show: true, items: 'all' }, log: { show: false, items: [] },
    education: { show: false }, certificates: { show: false, items: [] }, contact: { show: true }, open: { show: false, looking: '' }, cases: { show: true }, photo: { show: false }, pictures: { show: false, items: [] }, resume: { show: false, fileId: '' },
  },
  chat: { ask: false, write: false, use: [...SITE_USES], answers: [] },
});

/** The handle as the API will keep it, and what is wrong with it, if anything. */
export function checkHandle(raw: string): { handle: string; problem: string | null } {
  const handle = raw.trim().toLowerCase();
  if (!handle) return { handle, problem: null };
  if (handle.length < 3 || handle.length > 30) return { handle, problem: 'Use 3 to 30 characters.' };
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(handle) || handle.includes('--')) return { handle, problem: 'Use small letters, numbers and single dashes. Start and end with a letter or a number.' };
  if (RESERVED.has(handle)) return { handle, problem: 'That handle is not available.' };
  return { handle, problem: null };
}

/** The ids a pick stands for, in the order to show. `all` is every id, in the order given. */
export const picked = (pick: { items: 'all' | string[] }, all: string[]) => (pick.items === 'all' ? all : pick.items.filter((id) => all.includes(id)));

/** The question with its spaces tidied, for telling two of them apart. */
export const sameQuestion = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

export type SiteChange = Partial<Omit<Site, 'sections' | 'chat' | 'published' | 'publishedAt' | 'updatedAt'>> & { sections?: Partial<Sections>; chat?: Partial<ChatSettings> };
export type SiteAnswer = { site: Site; preview: PublicPage; can?: Can };
export const siteApi = {
  load: () => api.get<SiteAnswer>('/site'),
  save: (change: SiteChange) => api.post<SiteAnswer>('/site', change),
  publish: (published: boolean) => api.post<SiteAnswer>('/site-publish', { published }),
};
