// The parts of the resume pages that only the web has: the page drawn with real text, the gallery, printing
// and saving a file. `index.tsx` holds what a phone app shows in their place.
export { CanvasEditor } from './editor';
export { stepOf } from './fresh';
export { Home } from './home';
export { Journey } from './journey';
export { PhoneAdd, PhoneLook, PhonePanel, PhonePrint, WholePage } from './phone';
export { PrintLayer, printNow, saveText, saveWord } from './print';
export const HAS_PAGE = true;
