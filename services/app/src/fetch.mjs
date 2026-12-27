// Reads one public web page for a person who pasted its link, or the small public document that says who an
// app is (clients.mjs; stricter still: JSON only, no redirect, a few KB). This is the one place the function
// talks to an address a stranger chose, so it is narrow on purpose:
//   - https only, port 443 only, no name and password in the address, no address given as numbers;
//   - the host is looked up here, EVERY address it has must be a public one (not private, loopback,
//     link-local, carrier NAT, multicast or the cloud's metadata address), and the connection is made
//     to the address that was checked, so a second lookup cannot answer differently;
//   - a redirect is followed by hand, at most 3 times, with all of the above checked again each time;
//   - 8 seconds in all, 1.5 MB at most (before and after unpacking), web pages only;
//   - no cookies, no sign-in, nothing kept between requests, and a user agent that says who we are.
// Nothing of the page is logged or stored here.
import { lookup } from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import { Readable, pipeline } from "node:stream";
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";

export const USER_AGENT = process.env.FETCH_AGENT || "FlexmyworkBot/1.0 (+https://flexmywork.com; reads one page when a person adds its link)";
const NOT_PUBLIC = "We can only read public https pages.";
const NO_ANSWER = "That page did not answer. Paste the job text instead.";
const NOT_A_PAGE = "That link is not a web page we can read.";
const TOO_LARGE = "That page is too large to read.";

function publicV4(a, b, c) {
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;          // this network, private, loopback, multicast and reserved
  if (a === 100 && b >= 64 && b <= 127) return false;                       // carrier NAT
  if (a === 169 && b === 254) return false;                                 // link-local, and the metadata address
  if (a === 172 && b >= 16 && b <= 31) return false;                        // private
  if (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) return false;   // private, protocol, documentation, 6to4 relay
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;   // benchmarking, documentation
  if (a === 203 && b === 0 && c === 113) return false;                      // documentation
  return true;
}

/** An IPv6 address as 16 bytes, or null if it is not one we can read. */
function bytesV6(text) {
  if (text.includes("%")) return null;   // an address tied to a network interface is never public
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const groups = (part) => {
    if (part === "") return [];
    const out = [];
    for (const g of part.split(":")) {
      if (g.includes(".")) {   // the last 32 bits written as an IPv4 address
        if (net.isIPv4(g) === false) return null;
        const [a, b, c, d] = g.split(".").map(Number);
        out.push((a << 8) | b, (c << 8) | d);
      } else if (/^[0-9a-fA-F]{1,4}$/.test(g)) out.push(parseInt(g, 16));
      else return null;
    }
    return out;
  };
  const head = groups(halves[0]), tail = halves.length === 2 ? groups(halves[1]) : [];
  if (!head || !tail) return null;
  const gap = 8 - head.length - tail.length;
  if (halves.length === 2 ? gap < 1 : gap !== 0) return null;
  const all = [...head, ...Array(Math.max(0, gap)).fill(0), ...tail];
  return all.flatMap((g) => [g >> 8, g & 255]);
}

/** True only for an address on the public internet. Anything we cannot read is not public. */
export function publicAddress(address) {
  if (typeof address !== "string") return false;
  if (net.isIPv4(address)) { const [a, b, c] = address.split(".").map(Number); return publicV4(a, b, c); }
  if (!net.isIPv6(address)) return false;
  const b = bytesV6(address);
  if (!b) return false;
  if (b.slice(0, 10).every((x) => x === 0) && b[10] === 255 && b[11] === 255) return publicV4(b[12], b[13], b[14]);   // an IPv4 address written as IPv6
  if (b[0] === 0 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && b.slice(4, 12).every((x) => x === 0)) return publicV4(b[12], b[13], b[14]);   // NAT64
  if ((b[0] & 0xe0) !== 0x20) return false;   // only 2000::/3 is the public internet: this leaves out ::, ::1, fc00::/7, fe80::/10, ff00::/8
  if (b[0] === 0x20 && b[1] === 0x02) return false;                                     // 6to4: an IPv4 address inside
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0 && b[3] === 0) return false;         // Teredo: the same
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x0d && b[3] === 0xb8) return false;   // documentation
  return true;
}

/** The address as a URL we are willing to fetch, or a refusal. */
export function checkUrl(raw) {
  let u;
  try { u = new URL(typeof raw === "string" && raw.length <= 2000 ? raw.trim() : "x"); } catch { throw new Refused("That is not a web address."); }
  const host = u.hostname.replace(/\.$/, "").toLowerCase();
  if (u.protocol !== "https:" || u.port || u.username || u.password) throw new Refused(NOT_PUBLIC);
  // The parser has already turned 2130706433, 0x7f.1 and the like into plain numbers, so one test covers them all.
  if (net.isIP(host.replace(/^\[|\]$/g, "")) || !host.includes(".") || /(^|\.)(localhost|local|internal|lan|home|corp|intranet)$/.test(host)) throw new Refused(NOT_PUBLIC);
  u.hostname = host; u.hash = "";
  return u;
}

const resolveAll = (host) => lookup(host, { all: true, verbatim: true });

/** One GET to `pick`, the address that was checked. Answers the status, the headers and the body as a stream. */
function openHttps(u, pick, ms, accept = "text/html,application/xhtml+xml") {
  return new Promise((ok, fail) => {
    const req = https.request({
      hostname: u.hostname, port: 443, path: u.pathname + u.search, method: "GET", agent: false, timeout: ms,
      // the name is never looked up again: the connection goes to the address we checked
      lookup: (_host, opts, cb) => (opts?.all ? cb(null, [{ address: pick.address, family: pick.family }]) : cb(null, pick.address, pick.family)),
      headers: { "user-agent": USER_AGENT, accept, "accept-language": "en", "accept-encoding": "gzip, br" },
    }, (res) => {
      if (!publicAddress(res.socket?.remoteAddress)) { req.destroy(); fail(new Refused(NOT_PUBLIC)); return; }
      ok({ status: res.statusCode, headers: res.headers, body: res, close: () => req.destroy() });
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error("slow"), { name: "Timeout" })));
    req.on("error", fail);
    req.end();
  });
}

async function* capped(source, max, cut = false) {
  let n = 0;
  for await (const chunk of source) {
    n += chunk.length;
    if (n > max) { if (cut) return; throw new Refused(TOO_LARGE); }   // `cut`: the start is all that is wanted, and reading stops here
    yield chunk;
  }
}
const UNPACK = { gzip: zlib.createGunzip, "x-gzip": zlib.createGunzip, deflate: zlib.createInflate, br: zlib.createBrotliDecompress };

/** What may be read, and how much. */
const PAGE = { types: /^\s*(text\/html|application\/xhtml\+xml)\s*(;|$)/, bytes: LIMITS.fetchBytes, redirects: LIMITS.redirects, ms: LIMITS.fetchMs };
const DOCUMENT = { types: /^\s*application\/([\w.-]+\+)?json\s*(;|$)/, bytes: LIMITS.clientDocBytes, redirects: 0, ms: LIMITS.clientDocMs, accept: "application/json" };
// the open job list of a hiring system (boards.mjs): one of a few fixed hosts, JSON, no redirect
const BOARD = { types: /^\s*application\/json\s*(;|$)/, bytes: LIMITS.boardBytes, redirects: 0, ms: LIMITS.boardMs, accept: "application/json" };
// a company's site (favicon.mjs): the start of its page, where its icon is named, and the icon itself as bytes. A drawing (SVG) can hold
// a script, so it is never read; what the bytes really are is checked there, not believed from the header.
const HEAD = { ...PAGE, bytes: LIMITS.iconPageBytes, ms: LIMITS.iconPageMs, cut: true };
const ICON = { types: /^\s*(image\/(?!svg)|(application|binary)\/octet-stream|text\/plain|$)/, bytes: LIMITS.iconBytes, redirects: LIMITS.redirects, ms: LIMITS.iconMs, accept: "image/png,image/webp,image/x-icon,image/*;q=0.5", raw: true };

async function body(res, kind) {
  const type = String(res.headers["content-type"] || "").toLowerCase();
  if (!kind.types.test(type)) throw new Refused(NOT_A_PAGE);
  if (!kind.cut && Number(res.headers["content-length"]) > kind.bytes) throw new Refused(TOO_LARGE);
  const packing = String(res.headers["content-encoding"] || "identity").toLowerCase().trim();
  let source = capped(res.body, kind.bytes, kind.cut);
  if (packing !== "identity") {
    if (!Object.hasOwn(UNPACK, packing)) throw new Refused(NOT_A_PAGE);
    source = capped(pipeline(Readable.from(source), UNPACK[packing](), () => {}), kind.bytes, kind.cut);   // capped again: a small file can unpack to a huge one
  }
  const chunks = [];
  try { for await (const chunk of source) chunks.push(chunk); } catch (err) { if (!kind.cut || !chunks.length || err instanceof Refused) throw err; }   // a packed page cut short ends in an error: what came before it is enough
  const bytes = Buffer.concat(chunks);
  if (kind.raw) return bytes;
  const named = type.match(/charset\s*=\s*["']?([\w-]+)/)?.[1] || bytes.subarray(0, 2048).toString("latin1").match(/<meta[^>]+charset\s*=\s*["']?([\w-]+)/i)?.[1] || "utf-8";
  let decoder;
  try { decoder = new TextDecoder(named); } catch { decoder = new TextDecoder("utf-8"); }
  return decoder.decode(bytes);
}

const makeFetch = (kind, { resolve = resolveAll, open = openHttps } = {}) => (raw) => {
  const deadline = Date.now() + kind.ms;
  let live, timer;
  const work = (async () => {
    let u = checkUrl(raw);
    for (let hop = 0; ; hop++) {
      const found = await resolve(u.hostname);
      if (!found?.length || !found.every((a) => publicAddress(a.address))) throw new Refused(NOT_PUBLIC);
      live = await open(u, found.find((a) => a.family === 4) || found[0], Math.max(1, deadline - Date.now()), kind.accept);
      if ([301, 302, 303, 307, 308].includes(live.status)) {
        const to = live.headers.location;
        live.close();
        if (hop >= kind.redirects || typeof to !== "string") throw new Refused(NO_ANSWER);
        let next;
        try { next = new URL(to, u).href; } catch { throw new Refused(NO_ANSWER); }
        u = checkUrl(next);   // the new address is checked as the first one was, and looked up afresh above
        continue;
      }
      if (live.status < 200 || live.status > 299) throw new Refused("That page answered with an error. Paste the job text instead.");
      return { url: u.href, text: await body(live, kind) };
    }
  })();
  const slow = new Promise((_, no) => { timer = setTimeout(() => no(new Refused(NO_ANSWER)), kind.ms); });
  return Promise.race([work, slow]).catch((err) => {
    if (err instanceof Refused) throw err;
    console.error("link error", err?.code || err?.name || "error");   // the kind of failure only: never the address
    throw new Refused(NO_ANSWER);
  }).finally(() => { clearTimeout(timer); live?.close?.(); });
};

/** `resolve` and `open` are passed by tests only. Answers { url, html }: the address after redirects, and the page. */
export const makeFetchPage = (own) => { const get = makeFetch(PAGE, own); return async (raw) => { const { url, text } = await get(raw); return { url, html: text }; }; };
/** The public document of a client: { url, text }, the text as it was sent. */
export const makeFetchDocument = (own) => makeFetch(DOCUMENT, own);
/** The open job list of a hiring system: { url, text }. */
export const makeFetchBoard = (own) => makeFetch(BOARD, own);
/** The start of a site's page: { url, text }. */
export const makeFetchHead = (own) => makeFetch(HEAD, own);
/** A small picture of a site: { url, bytes }. */
export const makeFetchIcon = (own) => { const get = makeFetch(ICON, own); return async (raw) => { const { url, text } = await get(raw); return { url, bytes: text }; }; };
