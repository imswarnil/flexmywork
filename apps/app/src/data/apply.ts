// "Your application details" (`GET apply`, `POST apply`), and the resume as a file for a form. A guest has the made-up person's,
// in memory. Only the person ever reads these: they go to no public page, no resume and no connected tool.
import { useMemo } from 'react';

import { sampleDocs, useSource } from '@/components/resume/source';
import { api } from '@/lib/api';
import { useLive } from '@/lib/session';

import { safeName, type Apply, type PacketFile } from './apply-fields';
import { useDocuments } from './documents';
import { resumeApi } from './resume-api';
import { printName, type Doc } from './resume-doc';

export * from './apply-fields';
const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', PDF = 'application/pdf', MOST = 5 * 1024 * 1024;
export type Applying = {
  read(): Promise<Apply | null>;
  save(a: Apply): Promise<Apply>;
  resumes(): Promise<{ id: string; name: string }[]>;
  /** PDF files the person keeps in Documents. */
  pdfs(): Promise<{ id: string; name: string }[]>;
  /** The resume as a Word file, made here in the browser, or a PDF of theirs as it is. */
  file(from: { resumeId: string } | { pdf: { id: string; name: string } }): Promise<PacketFile>;
};
const text64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
async function wordOf(doc: Doc): Promise<PacketFile> {
  const { docxOf } = await import('@/components/resume/docx');
  return { name: safeName(printName(doc), 'docx'), type: WORD, data: text64(docxOf(doc)) };
}

let sample: Apply | null = null;
export function useApplying(): Applying {
  const live = useLive(), source = useSource(), documents = useDocuments();
  return useMemo(() => {
    const docs = () => sampleDocs(source);
    return {
      read: async () => (live ? (await api.get<{ apply: Apply | null }>('/apply')).apply : sample),
      save: async (a) => (live ? (await api.post<{ apply: Apply }>('/apply', a)).apply : (sample = a)),
      resumes: async () => (live ? (await api.get<{ resumes?: { id: string; name: string }[] }>('/resumes')).resumes ?? [] : docs().map(({ id, name }) => ({ id, name }))),
      pdfs: async () => (live ? (await documents.list()).files.filter((f) => f.type === PDF && f.status === 'ready' && f.size <= MOST).map(({ id, name }) => ({ id, name })) : []),
      file: async (from) => {
        if ('pdf' in from) {
          const r = await fetch(await documents.fileUrl(from.pdf.id));
          if (!r.ok) throw new Error('That file could not be read. Pick another one.');
          return { name: safeName(from.pdf.name, 'pdf'), type: PDF, data: text64(new Uint8Array(await r.arrayBuffer())) };
        }
        const doc = live ? (await resumeApi.read(from.resumeId)).doc : docs().find((d) => d.id === from.resumeId);
        if (!doc) throw new Error('That resume is no longer here.');
        return wordOf(doc);
      },
    };
  }, [live, source, documents]);
}
