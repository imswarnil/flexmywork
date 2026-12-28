// Words of the page, made into something to write on for as long as they are written, web only. It works on the page inside the
// frame from outside: the page itself knows nothing of it. What a person writes is only ever read and set as text.
import type { Field } from './words';

export const TEXTS: Record<Field, string> = { name: '.ws-hero h1', headline: '.ws-hero .ws-lead', place: '.ws-hero .ws-place', looking: '.ws-hero .ws-open p', about: '.ws-about' };
const MARKS = ['contenteditable', 'role', 'aria-label', 'spellcheck'];
/** The text of what is being written, with the lines a browser may have made of its own. */
function textOf(node: Node): string {
  if (node.nodeType === 3) return node.nodeValue ?? '';
  if (node.nodeName === 'BR') return '\n';
  return [...node.childNodes].map((c, i) => (i && /^(DIV|P)$/.test(c.nodeName) ? '\n' : '') + textOf(c)).join('');
}
type How = { field: Field; label: string; /** What is kept, which the page may show without an email address. */ was: string; /** Where it was pressed. */ at: { x: number; y: number } | null; /** Enter makes a new line. */ lines: boolean; onWrite: (text: string) => void; onKeep: () => void };
/** Answers what puts it back as it was, or null when those words are not on the page. */
export function writeOn(doc: Document, { field, label, was, at, lines, onWrite, onKeep }: How): (() => void) | null {
  const el = doc.querySelector<HTMLElement>(TEXTS[field]);
  if (!el) return null;
  const shown = el.textContent, same = was === shown;
  if (was.trim() && !same) el.textContent = was;
  el.setAttribute('contenteditable', 'plaintext-only');
  if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true');
  el.setAttribute('role', 'textbox'); el.setAttribute('aria-label', label); el.setAttribute('spellcheck', 'true');
  doc.defaultView?.focus();
  el.focus({ preventScroll: true });
  const spot = at && same ? doc.caretRangeFromPoint?.(at.x, at.y) : null, sel = doc.getSelection();
  if (spot && el.contains(spot.startContainer)) { sel?.removeAllRanges(); sel?.addRange(spot); } else { sel?.selectAllChildren(el); sel?.collapseToEnd(); }
  const wrote = () => onWrite(textOf(el));
  const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.isComposing && (!lines || e.metaKey || e.ctrlKey)) { e.preventDefault(); onKeep(); } };
  el.addEventListener('input', wrote); el.addEventListener('keydown', key);
  return () => {
    el.removeEventListener('input', wrote); el.removeEventListener('keydown', key);
    MARKS.forEach((a) => el.removeAttribute(a));
    el.textContent = shown;   // what was kept comes with the page, drawn again
  };
}
