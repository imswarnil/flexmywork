// The entries of the log that belong to one job or project on a resume.
import { entriesFor, plain, usedEntries, type Doc, type Item, type Source, type SrcEntry } from '@/data/resume-doc';

const same = (a: string, b: string) => !!a.trim() && plain(a).trim().toLowerCase() === b.trim().toLowerCase();
/** By what the job was made from, or by the name typed on it. */
export function relatedTo(it: Item, source: Source): SrcEntry[] {
  const company = source.companies.find((c) => same(it.org, c.name) && (!it.title || same(it.title, c.role))) ?? source.companies.find((c) => same(it.org, c.name)), project = source.projects.find((p) => same(it.title, p.name));
  return entriesFor(source, it.ref ?? (company ? { kind: 'company', id: company.id } : project ? { kind: 'project', id: project.id } : undefined));
}
/** Those not on the page yet. */
export const freshFor = (doc: Doc, it: Item, source: Source) => { const used = usedEntries(doc), said = new Set(it.bullets.map((b) => plain(b.text).trim())); return relatedTo(it, source).filter((e) => !used.has(e.id) && !said.has(e.text.trim())); };
/** The job on the page an entry belongs under, or the first job there is. */
export function homeFor(doc: Doc, entryId: string, source: Source): { sec: string; item: string } | null {
  const all = doc.sections.filter((s) => !s.hidden && ['experience', 'projects', 'side', 'volunteering', 'opensource'].includes(s.kind)).flatMap((s) => s.items.filter((i) => !i.hidden).map((i) => ({ s, i })));
  const at = all.find(({ i }) => relatedTo(i, source).some((e) => e.id === entryId)) ?? all.find(({ s }) => s.kind === 'experience');
  return at ? { sec: at.s.id, item: at.i.id } : null;
}
