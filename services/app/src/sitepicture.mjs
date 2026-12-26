// A picture or a PDF on its way from the person's private folder to the public one. The bytes are looked
// at first: they must really be the type we have written down, and everything a camera or a program tucked
// beside the picture is taken off (where it was taken, when, with what, by whom). Only which way up it is
// stays, because without it a phone's photo lies on its side. Answers null when it is not what it says.
const starts = (b, at, text) => b.length >= at + text.length && b.toString("latin1", at, at + text.length) === text;

/** The orientation (1 to 8) an EXIF block names, or 1. */
function orientation(tiff) {
  try {
    const le = tiff.toString("latin1", 0, 2) === "II", u16 = (o) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o)), u32 = (o) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
    const dir = u32(4), n = Math.min(u16(dir), 200);
    for (let i = 0; i < n; i++) if (u16(dir + 2 + i * 12) === 0x0112) { const v = u16(dir + 2 + i * 12 + 8); return v >= 1 && v <= 8 ? v : 1; }
  } catch { /* a broken block says nothing */ }
  return 1;
}
/** The smallest EXIF block there is: which way up, and nothing else. */
const upright = (v) => Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, v, 0, 0, 0, 0, 0, 0]);

function jpeg(b) {
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) return null;
  const out = [b.subarray(0, 2)];
  let at = 2, turn = 1;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) return null;
    const mark = b[at + 1];
    if (mark === 0xff) { at += 1; continue; }   // filler
    if (mark === 0xda) {   // the picture itself, to the end of the image and no further (nothing hidden after it)
      const end = b.lastIndexOf(Buffer.from([0xff, 0xd9]));
      if (end < at) return null;
      if (turn !== 1) { const t = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), upright(turn)]); const head = Buffer.from([0xff, 0xe1, 0, 0]); head.writeUInt16BE(t.length + 2, 2); out.splice(1, 0, head, t); }
      out.push(b.subarray(at, end + 2));
      return Buffer.concat(out);
    }
    if (mark === 0x01 || (mark >= 0xd0 && mark <= 0xd7)) { at += 2; continue; }
    const size = b.readUInt16BE(at + 2);
    if (size < 2 || at + 2 + size > b.length) return null;
    if (mark === 0xe1 && starts(b, at + 4, "Exif\0\0")) turn = orientation(b.subarray(at + 10, at + 2 + size));
    // kept: what is needed to draw it (tables, frames), JFIF, the colour profile and Adobe's colour note. Dropped: every other APPn, and comments
    const keep = !((mark >= 0xe0 && mark <= 0xef) || mark === 0xfe) || (mark === 0xe0 && starts(b, at + 4, "JFIF")) || (mark === 0xe2 && starts(b, at + 4, "ICC_PROFILE")) || (mark === 0xee && starts(b, at + 4, "Adobe"));
    if (keep) out.push(b.subarray(at, at + 2 + size));
    at += 2 + size;
  }
  return null;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs", "acTL", "fcTL", "fdAT", "cICP"]);
function png(b) {
  if (b.length < 20 || !b.subarray(0, 8).equals(PNG)) return null;
  const out = [PNG];
  for (let at = 8; at + 12 <= b.length;) {
    const size = b.readUInt32BE(at), type = b.toString("latin1", at + 4, at + 8), end = at + 12 + size;
    if (end > b.length) return null;
    if (PNG_KEEP.has(type)) out.push(b.subarray(at, end));
    if (type === "IEND") return Buffer.concat(out);
    at = end;
  }
  return null;
}

function webp(b) {
  if (!starts(b, 0, "RIFF") || !starts(b, 8, "WEBP")) return null;
  const parts = [];
  for (let at = 12; at + 8 <= b.length;) {
    const type = b.toString("latin1", at, at + 4), size = b.readUInt32LE(at + 4), end = at + 8 + size + (size % 2);
    if (at + 8 + size > b.length) return null;
    if (type !== "EXIF" && type !== "XMP ") {
      const part = Buffer.from(b.subarray(at, Math.min(end, b.length)));
      if (type === "VP8X" && size >= 1) part[8] &= ~0x0c;   // it no longer says that EXIF or XMP follows
      parts.push(part);
    }
    at = end;
  }
  if (!parts.length) return null;
  const body = Buffer.concat(parts), head = Buffer.alloc(12);
  head.write("RIFF", 0, "latin1"); head.writeUInt32LE(body.length + 4, 4); head.write("WEBP", 8, "latin1");
  return Buffer.concat([head, body]);
}

function gif(b) {
  if (!starts(b, 0, "GIF87a") && !starts(b, 0, "GIF89a")) return null;
  const table = (flags) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  if (b.length < 14) return null;
  let at = 13 + table(b[10]);
  const out = [b.subarray(0, at)];
  const blocks = (from) => { let o = from; while (o < b.length && b[o]) o += b[o] + 1; return o + 1; };
  while (at < b.length) {
    if (b[at] === 0x3b) { out.push(b.subarray(at, at + 1)); return Buffer.concat(out); }
    let end;
    if (b[at] === 0x2c) { if (at + 10 > b.length) return null; end = blocks(at + 10 + table(b[at + 9]) + 1); }
    else if (b[at] === 0x21) end = blocks(at + 2);
    else return null;
    if (end > b.length) return null;
    // comments go, and so does what a program wrote for itself; the loop count of a moving picture stays
    const drop = b[at] === 0x21 && (b[at + 1] === 0xfe || (b[at + 1] === 0xff && !starts(b, at + 3, "NETSCAPE") && !starts(b, at + 3, "ANIMEXTS")));
    if (!drop) out.push(b.subarray(at, end));
    at = end;
  }
  return null;
}

const KNOWN = { "image/jpeg": jpeg, "image/png": png, "image/webp": webp, "image/gif": gif,
  "application/pdf": (b) => (starts(b, 0, "%PDF-") ? b : null) };   // a resume the person chose to give out goes as it is
/** The bytes to publish, or null when they are not the type written down for them. */
export function forPublic(bytes, type) {
  try { return Object.hasOwn(KNOWN, type) ? KNOWN[type](bytes) : null; } catch { return null; }
}
