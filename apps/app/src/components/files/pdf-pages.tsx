// The pages of a PDF. The browser draws them (pdf-pages.web.tsx); phones do not yet, and offer the
// download instead.
export type PdfProps = { url: string; name: string; onReady: (pages: number) => void; onFail: (line: string) => void };
export const canShowPdf = false;
export function PdfPages(_props: PdfProps) { return null; }
