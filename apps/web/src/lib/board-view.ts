// Draws the optional parts of a roadmap card or a changelog entry (services/DATA.md, section 4): cover,
// status, dates, labels, longer words, a video, pictures. Everything is optional, so an old board looks
// as it did. What the console saved is written with text nodes only, never as HTML; pictures load only
// from our own library and links only to https or to a page here.
import { mediaUrl, videoFigure } from './video';

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = ''): HTMLElementTagNameMap[K] => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const STATUS: Record<string, string> = { idea: 'Idea', planned: 'Planned', building: 'Building', testing: 'Testing' };
const TAGS: Record<string, string> = { new: 'New', improved: 'Improved', fixed: 'Fixed' };

export const day = (v: unknown, long = false): string => {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) return '';
  const d = new Date(`${v}T12:00:00Z`);
  return Number.isNaN(+d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' });
};
export const labels = (v: unknown): HTMLElement[] => (Array.isArray(v) ? v : []).slice(0, 8).map((t) => str(t, 24)).filter(Boolean).map((t) => el('span', TAGS[t] || t, 'pill'));
export function picture(url: unknown, alt = '', cls = ''): HTMLImageElement | null {
  const src = mediaUrl(url);
  if (!src) return null;
  const img = el('img', '', cls); img.src = src; img.alt = alt; img.loading = 'lazy'; img.decoding = 'async';
  return img;
}
/** The line of small facts under a card: status, dates, labels. */
export function facts(card: any): HTMLElement | null {
  const from = day(card.start), due = day(card.due), when = from && due ? `${from} to ${due}` : due ? `Due ${due}` : from ? `From ${from}` : '';
  const all = [STATUS[card.status] ? el('span', STATUS[card.status], `pill is-${card.status}`) : null, when ? el('span', when, 'when') : null, ...labels(card.tags)].filter((n) => n !== null);
  if (!all.length) return null;
  const line = el('div', '', 'facts'); line.append(...all);
  return line;
}

// The few marks people use in a card's longer words. Not a full Markdown reader.
function inline(to: HTMLElement, text: string) {
  let rest = text;
  while (rest) {
    const m = rest.match(/`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/);
    if (!m) { to.append(rest); return; }
    to.append(rest.slice(0, m.index));
    if (m[1]) to.append(el('code', m[1])); else if (m[2]) to.append(el('strong', m[2])); else if (m[3]) to.append(el('em', m[3]));
    else if (/^(https:\/\/|\/(?!\/))/.test(m[5])) { const a = el('a', m[4]); a.href = m[5]; if (m[5][0] !== '/') a.rel = 'noopener noreferrer'; to.append(a); }
    else to.append(m[4]);
    rest = rest.slice(m.index! + m[0].length);
  }
}
export function words(markdown: unknown): HTMLElement[] {
  const out: HTMLElement[] = [];
  let para: string[] = [], list: HTMLElement | null = null;
  const end = () => { if (para.length) { const p = el('p'); inline(p, para.join(' ')); out.push(p); para = []; } list = null; };
  for (const raw of str(markdown, 20000).split('\n')) {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if (!line || line.startsWith(':::')) end();
    else if ((m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/))) { end(); const img = picture(m[2].replace(/#(wide|full)$/, ''), m[1]); if (img) out.push(img); }
    else if ((m = line.match(/^#{1,4}\s+(.*)$/))) { end(); const p = el('p'), b = el('strong'); inline(b, m[1]); p.append(b); out.push(p); }
    else if ((m = line.match(/^([-*]|\d+\.)\s+(.*)$/))) {
      const tag = /\d/.test(m[1]) ? 'ol' : 'ul';
      if (!list || list.tagName.toLowerCase() !== tag) { end(); list = el(tag); out.push(list); }
      const li = el('li'); inline(li, m[2]); list.append(li);
    } else { if (list) end(); para.push(line.replace(/^>\s?/, '')); }
  }
  end();
  return out;
}
/** Longer words and a video, folded away until asked for. */
export function more(card: any): HTMLElement | null {
  const parts = [...words(card.details)], video = videoFigure(card.video, str(card.title, 80), card.cover);
  if (video) parts.push(video);
  if (!parts.length) return null;
  const box = el('details', '', 'more'), head = el('summary', video && parts.length === 1 ? 'Watch' : 'More about it');
  head.dataset.signal = 'card_open';
  box.append(head, ...parts);
  return box;
}
