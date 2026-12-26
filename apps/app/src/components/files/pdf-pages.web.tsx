// The pages of a PDF, drawn in the page with PDF.js (served from our own address, see lib/read-file).
// The bytes are fetched once from the file's five-minute address and held only while it is open. A page
// is drawn when it comes near the screen, so a long file opens as fast as a short one.
import { useEffect, useRef } from 'react';

import type { PdfProps } from './pdf-pages';

type Page = { getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvas: HTMLCanvasElement; viewport: object }) => { promise: Promise<void>; cancel: () => void } };
type Lib = { GlobalWorkerOptions: { workerSrc: string }; getDocument: (o: object) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<Page> }>; destroy: () => Promise<void> } };
let lib: Promise<Lib> | null = null;
function load(): Promise<Lib> {
  // Written this way so the app's bundler leaves the import alone.
  const get = new Function('url', 'return import(url)') as (url: string) => Promise<Lib>;
  lib ??= get('/vendor/pdfjs/pdf.min.js').then((l) => { l.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.js'; return l; });
  lib.catch(() => { lib = null; });
  return lib;
}

export const canShowPdf = true;
export function PdfPages({ url, name, onReady, onFail }: PdfProps) {
  const box = useRef<HTMLDivElement>(null);
  const say = useRef({ onReady, onFail });
  useEffect(() => { say.current = { onReady, onFail }; });
  useEffect(() => {
    const el = box.current!;
    let gone = false, close = () => {}, watch: IntersectionObserver | undefined;
    (async () => {
      const [pdf, res] = await Promise.all([load(), fetch(url)]);
      if (!res.ok) throw new Error('not there');
      const data = new Uint8Array(await res.arrayBuffer());
      if (gone) return;
      const task = pdf.getDocument({ data });
      close = () => { task.destroy().catch(() => {}); };
      const doc = await task.promise;
      const first = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (gone) return;
      const wide = Math.min(el.clientWidth - 32, 860), sharp = Math.min(window.devicePixelRatio || 1, 2);
      const draw = async (canvas: HTMLCanvasElement, n: number) => {
        const page = await doc.getPage(n);
        if (gone) return;
        const scale = wide / page.getViewport({ scale: 1 }).width, view = page.getViewport({ scale: scale * sharp });
        canvas.width = Math.round(view.width); canvas.height = Math.round(view.height);
        canvas.style.height = `${view.height / sharp}px`;
        await page.render({ canvas, viewport: view }).promise;
        canvas.dataset.drawn = '';
      };
      watch = new IntersectionObserver((seen) => seen.forEach((s) => { if (s.isIntersecting) { watch!.unobserve(s.target); draw(s.target as HTMLCanvasElement, Number((s.target as HTMLElement).dataset.page)).catch(() => {}); } }), { root: el, rootMargin: '600px 0px' });
      for (let n = 1; n <= doc.numPages; n++) {
        const canvas = document.createElement('canvas');
        canvas.dataset.page = String(n);
        canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `${name}, page ${n} of ${doc.numPages}`);
        canvas.style.width = `${wide}px`; canvas.style.height = `${(wide * first.height) / first.width}px`;
        el.append(canvas); watch.observe(canvas);
      }
      say.current.onReady(doc.numPages);
    })().catch((e) => { if (!gone) say.current.onFail(e?.name === 'PasswordException' ? 'This PDF has a password, so it cannot be shown here. Download it to open it.' : 'We could not show this PDF here. Download it to open it.'); });
    return () => { gone = true; watch?.disconnect(); close(); el.replaceChildren(); };
  }, [url, name]);
  return <div ref={box} className="fmw-pages" tabIndex={0} aria-label={name} />;
}
