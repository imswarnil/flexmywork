// Between the text we keep (**bold**, *italic*, [words](link)) and what the browser edits. Only bold,
// italic, links and line ends go through; anything else pasted or typed is dropped.
import { runs, safeUrl } from '@/data/resume-doc';

export const tidy = (text: string, multiline?: boolean) => (multiline ? text.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : text.replace(/\s+/g, ' ').trim());
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Our text as what the browser edits: only b, i, a and br. */
export const toHtml = (text: string) => runs(text).map((r) => {
  let h = esc(r.t).replace(/\n/g, '<br>');
  if (r.b) h = `<b>${h}</b>`;
  if (r.i) h = `<i>${h}</i>`;
  return r.href ? `<a href="${esc(r.href)}">${h}</a>` : h;
}).join('');
/** What the browser holds, back as our text. Anything but bold, italic, links and line ends is dropped. */
export function fromDom(root: Node): string {
  type R = { t: string; b: boolean; i: boolean; href: string };
  const out: R[] = [];
  const walk = (n: Node, b: boolean, i: boolean, href: string) => {
    if (n.nodeType === 3) { out.push({ t: n.textContent ?? '', b, i, href }); return; }
    if (!(n instanceof HTMLElement)) return;
    const tag = n.tagName;
    if (tag === 'BR') { out.push({ t: '\n', b: false, i: false, href: '' }); return; }
    if ((tag === 'DIV' || tag === 'P') && out.length) out.push({ t: '\n', b: false, i: false, href: '' });
    const weight = n.style.fontWeight;
    const nb = (b || tag === 'B' || tag === 'STRONG' || weight === 'bold' || Number(weight) >= 600) && weight !== 'normal';
    const ni = i || tag === 'I' || tag === 'EM' || n.style.fontStyle === 'italic';
    const nh = tag === 'A' ? safeUrl(n.getAttribute('href') ?? '') : href;
    n.childNodes.forEach((c) => walk(c, nb, ni, nh));
  };
  root.childNodes.forEach((c) => walk(c, false, false, ''));
  const merged: R[] = [];
  for (const r of out) { const last = merged[merged.length - 1]; if (last && last.b === r.b && last.i === r.i && last.href === r.href) last.t += r.t; else if (r.t) merged.push({ ...r }); }
  return merged.map((r) => {
    if (!r.b && !r.i && !r.href) return r.t;
    // Spaces at the ends stand outside the marks, so the marks always hug a word.
    const lead = /^\s*/.exec(r.t)?.[0] ?? '', trail = r.t.trim() ? /\s*$/.exec(r.t)?.[0] ?? '' : '';
    const core = r.t.trim().replace(/[*[\]]/g, '');
    if (!core) return r.t;
    const marked = r.b && r.i ? `***${core}***` : r.b ? `**${core}**` : r.i ? `*${core}*` : core;
    return `${lead}${r.href ? `[${marked}](${r.href})` : marked}${trail}`;
  }).join('');
}

const only = (f: DocumentFragment) => { const d = document.createElement('div'); d.append(f); return fromDom(d); };
/** The words before and after the cursor (what is selected is dropped), with their marks. */
export function around(el: HTMLElement): { before: string; after: string; at: number } | null {
  const s = window.getSelection();
  if (!s?.rangeCount || !el.contains(s.anchorNode)) return null;
  const r = s.getRangeAt(0), a = document.createRange(), b = document.createRange();
  a.selectNodeContents(el); a.setEnd(r.startContainer, r.startOffset);
  b.selectNodeContents(el); b.setStart(r.endContainer, r.endOffset);
  return { before: only(a.cloneContents()), after: only(b.cloneContents()), at: a.toString().length };
}
/** Puts the cursor `at` letters into a box, or at its end. */
export function caret(el: HTMLElement, at: number | 'end') {
  el.focus({ preventScroll: true });
  const s = window.getSelection(), r = document.createRange();
  r.selectNodeContents(el); r.collapse(false);
  if (at !== 'end') {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = at;
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { const len = n.textContent?.length ?? 0; if (left <= len) { r.setStart(n, left); r.collapse(true); break; } left -= len; }
  }
  s?.removeAllRanges(); s?.addRange(r);
}
/** Whether the cursor stands on the first or the last drawn line of its box. */
export function edge(el: HTMLElement): { first: boolean; last: boolean } {
  const s = window.getSelection(), box = el.getBoundingClientRect();
  if (!s?.rangeCount) return { first: true, last: true };
  const at = s.getRangeAt(0).getClientRects()[0] ?? box, h = Math.max(8, at.height);
  return { first: at.top - box.top < h * 0.8, last: box.bottom - at.bottom < h * 0.8 };
}
/** Lines of a pasted text, without the marks and numbers a list has. */
export const pastedLines = (text: string) => text.replace(/\r/g, '').split('\n').map((l) => l.replace(/^\s*(?:[•●▪◦‣·*–—-]|\d{1,2}[.)])\s+/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
