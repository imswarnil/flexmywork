// What would make a public page stronger, read from what is on it. Plain checks, and no claims about what they bring.
// Nothing here changes a page: each open line only leads to the place where the person can do it.
import { isOn, picked, type Can, type Site } from './site';
import type { Parts } from './parts';

export type Tip = { id: string; done: boolean; say: string; /** Why, in a few words. */ why: string; go: { to: 'content' | 'chat' } | { href: string }; act: string };
export function strength(site: Site, parts: Pick<Parts, 'profile' | 'projects' | 'companies' | 'skills' | 'entries'>, can: Can): Tip[] {
  const s = site.sections, { profile } = parts, hidden = new Set(parts.companies.filter((c) => c.confidential).map((c) => c.id));
  const projects = isOn(site, 'projects') ? picked(s.projects, parts.projects.map((p) => p.id)).flatMap((id) => parts.projects.find((p) => p.id === id) ?? []) : [], open = projects.filter((p) => !p.companyId || !hidden.has(p.companyId));
  const tips: (Tip | false)[] = [
    { id: 'headline', done: !!profile.headline?.trim(), say: 'Say what you do in one line', why: 'It stands right under your name.', go: { href: '/you' }, act: 'Open You' },
    { id: 'about', done: isOn(site, 'about') && (profile.about ?? '').trim().length >= 80, say: 'A few sentences about you', why: 'The first thing people read.', go: { href: '/you' }, act: 'Open You' },
    { id: 'projects', done: projects.length >= 3, say: 'Show at least three projects', why: 'Your work is what they came for.', go: parts.projects.length >= 3 ? { to: 'content' } : { href: '/projects' }, act: parts.projects.length >= 3 ? 'Choose projects' : 'Open Projects' },
    { id: 'outcome', done: s.cases.show && open.some((p) => !!p.outcome?.trim()), say: 'Say what came of a project', why: 'The outcome shows when the project is opened.', go: s.cases.show ? { href: '/projects' } : { to: 'content' }, act: s.cases.show ? 'Open Projects' : 'Let projects open' },
    can.pictures && { id: 'pictures', done: s.pictures.show && s.pictures.items.length > 0, say: 'Add a picture to a project', why: 'You choose each one. None is public until you do.', go: { to: 'content' }, act: 'Choose pictures' },
    { id: 'skills', done: isOn(site, 'skills') && picked(s.skills, parts.skills.map((k) => k.id)).length >= 5, say: 'List five skills or more', why: 'Questions about a skill are answered from these.', go: parts.skills.length >= 5 ? { to: 'content' } : { href: '/skills' }, act: parts.skills.length >= 5 ? 'Choose skills' : 'Open Skills' },
    { id: 'links', done: s.links.show && (profile.links ?? []).length > 0, say: 'Add a link to your other pages', why: 'LinkedIn, GitHub or a site of your own.', go: profile.links?.length ? { to: 'content' } : { href: '/you' }, act: profile.links?.length ? 'Show your links' : 'Open You' },
    { id: 'recent', done: isOn(site, 'log') && s.log.items.length >= 3, say: 'Show three entries of recent work', why: 'You tick each one. Private entries can never be chosen.', go: { to: 'content' }, act: 'Choose entries' },
    can.chat && { id: 'write', done: site.chat.write, say: 'Let visitors write to you', why: 'They never see your email address.', go: { to: 'chat' }, act: 'Open Chat' },
    can.chat && site.chat.ask && { id: 'answers', done: site.chat.answers.length >= 2, say: 'Prepare two answers', why: 'For what a page cannot know, like notice or a visa.', go: { to: 'chat' }, act: 'Prepare answers' },
  ];
  return tips.filter((t): t is Tip => !!t);
}
