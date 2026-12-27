// Hands PDF.js to the app (src/lib/pdf-lib.ts). A script of its own, so that no page needs to make code from text.
import * as lib from './pdf.min.js';

lib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.js';
globalThis.fmwPdf = lib;
