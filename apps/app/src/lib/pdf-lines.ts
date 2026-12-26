// Puts the pieces of text of one PDF page back into lines, the way a person would read them. A PDF only
// says "these letters stand here", often one word at a time and in any order. Pieces on one baseline are
// one line; a wide gap in it is kept as spaces (a date at the right edge). When the page really has two
// columns, each column is read on its own, top to bottom, the one with the largest words (the name) first,
// and a column that goes on over the page is read on before the one beside it. Headings that stand in the
// margin beside their text get a line of their own.
export type Piece = { str?: string; width?: number; height?: number; transform?: number[] };
type Bit = { text: string; x: number; end: number; y: number; size: number };
type Line = { y: number; size: number; bits: Bit[] };

const DATE = /(?:19|20)\d\d|present|current|now|^\W*$/i;

function rows(bits: Bit[]): Line[] {
  const out: Line[] = [];
  for (const b of [...bits].sort((a, c) => c.y - a.y || a.x - c.x)) {
    const near = out.slice(-4).find((l) => Math.abs(l.y - b.y) < Math.max(2, Math.min(l.size, b.size) * 0.45));
    if (near) { near.bits.push(b); if (b.size > near.size) { near.size = b.size; near.y = b.y; } } else out.push({ y: b.y, size: b.size, bits: [b] });
  }
  // One word often comes in several pieces (small capitals, bold in the middle): pieces that touch are one.
  for (const l of out) {
    l.bits.sort((a, c) => a.x - c.x);
    const joined: Bit[] = [];
    for (const b of l.bits) {
      const p = joined[joined.length - 1], gap = p ? b.x - p.end : 99;
      if (p && gap < l.size * 1.1) { p.text += (gap > l.size * 0.16 && !/\s$/.test(p.text) && !/^\s/.test(b.text) ? ' ' : '') + b.text; p.end = Math.max(p.end, b.end); p.size = Math.max(p.size, b.size); } else joined.push({ ...b });
    }
    l.bits = joined;
  }
  return out;
}

/** Headings in the margin ("Experience" with the jobs to the right of it) onto lines of their own. */
function outOfMargin(lines: Line[]): Line[] {
  const starts = new Map<number, number>();
  for (const l of lines) for (const b of l.bits) { const k = Math.round(b.x / 4); starts.set(k, (starts.get(k) ?? 0) + 1); }
  const near = (x: number) => { const k = Math.round(x / 4); return (starts.get(k - 1) ?? 0) + (starts.get(k) ?? 0) + (starts.get(k + 1) ?? 0); };
  const left = Math.min(...lines.map((l) => l.bits[0].x)), body = lines.flatMap((l) => l.bits.map((b) => b.x)).filter((x) => x > left + 40).sort((a, b) => near(b) - near(a) || a - b)[0];
  if (body === undefined) return lines;
  const inBody = lines.filter((l) => l.bits.some((b) => Math.abs(b.x - body) < 20) && !l.bits.some((b) => b.x < body - 20 && b.end > body - 4)).length;
  const isLabel = (b: Bit) => Math.abs(b.x - left) < 6 && b.end < body - 4 && b.text.trim().split(/\s+/).length <= 4 && !DATE.test(b.text);
  const labels = lines.filter((l) => isLabel(l.bits[0]) && l.bits.length > 1 && Math.abs(l.bits[1].x - body) < 20);
  if (labels.length < 2 || labels.length > inBody * 0.3 || inBody < lines.length * 0.6) return lines;
  const out: Line[] = [];
  let last: Line | null = null, after = 0;
  for (const l of lines) {
    if (!isLabel(l.bits[0]) || l.y > labels[0].y + 1) { out.push(l); continue; }
    const [label, ...rest] = l.bits;
    // "Key" over "achievement": one heading on two lines.
    if (last && after - l.y < l.size * 1.8) last.bits[0].text += ` ${label.text}`;
    else { last = { y: l.y + 0.5, size: l.size, bits: [label] }; out.push(last); }
    after = l.y;
    if (rest.length) out.push({ ...l, bits: rest });
  }
  return out;
}
function words(line: Line) {
  let out = '', end: number | null = null;
  for (const b of line.bits) {
    const gap = end === null ? 0 : b.x - end;
    if (end !== null && !/\s$/.test(out) && !/^\s/.test(b.text)) out += gap > line.size * 1.8 ? '   ' : gap > line.size * 0.16 ? ' ' : '';
    else if (end !== null && gap > line.size * 1.8) out += '  ';
    out += b.text; end = Math.max(end ?? 0, b.end);
  }
  return out.trimEnd();
}
/** Lines with an empty one where the page leaves room, so paragraphs and entries stay apart. */
function text(lines: Line[]) {
  const gaps = lines.slice(1).map((l, i) => lines[i].y - l.y).filter((g) => g > 0).sort((a, b) => a - b), usual = gaps[Math.floor(gaps.length / 3)] ?? 0;
  return lines.map((l, i) => (i && lines[i - 1].y - l.y > Math.max(usual * 1.7, l.size * 2) ? `\n${words(l)}` : words(l))).join('\n');
}

/** The place where the page falls into two columns, or null. Dates or places standing at an edge are not a column. */
function gutter(lines: Line[], left: number, right: number): number | null {
  const width = right - left;
  let best: { x: number; score: number } | null = null;
  for (let x = left + width * 0.2; x < right - width * 0.2; x += 3) {
    const cut = lines.filter((l) => l.bits.some((b) => b.x < x - 3 && b.end > x + 3)).length;
    const a = lines.filter((l) => l.bits.some((b) => b.end <= x + 3)), b = lines.filter((l) => l.bits.some((c) => c.x >= x - 3));
    const both = a.filter((l) => b.includes(l)).length;
    if (a.length < 6 || b.length < 6 || cut > lines.length * 0.3) continue;
    const real = (side: Line[], keep: (c: Bit) => boolean) => side.filter((l) => !DATE.test(l.bits.filter(keep).map((c) => c.text).join(' '))).length;
    const inner = Math.min(real(a, (c) => c.end <= x + 3), real(b, (c) => c.x >= x - 3));
    if (inner < 6 || inner < Math.min(a.length, b.length) * 0.6) continue;
    // Two columns run beside each other: the smaller one overlaps the other for most of its height.
    const top = Math.min(a[0].y, b[0].y), low = Math.max(a[a.length - 1].y, b[b.length - 1].y);
    const [sa, sb] = [a, b].map((side) => side.filter((l) => l.y <= top + 1 && l.y >= low - 1).length);
    if (Math.min(sa, sb) < 5) continue;
    const score = inner * 2 - cut * 3 - both * 0.01;
    if (!best || score > best.score) best = { x, score };
  }
  return best?.x ?? null;
}

type Block = { text: string; left: number; right: number; column: boolean };
const block = (lines: Line[], column: boolean): Block => ({ text: text(lines), left: Math.min(...lines.map((l) => l.bits[0].x)), right: Math.max(...lines.flatMap((l) => l.bits.map((b) => b.end))), column });

function blocksOf(pieces: Piece[]): Block[] {
  const bits = pieces.flatMap((p): Bit[] => {
    if (!p.str?.trim() || !p.transform) return [];
    const [a, b, c, d, x, y] = p.transform;
    if (Math.abs(b) > Math.abs(a) || Math.abs(c) > Math.abs(d)) return [];   // text turned on its side
    return [{ text: p.str, x, end: x + (p.width ?? 0), y, size: Math.abs(d) || p.height || 10 }];
  });
  if (!bits.length) return [];
  const lines = outOfMargin(rows(bits)), left = Math.min(...bits.map((b) => b.x)), right = Math.max(...bits.map((b) => b.end));
  const x = gutter(lines, left, right);
  if (x === null) return [block(lines, false)];
  // Lines that run across both columns cut the page into bands; each band is read column by column.
  const out: Block[] = [];
  let a: Bit[] = [], b: Bit[] = [], full: Line[] = [];
  const flush = () => {
    const sides = [a, b].filter((s) => s.length).map((s) => ({ lines: rows(s), big: Math.max(...s.map((c) => c.size)) }));
    if (sides.length === 2 && sides[1].big > sides[0].big + 1) sides.reverse();
    out.push(...sides.map((s) => block(s.lines, sides.length === 2))); a = []; b = [];
  };
  const flushFull = () => { if (full.length) out.push(block(full, false)); full = []; };
  for (const l of lines) {
    if (l.bits.some((c) => c.x < x - 3 && c.end > x + 3)) { flush(); full.push(l); continue; }
    flushFull();
    for (const c of l.bits) (c.x >= x - 3 ? b : a).push(c);
  }
  flushFull(); flush();
  return out;
}

/** All pages, in reading order. */
export function pagesText(pages: Piece[][]): string {
  const out: Block[] = [];
  for (const page of pages) {
    const next = blocksOf(page), n = out.length, [a, b] = out.slice(-2);
    // The page before ended in two columns: what stands under the first of them goes on from it.
    if (n > 1 && a.column && b.column) {
      const under = (x: Block, c: Block) => Math.abs(x.left - c.left) < 8 && x.right < c.right + 12;
      const [ga, gb] = [a, b].map((c) => next.filter((x) => under(x, c)));
      if (ga.length && ga.length + gb.length === next.length) { out.splice(n - 2, 2, a, ...ga, b, ...gb); continue; }
    }
    out.push(...next);
  }
  return out.map((b) => b.text).join('\n\n');
}
export const pageText = (pieces: Piece[]): string => pagesText([pieces]);
