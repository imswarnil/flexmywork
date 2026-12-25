// The parts of the resume editor that only the web has: the page drawn with real text, printing, and
// saving a file. `index.tsx` holds what a phone app shows in their place.
export { CanvasEditor, Preview, PrintLayer, printNow, saveText } from './editor';
export const HAS_PAGE = true;
