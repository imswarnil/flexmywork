// The small icon of a company, read from the company's own website by our server through the guarded
// fetcher (fetch.mjs). No icon service is ever asked: it would learn which companies people work at.
// The bytes decide what a picture is, not its name or its header, and a drawing (SVG) is never taken.
// It is kept as text on the row, so showing it asks nobody anything.
import { LIMITS } from "./limits.mjs";
import { checkUrl } from "./fetch.mjs";
import { tokens } from "./html.mjs";
import { bump } from "./store.mjs";

const KEPT = /^data:image\/(png|x-icon|webp|jpeg|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
const MOST = Math.ceil(LIMITS.iconBytes / 3) * 4 + 40;
/** An icon as it was kept, or "" for anything we did not make here. */
export const cleanIcon = (v) => (typeof v === "string" && v.length <= MOST && KEPT.test(v) ? v : "");

const LARGEST = 1024;   // pixels a side: a tiny file can unpack to a huge picture
/** What these bytes really are, or "" when they are not a picture we show. */
export function pictureType(b) {
  if (!Buffer.isBuffer(b) || b.length < 24 || b.length > LIMITS.iconBytes) return "";
  const at = (from, text) => b.toString("latin1", from, from + text.length) === text, fits = (w, h) => w > 0 && h > 0 && w <= LARGEST && h <= LARGEST;
  if (at(0, "\x89PNG\r\n\x1a\n") && at(12, "IHDR")) return fits(b.readUInt32BE(16), b.readUInt32BE(20)) ? "png" : "";
  if (at(0, "GIF87a") || at(0, "GIF89a")) return fits(b.readUInt16LE(6), b.readUInt16LE(8)) ? "gif" : "";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (at(0, "RIFF") && at(8, "WEBPVP8")) return "webp";
  if (b.readUInt32LE(0) === 0x00010000 && b.readUInt16LE(4) > 0 && b.readUInt16LE(4) <= 64 && b[9] === 0) return "x-icon";
  return "";
}

const NEAR = 64;   // the size we would like
/** The icons a page names, the most fitting first. */
export function iconLinks(html, url) {
  const out = [];
  let base = url;
  for (const t of tokens(html)) {
    if (t.open === "body") break;
    if (t.open === "base" && t.attrs.href) { try { base = new URL(t.attrs.href, url).href; } catch { /* as it was */ } }
    if (t.open !== "link" || !t.attrs.href) continue;
    const rel = String(t.attrs.rel || "").toLowerCase().split(/\s+/), apple = rel.some((r) => r.startsWith("apple-touch-icon"));
    if (!apple && !rel.includes("icon")) continue;
    const href = t.attrs.href.trim();
    if (/svg/i.test(t.attrs.type || "") || /\.svg([?#]|$)/i.test(href)) continue;
    const size = Number(String(t.attrs.sizes || "").match(/\d+/)?.[0]) || (apple ? 180 : 32);
    try { out.push({ url: new URL(href, base).href, miss: size < NEAR ? (NEAR - size) * 4 : size - NEAR }); } catch { /* not an address */ }
    if (out.length >= 30) break;
  }
  return [...new Set(out.sort((a, b) => a.miss - b.miss).map((i) => i.url))];
}

/**
 * The icon of the site at `url` as a data address, or "" when there is none we can use. Never throws.
 * `deps` holds the guarded readers `fetchHead` and `fetchIcon`. Count it first: `countedFavicon`.
 */
export async function faviconFor(deps, url) {
  const until = Date.now() + LIMITS.iconTotalMs;
  let timer;
  const work = (async () => {
    const site = checkUrl(String(url || "").replace(/^http:/i, "https:")).href;
    const page = await deps.fetchHead(site).catch(() => null), from = page?.url || site;
    const list = [...(page ? iconLinks(page.text, from).slice(0, 3) : []), new URL("/favicon.ico", from).href];
    for (const at of new Set(list)) {
      if (Date.now() >= until) return "";
      const got = await deps.fetchIcon(at).catch(() => null), type = got ? pictureType(got.bytes) : "";
      if (type) return cleanIcon(`data:image/${type};base64,${got.bytes.toString("base64")}`);
    }
    return "";
  })().catch(() => "");
  const slow = new Promise((ok) => { timer = setTimeout(() => ok(""), LIMITS.iconTotalMs); });
  try { return await Promise.race([work, slow]); } finally { clearTimeout(timer); }
}

/** The same, within this person's own allowance for the day. It is not one of the pages their plan counts. */
export async function countedFavicon({ db, sub, deps }, url) {
  try { return (await bump(db, sub, "icons", LIMITS.iconsPerDay)) ? await faviconFor(deps, url) : ""; }
  catch (err) { console.error("icon error", err?.name || "error"); return ""; }
}
