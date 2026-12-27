// A QR code, made here so that nobody's address is sent to a service to be drawn. It holds one web address: bytes, with
// the middle level of repair (M), in the four smallest sizes, up to 62 characters. The longest address of ours has 53.
type Size = { data: number; repair: number; blocks: number; mark: number };
const SIZES: Size[] = [{ data: 16, repair: 10, blocks: 1, mark: 0 }, { data: 28, repair: 16, blocks: 1, mark: 18 }, { data: 44, repair: 26, blocks: 1, mark: 22 }, { data: 64, repair: 18, blocks: 2, mark: 26 }];

// ---- The arithmetic of the repair bytes: a field of 256 numbers ----
const EXP: number[] = [], LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const times = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
function repairOf(data: number[], n: number): number[] {
  let by = [1];
  for (let i = 0; i < n; i++) { const next = [...by, 0]; by.forEach((v, at) => { next[at + 1] ^= times(v, EXP[i]); }); by = next; }
  const rest = [...data, ...Array<number>(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const lead = rest[i]; if (lead) by.forEach((v, at) => { rest[i + at] ^= times(v, lead); }); }
  return rest.slice(data.length);
}

/** The bytes to draw: the text, filled up, cut in blocks and mixed with their repair bytes. */
function bytesOf(text: string, { data, repair, blocks }: Size): number[] {
  const raw = [...new TextEncoder().encode(text)], bits = [0, 1, 0, 0];
  const put = (value: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((value >> i) & 1); };
  put(raw.length, 8);
  raw.forEach((b) => put(b, 8));
  for (let i = 0; i < 4 && bits.length < data * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const all: number[] = [];
  for (let i = 0; i < bits.length; i += 8) all.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; all.length < data; i++) all.push(i % 2 ? 0x11 : 0xec);
  const each = data / blocks, parts = Array.from({ length: blocks }, (_, b) => all.slice(b * each, (b + 1) * each)), fixes = parts.map((p) => repairOf(p, repair));
  const mix = (lists: number[][]) => lists[0].flatMap((_, i) => lists.map((l) => l[i]));
  return [...mix(parts), ...mix(fixes)];
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];
/** The fifteen bits that say the level (M) and the mask, with their own repair. */
function formatOf(mask: number): number {
  let rest = mask << 10;
  for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
  return ((mask << 10) | rest) ^ 0x5412;
}
/** How hard a drawing is to read for a camera: long runs, squares, shapes like a corner, too dark or too light. */
function penalty(m: boolean[][]): number {
  const n = m.length, lines = [...m, ...m[0].map((_, c) => m.map((row) => row[c]))];
  let sum = 0;
  for (const line of lines) {
    for (let i = 0, run = 1; i < n; i++) { if (i + 1 < n && line[i] === line[i + 1]) run++; else { if (run >= 5) sum += run - 2; run = 1; } }
    const word = line.map((v) => (v ? '1' : '0')).join('');
    for (let i = 0; i + 11 <= n; i++) { const w = word.slice(i, i + 11); if (w === '10111010000' || w === '00001011101') sum += 40; }
  }
  for (let r = 0; r + 1 < n; r++) for (let c = 0; c + 1 < n; c++) if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) sum += 3;
  return sum + Math.floor(Math.abs((m.flat().filter(Boolean).length * 100) / (n * n) - 50) / 5) * 10;
}

/** The code as rows of dark (true) and light squares, without the white edge it needs. Null when the text is too long. */
export function qrOf(text: string): boolean[][] | null {
  const length = new TextEncoder().encode(text).length, at = SIZES.findIndex((s) => length <= s.data - 2);
  if (at < 0) return null;
  const size = SIZES[at], n = 21 + at * 4, dark = Array.from({ length: n }, () => Array<boolean>(n).fill(false)), kept = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const set = (r: number, c: number, on: boolean) => { if (r >= 0 && c >= 0 && r < n && c < n) { dark[r][c] = on; kept[r][c] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) { const ring = Math.max(Math.abs(y - 3), Math.abs(x - 3)); set(r + y, c + x, ring === 3 || ring <= 1); }
  if (size.mark) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(size.mark + y, size.mark + x, Math.max(Math.abs(y), Math.abs(x)) !== 1);
  const format = (mask: number) => {
    const bits = formatOf(mask);
    for (let i = 0; i < 15; i++) {
      const on = ((bits >> i) & 1) === 1;
      if (i < 8) set(8, n - 1 - i, on); else set(n - 15 + i, 8, on);
      if (i < 6) set(i, 8, on); else if (i < 8) set(i + 1, 8, on); else if (i === 8) set(8, 7, on); else set(8, 14 - i, on);
    }
    set(n - 8, 8, true);
  };
  format(0);   // so that its squares are taken before the text is laid down
  const bits = bytesOf(text, size).flatMap((b) => Array.from({ length: 8 }, (_, i) => ((b >> (7 - i)) & 1) === 1)), way: [number, number][] = [];
  for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) {
    if (c === 6) c--;
    for (let i = 0; i < n; i++) for (const x of [c, c - 1]) { const r = up ? n - 1 - i : i; if (!kept[r][x]) way.push([r, x]); }
  }
  way.forEach(([r, c], i) => { dark[r][c] = bits[i] ?? false; });
  let best: boolean[][] | null = null, least = Infinity;
  MASKS.forEach((flips, mask) => {
    format(mask);
    const one = dark.map((row, r) => row.map((v, c) => (kept[r][c] ? v : v !== flips(r, c)))), cost = penalty(one);
    if (cost < least) { least = cost; best = one; }
  });
  return best;
}
/** The dark squares as one drawn line, with the white edge of four squares around them. */
export function qrPath(rows: boolean[][]): { path: string; side: number } {
  let path = '';
  rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c]) { let w = 1; while (row[c + w]) w++; path += `M${c + 4} ${r + 4}h${w}v1h-${w}z`; c += w; } });
  return { path, side: rows.length + 8 };
}
export const qrSvg = (rows: boolean[][]): string => { const { path, side } = qrPath(rows); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" width="${side * 20}" height="${side * 20}" shape-rendering="crispEdges"><path fill="#ffffff" d="M0 0h${side}v${side}h-${side}z"/><path fill="#000000" d="${path}"/></svg>`; };
