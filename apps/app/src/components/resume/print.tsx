// Getting a resume out: the copy that prints, and the files. The PDF is made by the browser's own Print
// ("Save as PDF"), which keeps the text real and the fonts inside. The file takes the page's title, so
// that is set to the resume's name while it prints.
import { createPortal } from 'react-dom';

import { PAPERS, printName, toText, type Doc } from '@/data/resume-doc';
import { track } from '@/lib/analytics';

import { useInBrowser } from './parts';
import { Sheet, flushEdits, type Measure } from './sheet';

/** The copy of the page that prints. It is always there, off screen, so the browser's own Print works too. */
export function PrintLayer({ doc, onMeasure }: { doc: Doc; onMeasure?: (m: Measure) => void }) {
  const here = useInBrowser();
  if (!here) return null;
  const paper = PAPERS[doc.design.paper];
  return createPortal(
    <div className="rz-print-host" aria-hidden inert>
      <main data-printsheet="">
        <style>{`@media print { @page { size: ${paper.w}mm ${paper.h}mm; margin: 0; } }`}</style>
        <Sheet doc={doc} onMeasure={onMeasure} />
      </main>
    </div>,
    document.body,
  );
}
export function printNow(doc: Doc) {
  if (typeof window === 'undefined') return;
  flushEdits();
  track('resume_printed');
  const was = document.title;
  document.title = printName(doc);
  const back = () => { document.title = was; window.removeEventListener('afterprint', back); };
  window.addEventListener('afterprint', back);
  // One draw later, so the last words typed are on the copy that prints.
  setTimeout(() => window.print(), 60);
}
function save(name: string, data: BlobPart, type: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type }));
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
export const saveText = (doc: Doc) => save(`${printName(doc)}.txt`, toText(doc), 'text/plain;charset=utf-8');
/** Fetched only when asked for. */
export async function saveWord(doc: Doc) {
  const { docxOf } = await import('./docx');
  save(`${printName(doc)}.docx`, docxOf(doc) as BlobPart, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
