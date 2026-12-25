// A small Markdown reader for previews: headings, bold, italic, links, images, lists and quotes.
// Everything is escaped first, so what is typed can never become markup of its own.
import { esc } from './state';

const safe = (url: string) => (/^(https?:\/\/|\/|#|mailto:)/i.test(url) ? url : '#');
const inline = (s: string) => esc(s)
  .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => `<span class="ph-img">Image: ${alt || src}</span>`)
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => `<a href="${safe(url)}" rel="noopener">${text}</a>`)
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');

export function md(text: string): string {
  const out: string[] = [];
  let list = '', para: string[] = [], quote: string[] = [];
  const flush = () => {
    if (para.length) { out.push(`<p>${para.map(inline).join(' ')}</p>`); para = []; }
    if (quote.length) { out.push(`<blockquote>${quote.map(inline).join('<br>')}</blockquote>`); quote = []; }
    if (list) { out.push(`</${list}>`); list = ''; }
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    let m: RegExpMatchArray | null;
    if (!line.trim()) flush();
    else if ((m = line.match(/^(#{1,3})\s+(.*)$/))) { flush(); const h = m[1].length + 1; out.push(`<h${h}>${inline(m[2])}</h${h}>`); }
    else if ((m = line.match(/^>\s?(.*)$/))) { if (para.length || list) flush(); quote.push(m[1]); }
    else if ((m = line.match(/^(\d+\.|[-*])\s+(.*)$/))) {
      const kind = /\d/.test(m[1]) ? 'ol' : 'ul';
      if (para.length || quote.length || (list && list !== kind)) flush();
      if (!list) { list = kind; out.push(`<${kind}>`); }
      out.push(`<li>${inline(m[2])}</li>`);
    } else { if (list || quote.length) flush(); para.push(line); }
  }
  flush();
  return out.join('');
}
export const words = (text: string) => (text.trim().match(/\S+/g) ?? []).length;
