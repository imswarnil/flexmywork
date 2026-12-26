// What the person could put on their page: their own companies, projects, skills, entries, certificates
// and PDFs, in one shape for a signed-in person and for a guest. Private entries, and entries of a
// confidential company, are dropped here, so the page never offers one. (The API refuses them too.)
import { useMemo } from 'react';

import { useDocuments, type Listing } from '@/data/documents';
import { publicName, type Company, type Project } from '@/data/live';
import { useWorkData } from '@/data/next';
import type { Profile } from '@/data/repo';
import { isoDay } from '@/data/resume-doc';
import { PROFILE, SITE } from '@/data/sample';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';
import { useWork } from '@/data/work';

export type PartEntry = { id: string; date: string; text: string; kind: string; tags: string[]; skills: string[]; projectId?: string };
export type Parts = {
  live: boolean; profile: Profile; companies: Company[]; projects: Project[]; skills: { id: string; name: string; level?: string }[];
  entries: PartEntry[]; privateCount: number; confidentialCount: number;
  certificates: { id: string; name: string; date: string }[]; /** PDFs that can be the resume to download: the file's id. */ pdfs: { id: string; name: string }[]; filesOn: boolean;
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const newest = (a: Company, b: Company) => b.start.localeCompare(a.start) || a.name.localeCompare(b.name);
const none: Listing = { folders: [], docs: [], files: [], on: false, space: null };

export function useParts(): Parts {
  const { live, companies, projects } = useWorkData();
  const work = useWork();
  const { profile, entries } = useStore();
  const papers = useDocuments();
  const { data } = useLoad(() => papers.list().catch(() => none), live ? 'live' : 'sample');
  return useMemo(() => {
    const shown = live ? projects : projects.filter((p) => p.name !== 'Learning');
    const hidden = new Set(companies.filter((c) => c.confidential).map((c) => c.id)), secret = new Set(projects.filter((p) => p.companyId && hidden.has(p.companyId)).map((p) => p.id));
    const open = entries.filter((e) => !e.sensitive).map((e) => ({ id: e.id, date: isoDay(e.daysAgo), text: e.text, kind: e.kind, tags: e.tags, skills: e.skills ?? [], projectId: live ? e.projectId : e.project ? `p-${slug(e.project)}` : undefined, companyId: e.companyId }));
    const free = open.filter((e) => !(e.projectId && secret.has(e.projectId)) && !(e.companyId && hidden.has(e.companyId)));
    const { docs, files, on } = data ?? none;
    const paper = new Map(docs.flatMap((d) => (d.fileId ? [[d.fileId, d] as const] : [])));
    return {
      live, companies: [...companies].sort(newest), projects: [...shown].sort((a, b) => a.name.localeCompare(b.name)),
      profile: live ? profile : { ...profile, place: profile.place || PROFILE.place, about: profile.about || SITE.about, links: profile.links ?? PROFILE.links },
      skills: live ? work.skills.map((k) => ({ id: k.id, name: k.name, level: k.level })).sort((a, b) => a.name.localeCompare(b.name)) : PROFILE.skills.map((name, i) => ({ id: slug(name), name, level: i < 4 ? 'expert' : i < 8 ? 'advanced' : undefined })),
      entries: free, privateCount: entries.length - open.length, confidentialCount: open.length - free.length,
      certificates: docs.filter((d) => d.kind === 'certificate').map((d) => ({ id: d.id, name: d.name, date: d.date })),
      pdfs: files.filter((f) => f.type === 'application/pdf' && f.status === 'ready').map((f) => ({ id: f.id, name: paper.get(f.id)?.name ?? f.name, first: paper.get(f.id)?.kind === 'resume' })).sort((a, b) => Number(b.first) - Number(a.first)),
      filesOn: on,
    };
  }, [live, companies, projects, work.skills, profile, entries, data]);
}
/** What a company is called here: a confidential one by its description, as on the page. */
export const nameHere = (c: Company) => publicName(c);
