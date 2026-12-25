// Turns a resume file into plain text, in the browser. The file itself never leaves the device: only
// the text the person then checks is sent to the API. Web only for now.
//
// PDF: PDF.js (Mozilla, Apache-2.0). Its two built files are served from our own address
// (`public/vendor/pdfjs/`, copied from the `pdfjs-dist` package by `pnpm vendor:pdf`) and are fetched
// only when a PDF is picked, so the rest of the app does not carry them.
// DOCX: a .docx is a zip with the text in `word/document.xml`. `fflate` opens the zip (a small
// library, loaded only here) and the browser's own XML reader does the rest.
//
// iOS and Android: not built. It needs a document picker (expo-document-picker) and a way to run
// these readers on the phone, or a text-only paste box. Until then `canReadFiles` is false there.
import { Platform } from 'react-native';

export const canReadFiles = Platform.OS === 'web';
export const FILE_TYPES = '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain';
const MAX_BYTES = 10 * 1024 * 1024;

export type ReadFile = { name: string; type: 'pdf' | 'docx' | 'text'; text: string; pages?: number };
export class ReadError extends Error {}

/** Opens the browser's file picker and answers the chosen file, or null when the person backs out. */
export function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = FILE_TYPES;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

const tidy = (text: string) => text.replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

type PdfItem = { str?: string; hasEOL?: boolean; transform?: number[] };
type PdfLib = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: { data: Uint8Array }) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: PdfItem[] }> }> }>; destroy?: () => Promise<void> };
};
let pdfLib: Promise<PdfLib> | null = null;
function loadPdfLib(): Promise<PdfLib> {
  // A plain browser import of a file we serve ourselves. Written this way so the app's bundler leaves it alone.
  const load = new Function('url', 'return import(url)') as (url: string) => Promise<PdfLib>;
  pdfLib ??= load('/vendor/pdfjs/pdf.min.js').then((lib) => { lib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.js'; return lib; });
  pdfLib.catch(() => { pdfLib = null; });
  return pdfLib;
}

async function pdfText(data: Uint8Array) {
  const lib = await loadPdfLib();
  const task = lib.getDocument({ data });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    let out = '', lastY: number | null = null;
    for (const item of items) {
      if (typeof item.str !== 'string') continue;
      const y = item.transform?.[5] ?? null;
      // A new line when the text moves down the page, even if the file does not mark the line end.
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && out && !out.endsWith('\n')) out += '\n';
      out += item.str;
      if (item.hasEOL && out && !out.endsWith('\n')) out += '\n';
      if (y !== null && item.str.trim()) lastY = y;
    }
    pages.push(out);
  }
  const count = doc.numPages;
  // Let go of the file and the reader's worker. If that fails the text is still good.
  try { await task.destroy?.(); } catch { /* nothing to do */ }
  return { text: pages.join('\n\n'), pages: count };
}

async function docxText(data: Uint8Array) {
  const { unzipSync, strFromU8 } = await import('fflate');
  let xml: string;
  try {
    const files = unzipSync(data, { filter: (f) => f.name === 'word/document.xml' });
    if (!files['word/document.xml']) throw new Error('no document');
    xml = strFromU8(files['word/document.xml']);
  } catch { throw new ReadError('That does not look like a Word .docx file. Older .doc files cannot be read: save it as .docx or PDF first.'); }
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const lines: string[] = [];
  for (const p of Array.from(doc.getElementsByTagName('w:p'))) {
    let line = '';
    const walk = (node: Element) => {
      for (const child of Array.from(node.children)) {
        if (child.tagName === 'w:t') line += child.textContent ?? '';
        else if (child.tagName === 'w:tab') line += '\t';
        else if (child.tagName === 'w:br' || child.tagName === 'w:cr') line += '\n';
        else walk(child);
      }
    };
    walk(p);
    const bullet = p.getElementsByTagName('w:numPr').length > 0;
    lines.push(line.trim() ? (bullet ? `- ${line.trim()}` : line) : '');
  }
  return lines.join('\n');
}

/** The text of a PDF, a .docx or a plain text file. Throws `ReadError` with a line the screen can show. */
export async function readFile(file: File): Promise<ReadFile> {
  if (!canReadFiles) throw new ReadError('Reading a file works in the browser for now.');
  if (file.size > MAX_BYTES) throw new ReadError('That file is larger than 10 MB. A resume is usually far smaller: check it is the right file.');
  const lower = file.name.toLowerCase();
  const type = lower.endsWith('.pdf') || file.type === 'application/pdf' ? 'pdf' : lower.endsWith('.docx') ? 'docx' : lower.endsWith('.txt') || file.type.startsWith('text/') ? 'text' : null;
  if (!type) throw new ReadError('We can read PDF, Word (.docx) and plain text files.');
  let text = '', pages: number | undefined;
  try {
    if (type === 'text') text = await file.text();
    else {
      const data = new Uint8Array(await file.arrayBuffer());
      if (type === 'pdf') ({ text, pages } = await pdfText(data));
      else text = await docxText(data);
    }
  } catch (e) {
    if (e instanceof ReadError) throw e;
    throw new ReadError(type === 'pdf' ? 'That PDF could not be read. If it has a password, remove it first; or paste the text instead.' : 'That file could not be read. Paste the text instead.');
  }
  text = tidy(text);
  if (text.length < 40) throw new ReadError(type === 'pdf' ? 'We found almost no text in that PDF. It may be a scan (a picture of a page). Paste the text instead.' : 'We found almost no text in that file. Paste the text instead.');
  return { name: file.name, type, text, pages };
}
