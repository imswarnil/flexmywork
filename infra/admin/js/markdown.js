// Markdown as blocks, and back. The block editor (editor.js) writes with this; nothing here touches the page,
// so the same file is checked by the admin API's tests (services/admin/test/markdown.test.mjs).
//
// The rule that keeps a post safe: a block that was not changed is written back exactly as it came in
// (its own lines are kept in `raw`, the empty lines before it in `gap`). Only a block the person changed is
// written fresh. So Markdown in gives the same Markdown out, also for things the editor has no block for.
//
// Two kinds of writing, each matching what its reader on the server accepts:
//   blog   services/admin/src/blog.mjs (mdPage): headings, lists, quotes, pictures, dividers, code, `code`
//   email  services/api/src/emails/md.mjs: headings, lists, pictures. Emails stay simple.
const FENCE = /^\s*```(.*)$/, QUOTE = /^>\s?(.*)$/, HR = /^(-{3,}|\*{3,})$/;
const PIC = /^!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)$/, CAPTION = /^\*([^*]+)\*$/;
const RULES = {
  blog: { heading: /^(#{1,4})\s+(.*)$/, list: /^(\s*)(\d+\.|[-*])\s+(.*)$/, quote: true, divider: true, code: true },
  email: { heading: /^(#{1,3})\s+(.*)$/, list: /^()(\d+\.|[-*])\s+(.*)$/, quote: false, divider: false, code: false },
};
export const TEXT_TYPES = ['p', 'h', 'ul', 'ol', 'quote'];

/** Markdown to blocks. The list has `tail`: the empty lines after the last block. */
export function parse(md, kind = 'blog') {
  const R = RULES[kind] || RULES.blog, lines = String(md ?? '').replace(/\r\n?/g, '\n').split('\n'), out = [];
  let gap = 0, i = 0;
  const push = (b, to) => { out.push({ ...b, raw: lines.slice(i, to), gap }); gap = 0; i = to; };
  const opens = (l) => !l.trim() || R.heading.test(l) || R.list.test(l) || (R.code && FENCE.test(l)) || (R.quote && QUOTE.test(l)) || (R.divider && HR.test(l.trim()));
  while (i < lines.length) {
    const line = lines[i].trimEnd();
    let m, j = i + 1;
    if (!line.trim()) { gap++; i++; }
    else if (R.code && (m = line.match(FENCE))) { while (j < lines.length && !/^\s*```/.test(lines[j])) j++; push({ type: 'code', lang: m[1].trim(), text: lines.slice(i + 1, j).join('\n') }, Math.min(j + 1, lines.length)); }
    else if ((m = line.match(R.heading))) push({ type: 'h', level: m[1].length, text: m[2] }, j);
    else if (R.divider && HR.test(line.trim())) push({ type: 'hr' }, j);
    else if (R.quote && QUOTE.test(line)) { while (j < lines.length && QUOTE.test(lines[j].trimEnd())) j++; push({ type: 'quote', text: lines.slice(i, j).map((l) => l.trimEnd().match(QUOTE)[1]).join('\n') }, j); }
    else if ((m = line.match(R.list))) push({ type: /\d/.test(m[2]) ? 'ol' : 'ul', indent: m[1], mark: m[2], text: m[3] }, j);
    else {
      while (j < lines.length && !opens(lines[j].trimEnd())) j++;
      const text = lines.slice(i, j).map((l) => l.trim()), pic = text.length < 3 && text[0].match(PIC), cap = text.length === 2 ? text[1].match(CAPTION) : null;
      if (pic && (text.length === 1 || cap)) push({ type: 'pic', alt: pic[1], url: pic[2], caption: cap ? cap[1] : '' }, j);
      else push({ type: 'p', text: lines.slice(i, j).map((l) => l.trimEnd()).join('\n') }, j);
    }
  }
  out.tail = gap;
  return out;
}

const oneLine = (t) => String(t ?? '').replace(/\s*\n\s*/g, ' ');
// how a changed block is written
function fresh(b, i, all) {
  if (b.type === 'h') return ['#'.repeat(Math.min(4, Math.max(1, b.level || 2))) + ' ' + oneLine(b.text)];
  if (b.type === 'ul') return [`${b.indent || ''}${/^[-*]$/.test(b.mark || '') ? b.mark : '-'} ${oneLine(b.text)}`];
  if (b.type === 'ol') {
    let n = 1; const prev = all[i - 1];
    if (!b.mark && prev?.type === 'ol') n = (parseInt(prev._n || prev.mark, 10) || 0) + 1;
    b._n = b.mark || n + '.';
    return [`${b.indent || ''}${b._n} ${oneLine(b.text)}`];
  }
  if (b.type === 'quote') return String(b.text ?? '').split('\n').map((l) => (l ? '> ' + l : '>'));
  if (b.type === 'pic') return [`![${String(b.alt ?? '').replace(/[\[\]\n]/g, ' ').trim()}](${b.url})`, ...(String(b.caption ?? '').trim() ? [`*${b.caption.replace(/[*\n]/g, ' ').trim()}*`] : [])];
  if (b.type === 'hr') return ['---'];
  if (b.type === 'code') return ['```' + String(b.lang ?? '').replace(/[`\s]/g, ''), ...String(b.text ?? '').split('\n'), '```'];
  return String(b.text ?? '').split('\n');
}
const isList = (b) => b.type === 'ul' || b.type === 'ol';

/** Blocks to Markdown. A block with `raw` is written as it was; `gap: null` means the usual space before it. */
export function serialize(blocks, tail = blocks.tail || 0) {
  const lines = [];
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1], gap = b.gap ?? (!prev ? 0 : isList(b) && prev.type === b.type ? 0 : 1);
    for (let n = 0; n < gap; n++) lines.push('');
    if (b.raw) { if (b.type === 'ol') b._n = b.mark; lines.push(...b.raw); } else lines.push(...fresh(b, i, blocks));
  });
  for (let n = 0; n < tail; n++) lines.push('');
  return lines.join('\n');
}

// ---- inside a line: bold, italic, links and `code`, as a flat list of runs { text, b, i, code, href } ----
const MARKS = '|(!\\[[^\\]\\n]*\\]\\([^)\\s]+\\))|\\[([^\\]\\n]+)\\]\\(([^)\\s]+)\\)|\\*\\*(?!\\s)([^*\\n]+?)(?<!\\s)\\*\\*|\\*(?!\\s)((?:\\*\\*(?!\\s)[^*\\n]+?(?<!\\s)\\*\\*|[^*\\n])+?)(?<!\\s)\\*';
const INLINE = { blog: '(`[^`\\n]+`)' + MARKS, email: '((?!))' + MARKS };   // an email has no `code`
const LINKS = { blog: /^(https:\/\/|mailto:|\/(?!\/)|#)[^\s)]*$/i, email: /^(https:\/\/|mailto:)[^\s)]*$/i };
export const linkOk = (url, kind = 'blog') => (LINKS[kind] || LINKS.blog).test(String(url || ''));

export function runs(text, kind = 'blog', mark = {}) {
  const out = [], re = new RegExp(INLINE[kind] || INLINE.blog, 'g'), s = String(text ?? '');
  const same = (x, y) => ['b', 'i', 'code', 'href'].every((k) => (x[k] || false) === (y[k] || false));
  const add = (t, extra) => { const r = { text: t, ...mark, ...extra }, last = out[out.length - 1]; if (!t) return; if (last && same(last, r)) last.text += t; else out.push(r); };
  let at = 0, m;
  while ((m = re.exec(s))) {
    add(s.slice(at, m.index)); at = re.lastIndex;
    if (m[1]) add(m[1].slice(1, -1), { code: true });
    else if (m[2]) add(m[2]);   // a picture in the middle of a line stays as it was typed
    else if (m[3]) { if (linkOk(m[4], kind) && !mark.href) out.push(...runs(m[3], kind, { ...mark, href: m[4] })); else add(m[0]); }
    else if (m[5]) out.push(...runs(m[5], kind, { ...mark, b: true }));
    else out.push(...runs(m[6], kind, { ...mark, i: true }));
  }
  add(s.slice(at));
  return out;
}
const WRAP = { href: (s, v) => `[${s}](${v})`, i: (s) => `*${s}*`, b: (s) => `**${s}**`, code: (s) => '`' + s + '`' };
function emit(list, order) {
  if (!order.length) return list.map((r) => r.text).join('');
  const [k, ...rest] = order;
  let out = '';
  for (let i = 0, j; i < list.length; i = j) {
    const v = list[i][k] || false;
    for (j = i; j < list.length && (list[j][k] || false) === v; j++);
    const inner = emit(list.slice(i, j), rest), m = k === 'code' ? ['', '', inner, ''] : inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
    out += v && m[2] ? m[1] + WRAP[k](m[2], v) + m[3] : inner;   // spaces at the edges go outside the marks, or the marks would not count
  }
  return out;
}
/** Runs back to one line of Markdown: a link outside, italic inside it, bold inside that. */
export const inline = (list) => emit(list.filter((r) => r.text), ['href', 'i', 'b', 'code']);

// ---- about the whole text ----
const bare = (md) => String(md ?? '').replace(/^\s*```.*$/gm, ' ').replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*`_~|-]+/g, ' ');
export const words = (md) => (bare(md).match(/\S+/g) || []).length;
/** Minutes to read, at 220 words a minute, as the site counts it. */
export const minutes = (md) => Math.max(1, Math.round(words(md) / 220));
/** Paragraphs that were wrapped at a line width become one line each, so they read as paragraphs while writing. Means the same. */
export function unwrap(md, kind = 'blog') {
  const blocks = parse(md, kind);
  for (const b of blocks) if (b.type === 'p' && b.raw.length > 1 && !b.raw.some((l) => /( {2}|\\)$/.test(l) || /^\s*\|/.test(l) || /<[a-zA-Z\/!]/.test(l))) { b.text = b.raw.map((l) => l.trim()).join(' '); b.raw = null; }
  return serialize(blocks);
}
