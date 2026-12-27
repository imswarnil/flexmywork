// PDF.js, served from our own address and fetched only when a PDF is opened. It is brought in by a small script tag,
// which the app's bundler leaves alone, and which works on a page whose content policy allows no code made from text.
let coming: Promise<unknown> | null = null;

export function pdfLib<Lib>(): Promise<Lib> {
  coming ??= new Promise((ok, no) => {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = '/vendor/pdfjs/load.js';
    script.onload = () => { const lib = (globalThis as { fmwPdf?: unknown }).fmwPdf; if (lib) ok(lib); else script.onerror?.(''); };
    script.onerror = () => { script.remove(); coming = null; no(new Error('no reader')); };   // the next try asks again
    document.head.appendChild(script);
  });
  return coming as Promise<Lib>;
}
