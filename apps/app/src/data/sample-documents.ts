// The made-up person's documents, for the sample build and a guest. Everyone and everything here is
// invented, and so are the files: each one is drawn in the browser the moment it is opened. Nothing is
// sent anywhere, and all of it is gone when the page is reloaded.
import { Stopped, type Doc, type Documents, type Folder } from './documents';
import type { DocKind } from './more';
import { typeOf, type FileRow } from './next';
import { FILES, FOLDERS, PERSON, WORK } from './sample';

const DAY = 86400000, MB = 1024 * 1024;
const timeOf = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString();
const dayOf = (daysAgo: number) => timeOf(daysAgo).slice(0, 10);
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const TYPE: Record<string, string> = { PDF: 'application/pdf', Image: 'image/png', Word: DOCX };
const END: Record<string, string> = { PDF: 'pdf', Image: 'png', Word: 'docx' };
const KIND: Record<string, DocKind> = { 'Offers and contracts': 'offer', Payslips: 'payslip', Certificates: 'certificate', Identity: 'id', Resumes: 'resume' };
const kindOf = (name: string, folder: string): DocKind => (/contract/i.test(name) ? 'contract' : /relieving/i.test(name) ? 'letter' : KIND[folder] ?? 'other');

const LINES = [`This page belongs to ${PERSON.name}, who is made up.`, 'We drew it so you can see how a document opens here.', '', 'Your own files stay in your private space. Nobody else can open them,', 'and each time you open one we make an address that works for five minutes.'];

/** A small PDF, written by hand: a title and a few lines on each page. */
function pdfOf(title: string, pages: number): Blob {
  const text = (s: string) => s.replace(/[^\x20-\x7e]/g, '').replace(/[\\()]/g, (c) => `\\${c}`);
  const parts: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${Array.from({ length: pages }, (_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${pages} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (let i = 0; i < pages; i++) {
    const body = `1 0.353 0.122 rg 64 760 44 10 re f 0.08 0.086 0.1 rg BT /F1 22 Tf 64 716 Td (${text(title)}) Tj /F1 12 Tf 0 -36 Td ${LINES.map((l) => `(${text(l)}) Tj 0 -20 Td`).join(' ')} 0 -520 Td (Page ${i + 1} of ${pages}) Tj ET`;
    parts.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = parts.map((p, i) => { const n = out.length; out += `${i + 1} 0 obj\n${p}\nendobj\n`; return n; });
  const start = out.length;
  out += `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${parts.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return new Blob([out], { type: TYPE.PDF });
}
async function pictureOf(title: string): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 800;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e9e5da'; g.fillRect(0, 0, 1200, 800);
  g.fillStyle = '#fffdf8'; g.fillRect(90, 80, 1020, 640);
  g.fillStyle = '#14161a'; g.fillRect(90, 80, 1020, 90);
  g.fillStyle = '#ff5a1f'; g.fillRect(140, 230, 230, 290);
  g.fillStyle = '#fffdf8'; g.beginPath(); g.arc(255, 335, 58, 0, 7); g.fill(); g.beginPath(); g.arc(255, 520, 100, Math.PI, 0); g.fill();
  g.fillStyle = '#14161a'; g.font = '600 38px sans-serif'; g.fillText(title.slice(0, 40), 420, 280);
  g.font = '26px sans-serif'; g.fillText(PERSON.name, 420, 335); g.fillStyle = '#5d616b'; g.fillText('Made up. Not a real document.', 420, 380);
  g.fillStyle = '#dedad0'; for (let i = 0; i < 4; i++) g.fillRect(420, 430 + i * 44, 600 - i * 90, 18);
  return new Promise((resolve) => c.toBlob((b) => resolve(b!), 'image/png'));
}
async function wordOf(title: string): Promise<Blob> {
  const { zipSync, strToU8 } = await import('fflate');
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const data = zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${[title, ...LINES].map((l) => `<w:p><w:r><w:t>${esc(l)}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`),
  });
  return new Blob([data as BlobPart], { type: DOCX });
}

export function makeSample(): Documents {
  let n = 0;
  const id = (p: string) => `${p}${Date.now().toString(36)}${++n}`;
  let folders: Folder[] = [...FOLDERS.map((name, i) => ({ id: `f${i}`, name })), { id: 'f-year', name: 'This year', parentId: `f${FOLDERS.indexOf('Payslips')}` }];
  const company = (name: string) => { const i = WORK.filter((w) => w.role).findIndex((w) => name.includes(w.name)); return i < 0 ? undefined : `c${i}`; };
  const file = new Map<string, { row: FileRow; make: () => Blob | Promise<Blob>; url?: string }>();
  let docs: Doc[] = FILES.map((f, i) => {
    const type = TYPE[f.type] ?? TYPE.PDF, at = timeOf(f.daysAgo), kind = kindOf(f.name, f.folder);
    const row: FileRow = { id: `s-doc-${i}`, kind: 'document', name: `${f.name}.${END[f.type] ?? 'pdf'}`, type, size: f.kb * 1024, status: 'ready', createdAt: at };
    file.set(row.id, { row, make: () => (type === DOCX ? wordOf(f.name) : type === TYPE.PDF ? pdfOf(f.name, kind === 'contract' ? 4 : 1) : pictureOf(f.name)) });
    return { id: `d${i}`, name: f.name, folderId: f.folder === 'Payslips' ? 'f-year' : `f${FOLDERS.indexOf(f.folder)}`, kind, note: kind === 'id' ? 'The paper copy is in the blue folder at home.' : '', link: '', tags: kind === 'id' ? ['travel'] : [], companyId: company(f.name), date: dayOf(f.daysAgo), expires: kind === 'id' ? dayOf(-58) : '', fileId: row.id, createdAt: at, updatedAt: at };
  });
  docs.push({ id: 'd-link', name: 'Reference letter, shared drive', kind: 'letter', note: '', link: 'https://files.example.com/reference-letter', tags: [], date: '', expires: '', createdAt: timeOf(9), updatedAt: timeOf(9) });
  const drop = (fid?: string) => { const f = fid ? file.get(fid) : undefined; if (f?.url) URL.revokeObjectURL(f.url); if (fid) file.delete(fid); };
  return {
    list: async () => { const files = [...file.values()].map((f) => f.row); return { folders, docs, files, on: true, space: { used: files.reduce((a, f) => a + f.size, 0), max: 200 * MB } }; },
    saveFolder: async (f) => {
      if (f.id) { folders = folders.map((x) => (x.id === f.id ? { ...x, name: f.name ?? x.name, parentId: f.parentId === undefined ? x.parentId : f.parentId || undefined } : x)); return folders.find((x) => x.id === f.id)!; }
      const one: Folder = { id: id('f-'), name: f.name ?? 'New folder', parentId: f.parentId || undefined };
      folders = [...folders, one];
      return one;
    },
    removeFolder: async (fid) => {
      const up = folders.find((f) => f.id === fid)?.parentId;
      folders = folders.filter((f) => f.id !== fid).map((f) => (f.parentId === fid ? { ...f, parentId: up } : f));
      docs = docs.map((d) => (d.folderId === fid ? { ...d, folderId: up } : d));
    },
    saveDoc: async (d) => {
      const now = new Date().toISOString();
      const old = docs.find((x) => x.id === d.id);
      const base: Doc = old ?? { id: id('d-'), name: 'Untitled', kind: 'other', note: '', link: '', tags: [], date: '', expires: '', createdAt: now, updatedAt: now };
      const sent = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
      const one: Doc = { ...base, ...sent, id: base.id, updatedAt: now };
      for (const k of ['folderId', 'companyId', 'fileId'] as const) one[k] = one[k] || undefined;
      docs = old ? docs.map((x) => (x.id === one.id ? one : x)) : [one, ...docs];
      return one;
    },
    removeDoc: async (d) => { docs = docs.filter((x) => x.id !== d.id); drop(d.fileId); },
    upload: async (blob, name, { onProgress, signal } = {}) => {
      for (const part of [0.2, 0.5, 0.8, 1]) { await new Promise((r) => setTimeout(r, 90)); if (signal?.aborted) throw new Stopped(); onProgress?.(part); }
      const row: FileRow = { id: id('s-file-'), kind: 'document', name, type: typeOf({ type: blob.type, name }), size: blob.size, status: 'ready', createdAt: new Date().toISOString() };
      file.set(row.id, { row, make: () => blob });
      return row;
    },
    fileUrl: async (fid) => {
      const f = file.get(fid);
      if (!f) throw new Error('That file is no longer here.');
      return (f.url ??= URL.createObjectURL(await f.make()));
    },
    removeFile: async (fid) => drop(fid),
  };
}
