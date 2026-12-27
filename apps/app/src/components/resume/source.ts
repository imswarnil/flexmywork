// What we know about the person, in one shape, wherever it comes from: the sample data (the sample
// and preview builds, and a guest) or the signed-in person's saved profile, companies, projects,
// skills and log. The resume editor and the Website page both read the person through this.
// Private entries are dropped here, so nothing further on can show one.
import { useMemo } from 'react';

import { slug } from '@/components/ui';
import { resultLine } from '../../../../../services/app/src/results.mjs';
import { publicName } from '@/data/live';
import { bullet, designFor, isoDay, item, newId, section, toYm, type Doc, type Sec, type Source, type SrcEntry } from '@/data/resume-doc';
import { PROFILE, PROJECT_INFO, RESUME, SITE, WORK, type Entry } from '@/data/sample';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useLive } from '@/lib/session';

const open = (entries: Entry[], projectId: (e: Entry) => string | undefined): SrcEntry[] =>
  entries.filter((e) => !e.sensitive).map((e) => ({ id: e.id, date: e.span ? '' : isoDay(e.daysAgo), text: e.text, kind: e.kind, projectId: projectId(e), companyId: e.companyId, tags: e.tags, skills: e.skills ?? [] }));

export function useSource(): Source {
  const live = useLive();
  const { profile, entries } = useStore();
  const work = useWork();
  return useMemo<Source>(() => {
    const privateCount = entries.filter((e) => e.sensitive).length;
    if (live) {
      return {
        name: profile.name, headline: profile.headline, place: profile.place ?? '', about: profile.about ?? '', links: profile.links ?? [],
        companies: work.companies.map((c) => ({ id: c.id, name: publicName(c), role: c.role, start: c.start, end: c.end, place: c.place, industry: c.industry, confidential: c.confidential, ...(!c.confidential && { website: c.website, icon: c.icon }) })),
        // The richer fields are read when the API has them. Pictures are left out: a resume prints none.
        projects: work.projects.map((p) => ({ id: p.id, name: p.name, companyId: p.companyId || undefined, about: p.about, links: p.links, tech: p.tech, role: p.role, start: p.start, end: p.end, summary: p.summary, highlights: [...(p.highlights ?? []), ...(p.outcome?.trim() ? [p.outcome.trim()] : []), ...(p.results ?? []).map(resultLine)] })),
        education: profile.education ?? [], languages: profile.languages ?? [], certificates: profile.certificates ?? [],
        skills: work.skills.filter((s) => s.level || !s.wantToLearn).map((s) => s.name),
        skillRows: work.skills.filter((s) => s.level || !s.wantToLearn).map((s) => ({ id: s.id, name: s.name, level: s.level })),
        entries: open(entries, (e) => e.projectId), privateCount,
      };
    }
    const companies = WORK.filter((w) => w.role).map((w) => {
      const [start, end = ''] = w.years.split(' to ');
      return { id: slug(w.name), name: w.confidential ? w.alias : w.name, role: w.role, start: toYm(start), end: toYm(end), place: w.place, industry: w.industry, confidential: w.confidential };
    });
    return {
      name: profile.name, headline: profile.headline, place: profile.place ?? PROFILE.place, about: profile.about || SITE.about, links: profile.links ?? PROFILE.links,
      companies,
      projects: PROJECT_INFO.filter((p) => p.name !== 'Learning').map((p) => ({ id: slug(p.name), name: p.name, companyId: p.type === 'Side project' ? undefined : slug(p.company), about: p.what, links: p.links.filter((l) => l.includes('.')), tech: p.tech })),
      skills: PROFILE.skills,
      education: profile.education ?? [], languages: profile.languages ?? [], certificates: profile.certificates ?? [],
      skillRows: PROFILE.skills.map((name) => ({ id: slug(name), name })),
      entries: open(entries, (e) => (e.project ? slug(e.project) : undefined)), privateCount,
    };
  }, [live, profile, entries, work.companies, work.projects, work.skills]);
}

/** The sample person's resume, as the editor's document. Lines that came from a log entry keep the day of that entry. */
export function sampleDocs(source: Pick<Source, 'entries'>): Doc[] {
  const day = (id?: string) => { const e = id ? source.entries.find((x) => x.id === id) : undefined; return e ? { id: e.id, date: e.date } : undefined; };
  const line = (l: { text: string; from?: string }) => bullet(l.text, day(l.from));
  const sections: Sec[] = RESUME.sections.map((s) => {
    const kind = s.type === 'Summary' ? 'summary' : s.type === 'Experience' ? 'experience' : s.type === 'Projects' ? 'projects' : s.type === 'Skills' ? 'skills' : s.type === 'Education' ? 'education' : s.type === 'Certifications' ? 'certificates' : s.type === 'Achievements' ? 'achievements' : 'custom';
    const isSide = kind === 'projects' && /side/i.test(s.title);
    const sec = section(isSide ? 'side' : kind, s.title);
    if (kind === 'achievements') sec.variant = 'lines';
    sec.id = s.id;
    sec.text = s.text;
    sec.bullets = s.lines.map(line);
    sec.items = s.items.map((it) => item({
      id: it.id, title: it.title, org: it.org, place: it.place, start: toYm(it.start), end: toYm(it.end), bullets: it.lines.map(line),
      ref: kind === 'experience' ? { kind: 'company', id: slug(it.org) } : kind === 'projects' ? { kind: 'project', id: slug(it.title) } : undefined,
    }));
    if (kind === 'custom' || kind === 'achievements') sec.column = 'side';
    return sec;
  });
  const general: Doc = { id: newId('r'), name: 'General resume', updatedAt: Date.now(), design: designFor('bifolium'), v: 3, header: { name: RESUME.name, title: RESUME.title, contact: RESUME.contact.map((c) => bullet(c.text)) }, sections };
  return [general];
}
