// The account's copy of a person's resumes: the resume document routes of the app API
// (`services/app/API.md`, "Resume documents"). The API keeps a document as it is given and names it
// with its own id; `rev` counts its saves, and a save with an old `rev` is turned down (409), which is
// how a resume changed in another tab or on another device is noticed.
import { api } from '@/lib/api';

import type { Doc, Remote } from './resume-doc';

export type ResumeMeta = { id: string; name: string; rev: number; bytes: number; createdAt: string; updatedAt: string };
const link = (m: ResumeMeta) => ({ id: m.id, rev: m.rev });
const name = (doc: Doc) => doc.name.trim() || 'Resume';

export const resumeApi: Remote = {
  list: async () => ((await api.get<{ resumes?: ResumeMeta[] }>('/resumes')).resumes ?? []).map(link),
  read: async (id) => { const r = (await api.get<{ resume: ResumeMeta & { doc: Doc } }>(`/resume-doc?id=${encodeURIComponent(id)}`)).resume; return { ...link(r), doc: r.doc }; },
  make: async (doc) => link((await api.post<{ resume: ResumeMeta }>('/resume-doc', { doc, name: name(doc) })).resume),
  save: async (id, rev, doc) => link((await api.post<{ resume: ResumeMeta }>('/resume-doc', { id, rev, doc, name: name(doc) })).resume),
  remove: async (id) => { await api.post('/resume-doc-remove', { id }); },
};
