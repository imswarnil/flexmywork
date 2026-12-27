// Cuts the large icon font (Material Community Icons, Apache 2.0, from @expo/vector-icons) down to the drawings the app names, so a page
// of projects waits for a few KB and not 1.3 MB. Run it after naming a new drawing; apps/app/test/drawing.test.mjs says when that was forgotten.
//   node scripts/drawing-font.mjs
import { readFileSync, realpathSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const app = fileURLToPath(new URL("../apps/app/", import.meta.url));
const from = join(realpathSync(join(app, "node_modules/@expo/vector-icons")), "build/vendor/react-native-vector-icons");
/** Every drawing named in the files that choose one. */
export const SOURCES = ["src/components/skill-icon.tsx", "src/data/skill-list.ts", "src/data/project-icons.ts"];
export const allDrawings = () => JSON.parse(readFileSync(join(from, "glyphmaps/MaterialCommunityIcons.json"), "utf8"));
export function namesUsed(all = allDrawings()) {
  const quoted = SOURCES.flatMap((f) => [...readFileSync(join(app, f), "utf8").matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]));
  return [...new Set(quoted)].filter((n) => Object.hasOwn(all, n)).sort();
}

/** A font with only these characters: [character, name] sorted by character. Glyph 0, the empty box, stays. */
function cut(font, chars) {
  const tables = new Map(Array.from({ length: font.readUInt16BE(4) }, (_, i) => { const o = 12 + 16 * i, at = font.readUInt32BE(o + 8); return [font.toString("latin1", o, o + 4), font.subarray(at, at + font.readUInt32BE(o + 12))]; }));
  const cmap = tables.get("cmap"), groups = [];
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const at = cmap.readUInt32BE(4 + 8 * i + 4);
    if (cmap.readUInt16BE(at) === 12) for (let g = 0; g < cmap.readUInt32BE(at + 12); g++) groups.push([0, 4, 8].map((o) => cmap.readUInt32BE(at + 16 + 12 * g + o)));
  }
  const glyphOf = (c) => { const g = groups.find(([a, b]) => c >= a && c <= b); if (!g) throw new Error(`no drawing for ${c}`); return g[2] + c - g[0]; };
  const loca = tables.get("loca"), long = tables.get("head").readInt16BE(50) === 1, off = (g) => (long ? loca.readUInt32BE(4 * g) : 2 * loca.readUInt16BE(2 * g));
  const hmtx = tables.get("hmtx"), wide = tables.get("hhea").readUInt16BE(34);
  const ids = [0, ...chars.map(glyphOf)], outlines = [], places = [0];
  const metrics = Buffer.alloc(4 * ids.length);
  ids.forEach((id, i) => {
    const g = tables.get("glyf").subarray(off(id), off(id + 1));
    if (g.length && g.readInt16BE(0) < 0) throw new Error("a drawing made of other drawings: not handled");
    const padded = Buffer.concat([g, Buffer.alloc((4 - (g.length % 4)) % 4)]);
    outlines.push(padded); places.push(places.at(-1) + padded.length);
    const w = Math.min(id, wide - 1);
    metrics.writeUInt16BE(hmtx.readUInt16BE(4 * w), 4 * i);
    metrics.writeInt16BE(id < wide ? hmtx.readInt16BE(4 * id + 2) : hmtx.readInt16BE(4 * wide + 2 * (id - wide)), 4 * i + 2);
  });
  const change = (name, fn) => { const b = Buffer.from(tables.get(name)); fn(b); return b; };
  const list = Buffer.alloc(12 + 16 + 12 * chars.length);   // one table, format 12: each character and its glyph
  list.writeUInt16BE(1, 2); list.writeUInt16BE(3, 4); list.writeUInt16BE(10, 6); list.writeUInt32BE(12, 8);
  list.writeUInt16BE(12, 12); list.writeUInt32BE(16 + 12 * chars.length, 16); list.writeUInt32BE(chars.length, 24);
  chars.forEach((c, i) => { list.writeUInt32BE(c, 28 + 12 * i); list.writeUInt32BE(c, 32 + 12 * i); list.writeUInt32BE(i + 1, 36 + 12 * i); });
  const post = Buffer.from(tables.get("post").subarray(0, 32)); post.writeUInt32BE(0x00030000, 0);   // no names inside
  const locaOut = Buffer.alloc(4 * places.length); places.forEach((p, i) => locaOut.writeUInt32BE(p, 4 * i));
  const out = Object.entries({
    "OS/2": tables.get("OS/2"), cmap: list, glyf: Buffer.concat(outlines), head: change("head", (b) => { b.writeUInt32BE(0, 8); b.writeInt16BE(1, 50); }),
    hhea: change("hhea", (b) => b.writeUInt16BE(ids.length, 34)), hmtx: metrics, loca: locaOut, maxp: change("maxp", (b) => b.writeUInt16BE(ids.length, 4)), name: tables.get("name"), post,
  });
  const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + (i + 4 <= b.length ? b.readUInt32BE(i) : Buffer.concat([b.subarray(i), Buffer.alloc(4)]).readUInt32BE(0))) >>> 0; return s; };
  const n = out.length, power = Math.floor(Math.log2(n)), top = Buffer.alloc(12 + 16 * n), body = [];
  top.writeUInt32BE(0x00010000, 0); top.writeUInt16BE(n, 4); top.writeUInt16BE(16 * 2 ** power, 6); top.writeUInt16BE(power, 8); top.writeUInt16BE(16 * (n - 2 ** power), 10);
  let at = top.length, headAt = 0;
  out.forEach(([name, b], i) => {
    const o = 12 + 16 * i; top.write(name, o, "latin1"); top.writeUInt32BE(sum(b), o + 4); top.writeUInt32BE(at, o + 8); top.writeUInt32BE(b.length, o + 12);
    if (name === "head") headAt = at;
    const p = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); body.push(p); at += p.length;
  });
  const whole = Buffer.concat([top, ...body]); whole.writeUInt32BE((0xb1b0afba - sum(whole)) >>> 0, headAt + 8);
  return whole;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = allDrawings(), names = namesUsed(all), chars = [...new Set(names.map((n) => all[n]))].sort((a, b) => a - b);
  const to = join(app, "assets/drawings"); mkdirSync(to, { recursive: true });
  const font = cut(readFileSync(join(from, "Fonts/MaterialCommunityIcons.ttf")), chars);
  writeFileSync(join(to, "drawings.ttf"), font);
  writeFileSync(join(to, "drawings.json"), JSON.stringify(Object.fromEntries(names.map((n) => [n, all[n]]))) + "\n");
  console.log(`${names.length} drawings, ${Math.round(font.length / 1024)} KB`);
}
