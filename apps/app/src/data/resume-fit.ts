// What of a resume is sent when somebody asks for help with it: words only, no name, address, phone, picture or school.
import { plain, type Doc, type ForJob, type Item, type Source } from './resume-doc';

const WORK = ['experience', 'projects', 'side', 'opensource', 'volunteering', 'achievements', 'custom'];
/** Not to be sent: what stands under a company the person keeps confidential, or under a project of one. */
export const closedTo = (source: Pick<Source, 'companies' | 'projects'>) => {
  const companies = new Set(source.companies.filter((c) => c.confidential).map((c) => c.id)), projects = new Set(source.projects.filter((p) => p.companyId && companies.has(p.companyId)).map((p) => p.id));
  return (i: Pick<Item, 'ref'>) => !!i.ref && (i.ref.kind === 'company' ? companies : projects).has(i.ref.id);
};
const NONE = () => false;
const enough = (text: string) => text.trim().split(/\s+/).length >= 3;
/** The lines about work that are on the page, top to bottom. */
export const workLines = (doc: Doc, closed: (i: Item) => boolean = NONE) => doc.sections.filter((s) => !s.hidden && WORK.includes(s.kind))
  .flatMap((s) => [...s.bullets, ...s.items.filter((i) => !i.hidden && !closed(i)).flatMap((i) => i.bullets)]).filter((b) => !b.hidden && enough(plain(b.text)))
  .map((b) => ({ id: b.id, text: plain(b.text).trim(), ...(b.from?.id ? { from: b.from.id } : {}) }));
/** The lines of one job that can be written again, one by one, and at most how many at a time. */
export const LINES_AT_ONCE = 8;
export const linesToImprove = (i?: Item) => (i?.bullets ?? []).filter((b) => !b.hidden && enough(plain(b.text)));
export const summaryOf = (doc: Doc) => plain(doc.sections.find((s) => s.kind === 'summary' && !s.hidden)?.text ?? '').trim();
export const fitBody = (doc: Doc, job: ForJob, entries: string[], closed?: (i: Item) => boolean) => ({ job: { title: job.title, company: job.company, text: job.text.slice(0, 6000) }, summary: summaryOf(doc).slice(0, 800), lines: workLines(doc, closed).slice(0, 20).map((l) => ({ ...l, text: l.text.slice(0, 400) })), entries: [...new Set(entries)].slice(0, 10) });
/** The resume as plain words, for a summary of it: what the person did, with the roles and the skills. */
export function wordsOfResume(doc: Doc, closed: (i: Item) => boolean = NONE): string {
  const out: string[] = [];
  for (const s of doc.sections.filter((x) => !x.hidden && [...WORK, 'skills'].includes(x.kind))) {
    out.push(s.title);
    for (const b of s.bullets) if (!b.hidden) out.push(plain(b.text));
    for (const i of s.items.filter((x) => !x.hidden && !closed(x))) { out.push([i.title, i.org, [i.start, i.end].filter(Boolean).join(' to ')].map(plain).filter(Boolean).join(', ')); for (const b of i.bullets) if (!b.hidden) out.push(`- ${plain(b.text)}`); }
  }
  return out.map((l) => l.trim()).filter(Boolean).join('\n').slice(0, 5900);
}
