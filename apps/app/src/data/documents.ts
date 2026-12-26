// The Documents page's data: folders, documents and the files kept with them (services/app/API.md,
// "Documents" and "Files"). `live` is a signed-in person's own; `sample` is made up, kept in this tab's
// memory, and sends nothing: a file a guest adds never leaves the browser. A file's address lasts five
// minutes, is asked for each time one is opened, and is never kept.
import { track } from '@/lib/analytics';
import { api, ApiError } from '@/lib/api';
import { useLive } from '@/lib/session';

import type { Doc as BaseDoc, Folder } from './more';
import { typeOf, type FileRow, type Files } from './next';

export type { Folder };
export type Doc = BaseDoc & { /** The day it runs out, like 2027-04-30, or ''. */ expires: string };
export type DocDraft = Partial<Omit<Doc, 'createdAt' | 'updatedAt'>>;
export type Space = { used: number; max: number };
export type Listing = { folders: Folder[]; docs: Doc[]; files: FileRow[]; /** False when files are not switched on. */ on: boolean; space: Space | null };
export type SendOptions = { onProgress?: (part: number) => void; signal?: AbortSignal };

export interface Documents {
  list(): Promise<Listing>;
  saveFolder(f: { id?: string; name?: string; parentId?: string }): Promise<Folder>;
  /** No document is deleted: what is inside moves up to where the folder was. */
  removeFolder(id: string): Promise<void>;
  saveDoc(d: DocDraft): Promise<Doc>;
  /** The document and the file kept with it, for good. */
  removeDoc(d: Doc): Promise<void>;
  upload(blob: Blob, name: string, how?: SendOptions): Promise<FileRow>;
  fileUrl(id: string): Promise<string>;
  removeFile(id: string): Promise<void>;
}

/** What a stopped upload throws. */
export class Stopped extends Error { constructor() { super('Stopped.'); this.name = 'Stopped'; } }

const given = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const whole = (d: Partial<Doc> & { id: string }): Doc => ({ ...d, id: d.id, name: d.name ?? '', kind: d.kind ?? 'other', note: d.note ?? '', link: d.link ?? '', tags: d.tags ?? [], date: d.date ?? '', expires: d.expires ?? '', createdAt: d.createdAt ?? '', updatedAt: d.updatedAt ?? '' });

/** Sends the bytes to the address storage gave us, with the headers it was signed for. Can be stopped. */
function put(url: string, headers: Record<string, string>, blob: Blob, { onProgress, signal }: SendOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof XMLHttpRequest === 'undefined') { reject(new ApiError('Sending files works in the browser for now.')); return; }
    const xhr = new XMLHttpRequest();
    const failed = () => reject(new ApiError('The upload did not finish. Check your connection and try again.'));
    const stop = () => xhr.abort();
    xhr.open('PUT', url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError('Storage did not take that file. Try again.', xhr.status)));
    xhr.onerror = failed; xhr.ontimeout = failed;
    xhr.onabort = () => reject(new Stopped());
    xhr.onloadend = () => signal?.removeEventListener('abort', stop);
    signal?.addEventListener('abort', stop);
    xhr.send(blob);
  });
}

const live: Documents = {
  list: async () => {
    const [out, kept] = await Promise.all([api.get<{ folders?: Folder[]; docs?: Doc[] }>('/docs'), api.get<Partial<Files>>('/files?kind=document').catch(() => null)]);
    return { folders: out.folders ?? [], docs: (out.docs ?? []).map(whole), files: kept?.files ?? [], on: kept?.on !== false, space: kept?.used && kept.max ? { used: kept.used.bytes, max: kept.max.bytes } : null };
  },
  saveFolder: async (f) => (await api.post<{ folder: Folder }>('/folder', given(f))).folder,
  removeFolder: async (id) => { await api.post('/folder-remove', { id }); },
  saveDoc: async (d) => whole((await api.post<{ doc: Doc }>('/doc', given(d))).doc),
  removeDoc: async (d) => { await api.post('/doc-remove', { id: d.id }); },
  upload: async (blob, name, how = {}) => {
    const type = typeOf({ type: blob.type, name });
    if (how.signal?.aborted) throw new Stopped();
    const start = await api.post<{ file: FileRow; upload: { url: string; headers?: Record<string, string> } }>('/file-start', { kind: 'document', name: name.slice(-120), type, size: blob.size });
    try {
      if (how.signal?.aborted) throw new Stopped();
      await put(start.upload.url, start.upload.headers ?? { 'content-type': type }, blob, how);
      if (how.signal?.aborted) throw new Stopped();
      const done = await api.post<{ file: FileRow }>('/file-done', { id: start.file.id });
      track('file_uploaded', { kind: 'document' });
      return done.file;
    } catch (e) { api.post('/file-remove', { id: start.file.id }).catch(() => {}); throw e; }
  },
  fileUrl: async (id) => (await api.get<{ url: string }>(`/file?id=${encodeURIComponent(id)}`)).url,
  removeFile: async (id) => { await api.post('/file-remove', { id }); track('file_removed'); },
};

// The made-up documents and their files are only loaded by someone who sees them.
let made: Promise<Documents> | null = null;
const sampleStore = () => (made ??= import('./sample-documents').then((m) => m.makeSample()));
const sample: Documents = {
  list: async () => (await sampleStore()).list(),
  saveFolder: async (f) => (await sampleStore()).saveFolder(f),
  removeFolder: async (id) => (await sampleStore()).removeFolder(id),
  saveDoc: async (d) => (await sampleStore()).saveDoc(d),
  removeDoc: async (d) => (await sampleStore()).removeDoc(d),
  upload: async (blob, name, how) => (await sampleStore()).upload(blob, name, how),
  fileUrl: async (id) => (await sampleStore()).fileUrl(id),
  removeFile: async (id) => (await sampleStore()).removeFile(id),
};

export const useDocuments = (): Documents => (useLive() ? live : sample);
