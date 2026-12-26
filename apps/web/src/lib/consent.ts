// The one question the site asks, and what the answer changes here in the browser.
// The answer is kept under a new name since December 2026, because the question changed: it now also
// covers the journey we keep (services/DATA.md, section 2). An old "no" still means no. An old "yes" was
// a yes to something smaller, so that person is asked again and nothing extra happens until they answer.
const KEY = 'fmw-consent', OLD = 'fmw-analytics'; // 'yes' | 'no'
const VID = 'fmw-vid', FORGET = 'fmw-forget';

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window: asked again next time */ } };

export const choice = (): 'yes' | 'no' | null => {
  const now = read(KEY);
  if (now === 'yes' || now === 'no') return now;
  return read(OLD) === 'no' ? 'no' : null;
};
export function keepChoice(yes: boolean) { write(KEY, yes ? 'yes' : 'no'); write(OLD, null); }

const random = (bytes: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** This browser's id: random, made only after Allow, sent only while the answer is yes. "" otherwise. */
export function visitor(): string {
  if (choice() !== 'yes') return '';
  let id = read(VID) || '';
  if (!/^[A-Za-z0-9_-]{22}$/.test(id)) { id = random(16); write(VID, id); if (read(VID) !== id) return ''; }
  return id;
}
/** The id of this one visit, for the same people only. It goes when the tab closes. */
export function visit(): { id: string; isNew: boolean } {
  try {
    const have = sessionStorage.getItem('fmw-visit-id');
    if (have) return { id: have, isNew: false };
    const id = random(8); sessionStorage.setItem('fmw-visit-id', id);
    return { id, isNew: true };
  } catch { return { id: '', isNew: false }; }
}
/** After No: takes the id out of the browser and answers it, so that its rows can be deleted. */
export function dropVisitor() {
  const id = read(VID);
  if (id) write(FORGET, id); // kept only until the server has said it is done
  write(VID, null);
  try { sessionStorage.removeItem('fmw-visit-id'); } catch { /* nothing there */ }
}
export const toForget = () => read(FORGET);
export const forgotten = () => write(FORGET, null);
