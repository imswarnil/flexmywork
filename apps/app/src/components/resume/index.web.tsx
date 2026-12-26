// The parts of the resume pages that only the web has: the page drawn with real text, the gallery, printing
// and saving a file. `index.tsx` holds what a phone app shows in their place.
import type { Doc } from '@/data/resume-doc';

import { Thumb } from './parts';

export { CanvasEditor } from './editor';
export { stepOf } from './fresh';
export { Home } from './home';
export { Journey } from './journey';
export { PhonePanel, PhonePrint, WholePage } from './phone';
export { PrintLayer, printNow, saveText, saveWord } from './print';
export const Preview = ({ doc }: { doc: Doc }) => <Thumb doc={doc} />;
export const HAS_PAGE = true;
