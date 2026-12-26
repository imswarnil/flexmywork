// Markdown as blocks, and back. The block editor (editor.js) writes with this; nothing here touches the page,
// so the same file is checked by the admin API's tests (services/admin/test/markdown.test.mjs).
//
// The rule that keeps a post safe: a block that was not changed is written back exactly as it came in
// (its own lines are kept in `raw`, the empty lines before it in `gap`). Only a block the person changed is
// written fresh. So Markdown in gives the same Markdown out, also for things the editor has no block for.
//
// Two kinds of writing, each matching what its reader on the server accepts:
//   blog   services/admin/src/blog.mjs (mdPage) and the site's own reader: everything below
//   email  services/api/src/emails/md.mjs: everything below but code, `code` and tables
//
// Blocks that plain Markdown has no word for are written as plain Markdown that still reads well anywhere:
//   a wide picture    ![what it shows](address#wide)
//   a gallery         two or three picture lines in one paragraph
//   a callout         > **Note:** words      (also Tip and Important)
//   a button          [**Words**](address)   alone in its paragraph
//   a link as a card  [Title](address)       alone in its paragraph, *a line under it* says more
//   a table           | a | b | lines, the second one dashes
//   a picture link    [![what it shows](address)](link)
// Blocks with a start and an end, :::word choices ... :::  as services/admin/API.md has them:
//   title  video  cols  card (here called `box`, a `card` is a link)  button with a colour or a side  space  social
// A block that is never closed, or holds another start, stays plain text, as it is for the reader on the server.
const FENCE = /^\s*```(.*)$/, QUOTE = /^>\s?(.*)$/, HR = /^(-{3,}|\*{3,})$/;
const PIC = /^!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)$/, CAPTION = /^\*([^*]+)\*$/;
const CALLOUT = /^\*\*(Note|Tip|Important):\*\*[ \t]*/;
const BUTTON = { blog: /^\[\*\*([^\]*]+)\*\*\]\(((?:https:\/\/|\/(?!\/))[^)\s]*)\)$/, email: /^\[\*\*([^\]*]+)\*\*\]\((https:\/\/[^)\s]+)\)$/ };
const LINKED = /^\[!\[([^\]]*)\]\((https:\/\/[^)\s"'<>]+)\)\]\((https:\/\/[^)\s"'<>]+)\)$/, OPEN = /^:::(title|video|cols|card|button|space|social)((?: +[a-z]+)*)\s*$/, ANYOPEN = /^:::([a-z]+)((?: +[a-z]+)*)\s*$/, SHUT = /^:::\s*$/, LINE = /^\[([^\]]+)\]\((https:\/\/[^)\s"'<>]+)\)$/;
export const COLOURS = { ink: 'Ink', accent: 'Accent', teal: 'Teal', sun: 'Sun', paper: 'Paper', plain: 'Plain' }, ALIGNS = ['left', 'center', 'right'], SPACES = { small: 12, medium: 28, large: 56 };
const CARD = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/;
const TROW = /^\|.*\|$/, TSEP = /^\|(\s*:?-{1,}:?\s*\|)+$/;
const RULES = {
  blog: { heading: /^(#{1,4})\s+(.*)$/, list: /^(\s*)(\d+\.|[-*])\s+(.*)$/, code: true, table: true },
  email: { heading: /^(#{1,3})\s+(.*)$/, list: /^()(\d+\.|[-*])\s+(.*)$/, code: false, table: false },
};
export const TEXT_TYPES = ['p', 'h', 'ul', 'ol', 'quote', 'callout'];
export const TONES = { note: 'Note', tip: 'Tip', important: 'Important' };
const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

// a block with a start and an end: its lines, the words after its name, and where the next part begins
function fenced(lines, i) {
  const m = lines[i].trimEnd().match(OPEN); if (!m) return null;
  for (let j = i + 1; j < lines.length; j++) {
    if (SHUT.test(lines[j].trimEnd())) return { name: m[1], words: m[2].trim().split(/ +/).filter(Boolean), lines: lines.slice(i + 1, j).map((l) => l.trimEnd()), next: j + 1 };
    if (ANYOPEN.test(lines[j].trimEnd())) return null;
  }
  return null;
}
const picOf = (m) => ({ alt: m[1], url: m[2].replace(/#(wide|full)$/, ''), wide: /#wide$/.test(m[2]), full: /#full$/.test(m[2]) });
const trimLines = (l) => { const a = [...l]; while (a.length && !a[0].trim()) a.shift(); while (a.length && !a.at(-1).trim()) a.pop(); return a.join('\n'); };
// the lines inside such a block, as the block's own values. null: not what the block needs, so it stays text
function inner({ name, words, lines }) {
  const t = lines.map((l) => l.trim()).filter(Boolean), one = (from, base) => words.find((w) => (Array.isArray(from) ? from.includes(w) : Object.hasOwn(from, w))) || base;
  if (name === 'title') return t.length ? { type: 'title', big: t[0].replace(/^#{1,4}\s+/, ''), small: t.slice(1).join('\n'), colour: one(COLOURS, 'ink'), align: one(ALIGNS, 'left') } : null;
  if (name === 'space') return { type: 'space', size: one(SPACES, 'medium') };
  if (name === 'card') return { type: 'box', body: trimLines(lines), colour: one(COLOURS, 'plain') };
  if (name === 'cols') { const i = lines.findIndex((l) => /^-{3,}$/.test(l.trim())); return { type: 'cols', left: trimLines(i < 0 ? lines : lines.slice(0, i)), right: trimLines(i < 0 ? [] : lines.slice(i + 1)) }; }
  if (name === 'button') { const m = t.length === 1 && t[0].replace(/^\[\*\*([^\]*]+)\*\*\]/, '[$1]').match(LINE); return m ? { type: 'button', label: m[1], url: m[2], colour: one(COLOURS, 'ink'), align: one(ALIGNS, 'center') } : null; }
  if (name === 'social') { const links = t.map((l) => l.match(LINE)); return links.length && links.every(Boolean) ? { type: 'social', links: links.map((m) => ({ label: m[1], url: m[2] })), align: one(ALIGNS, 'center') } : null; }
  if (name === 'video') { if (!youtube(t[0])) return null; const c = t.slice(1).map((l) => l.match(PIC)).find(Boolean); return { type: 'video', url: t[0], cover: c ? { alt: c[1], url: picOf(c).url } : null, title: t.slice(1).find((l) => !PIC.test(l)) || '' }; }
  return null;
}
/** The id of a YouTube video from any of its usual addresses, or ''. */
export const youtube = (url) => (String(url ?? '').trim().match(/^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|embed\/|shorts\/|live\/)|www\.youtube-nocookie\.com\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/) || [])[1] || '';

/** Markdown to blocks. The list has `tail`: the empty lines after the last block. */
export function parse(md, kind = 'blog') {
  const R = RULES[kind] || RULES.blog, lines = String(md ?? '').replace(/\r\n?/g, '\n').split('\n'), out = [];
  let gap = 0, i = 0;
  const push = (b, to) => { out.push({ ...b, raw: lines.slice(i, to), gap }); gap = 0; i = to; };
  const blockAt = (n) => { const f = fenced(lines, n), b = f && inner(f); return b ? { block: b, next: f.next } : null; };
  const opens = (l, n) => (l.startsWith(':::') && !!blockAt(n)) || !l.trim() || R.heading.test(l) || R.list.test(l) || (R.code && FENCE.test(l)) || QUOTE.test(l) || HR.test(l.trim());
  while (i < lines.length) {
    const line = lines[i].trimEnd();
    let m, j = i + 1;
    if (!line.trim()) { gap++; i++; }
    else if (line.startsWith(':::') && (m = blockAt(i))) push(m.block, m.next);
    else if (R.code && (m = line.match(FENCE))) { while (j < lines.length && !/^\s*```/.test(lines[j])) j++; push({ type: 'code', lang: m[1].trim(), text: lines.slice(i + 1, j).join('\n') }, Math.min(j + 1, lines.length)); }
    else if ((m = line.match(R.heading))) push({ type: 'h', level: m[1].length, text: m[2] }, j);
    else if (HR.test(line.trim())) push({ type: 'hr' }, j);
    else if (QUOTE.test(line)) {
      while (j < lines.length && QUOTE.test(lines[j].trimEnd())) j++;
      const text = lines.slice(i, j).map((l) => l.trimEnd().match(QUOTE)[1]).join('\n'), tone = text.match(CALLOUT);
      push(tone ? { type: 'callout', tone: tone[1].toLowerCase(), text: text.slice(tone[0].length) } : { type: 'quote', text }, j);
    }
    else if ((m = line.match(R.list))) {
      const text = [m[3]];   // a list line may go on, set in, on the next lines
      while (j < lines.length && /^\s{2,}\S/.test(lines[j]) && !opens(lines[j].trimEnd(), j)) text.push(lines[j++].trim());
      push({ type: /\d/.test(m[2]) ? 'ol' : 'ul', indent: m[1], mark: m[2], text: text.join(' ') }, j);
    }
    else {
      while (j < lines.length && !opens(lines[j].trimEnd(), j)) j++;
      const text = lines.slice(i, j).map((l) => l.trim()), last = text[text.length - 1];
      const cap = text.length > 1 && !PIC.test(last) ? last.match(CAPTION) : null, main = cap ? text.slice(0, -1) : text, pics = main.map((l) => l.match(PIC));
      if (pics.every(Boolean) && pics.length === 1) push({ type: 'pic', ...picOf(pics[0]), caption: cap ? cap[1] : '' }, j);
      else if (main.length === 1 && (m = main[0].match(LINKED))) push({ type: 'pic', ...picOf(m), link: m[3], caption: cap ? cap[1] : '' }, j);
      else if (pics.every(Boolean) && pics.length <= 3) push({ type: 'gallery', pics: pics.map((p) => ({ alt: p[1], url: p[2].replace(/#(wide|full)$/, '') })), caption: cap ? cap[1] : '' }, j);
      else if (text.length === 1 && (m = text[0].match(BUTTON[kind] || BUTTON.blog))) push({ type: 'button', label: m[1], url: m[2] }, j);
      else if (main.length === 1 && (m = main[0].match(CARD))) push({ type: 'card', title: m[1], url: m[2], about: cap ? cap[1] : '' }, j);
      else if (R.table && text.length >= 2 && text.every((l) => TROW.test(l)) && TSEP.test(text[1]) && cells(text[0]).length <= 6) { const n = cells(text[0]).length; push({ type: 'table', rows: [text[0], ...text.slice(2)].map((l) => { const c = cells(l).slice(0, n); while (c.length < n) c.push(''); return c; }) }, j); }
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
  if (b.type === 'callout') return (`**${TONES[b.tone] || TONES.note}:** ` + String(b.text ?? '')).split('\n').map((l) => (l ? '> ' + l : '>'));
  const words = (t) => String(t ?? '').replace(/[\[\]\n]/g, ' ').trim(), under = (t) => (String(t ?? '').trim() ? [`*${String(t).replace(/[*\n]/g, ' ').trim()}*`] : []);
  if (b.type === 'pic') { const pic = `![${words(b.alt)}](${b.url}${b.full ? '#full' : b.wide ? '#wide' : ''})`; return [b.link ? `[${pic}](${String(b.link).trim()})` : pic, ...under(b.caption)]; }
  const start = (name, ...choices) => [':::' + name, ...choices.filter(Boolean)].join(' ');   // a choice that is the usual one is left out
  const plain = (t) => String(t ?? '').split('\n').filter((l) => !/^\s*(:::|-{3,}\s*$)/.test(l)).join('\n').replace(/^\n+|\n+$/g, '').split('\n');   // inside a block there is no other block and no parting line
  if (b.type === 'title') return [start('title', b.colour !== 'ink' && b.colour, b.align !== 'left' && b.align), oneLine(b.big).trim() || 'Title', ...String(b.small ?? '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith(':::')), ':::'];
  if (b.type === 'video') return [':::video', String(b.url ?? '').trim(), ...(b.cover?.url ? [`![${words(b.cover.alt)}](${b.cover.url})`] : []), ...(oneLine(b.title).trim() ? [oneLine(b.title).trim()] : []), ':::'];
  if (b.type === 'cols') return [':::cols', ...plain(b.left), '---', ...plain(b.right), ':::'];
  if (b.type === 'box') return [start('card', b.colour !== 'plain' && b.colour), ...plain(b.body), ':::'];
  if (b.type === 'space') return [start('space', b.size !== 'medium' && b.size), ':::'];
  if (b.type === 'social') return [start('social', b.align !== 'center' && b.align), ...(b.links || []).filter((l) => l.url).map((l) => `[${words(l.label) || 'Link'}](${String(l.url).trim()})`), ':::'];
  if (b.type === 'button' && ((b.colour && b.colour !== 'ink') || (b.align && b.align !== 'center'))) return [start('button', b.colour !== 'ink' && b.colour, b.align !== 'center' && b.align), `[${words(b.label) || 'Open'}](${String(b.url ?? '').trim()})`, ':::'];
  if (b.type === 'gallery') return [...(b.pics || []).map((p) => `![${words(p.alt)}](${p.url})`), ...under(b.caption)];
  if (b.type === 'button') return [`[**${words(b.label).replace(/\*/g, '') || 'Open'}**](${String(b.url ?? '').trim()})`];
  if (b.type === 'card') return [`[${words(b.title) || String(b.url ?? '').trim()}](${String(b.url ?? '').trim()})`, ...under(b.about)];
  if (b.type === 'table') { const row = (r) => '| ' + r.map((c) => String(c ?? '').replace(/\n/g, ' ').replace(/\|/g, '\\|').trim() || ' ').join(' | ') + ' |', rows = b.rows || [['']]; return [row(rows[0]), '| ' + rows[0].map(() => '---').join(' | ') + ' |', ...rows.slice(1).map(row)]; }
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
const bare = (md) => String(md ?? '').replace(/^:::.*$/gm, ' ').replace(/^\s*```.*$/gm, ' ').replace(/#(wide|full)\)/g, ')').replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*`_~|-]+/g, ' ');
export const words = (md) => (bare(md).match(/\S+/g) || []).length;
/** Minutes to read, at 220 words a minute, as the site counts it. */
export const minutes = (md) => Math.max(1, Math.round(words(md) / 220));
/** Paragraphs that were wrapped at a line width become one line each, so they read as paragraphs while writing. Means the same. */
export function unwrap(md, kind = 'blog') {
  const blocks = parse(md, kind);
  for (const b of blocks) if (b.type === 'p' && b.raw.length > 1 && !b.raw.some((l) => /( {2}|\\)$/.test(l) || /^\s*\|/.test(l) || /<[a-zA-Z\/!]/.test(l))) { b.text = b.raw.map((l) => l.trim()).join(' '); b.raw = null; }
  return serialize(blocks);
}
