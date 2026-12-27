// The app's own files, as `selfhost/build.mjs` left them in selfhost/web. The list is made once, at the start: an address is
// looked up in it and never turned into a path, so there is no address that reaches anything else on the disk.
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { HERE } from "./settings.mjs";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8" };
/** Pages of the hosted version that have nothing behind them here. The app does not link to them (constants/tabs.ts). */
const NOT_HERE = new Set(["/website", "/inbox", "/connect", "/integrations", "/authorize", "/plan-billing", "/boost"]);

export function openWeb(folder) {
  if (!existsSync(join(folder, "index.html"))) throw new Error("The app is not built yet. Run: node selfhost/build.mjs");
  const files = new Map(), inline = new Set();
  const add = (address, path) => {
    const { size, mtimeMs } = statSync(path);
    files.set(address, { path, size, type: TYPES[extname(path)] ?? "application/octet-stream", tag: `"${size.toString(36)}-${Math.floor(mtimeMs).toString(36)}"` });
  };
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name), address = `/${relative(folder, path).split(sep).join("/")}`;
    if (address.startsWith("/p/") || address === "/_sitemap.html") continue;   // the public page is not part of this edition
    if (extname(path) !== ".html") { add(address, path); continue; }
    for (const m of readFileSync(path, "utf8").matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)) inline.add(`'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
    add(address === "/index.html" ? "/" : address.slice(0, -5), path);
  }
  add("/selfhost/signin.css", join(HERE, "assets", "signin.css"));

  // Scripts only from this server, plus the few lines the build itself put in the pages (by their hash). Styles are
  // written by the app while it runs. Pictures, files and calls: this server only, so nothing is told to anyone else.
  const policy = ["default-src 'none'", `script-src 'self' ${[...inline].join(" ")}`.trim(), "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self' blob: data:",
    "worker-src 'self' blob:", "media-src 'self' blob:", "manifest-src 'self'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'"].join("; ");

  return async function serve(req, res, pathname) {
    if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405).end();
    let address;
    try { address = decodeURIComponent(pathname); } catch { return res.writeHead(400).end(); }
    if (address.length > 1) address = address.replace(/\/+$/, "");
    if (NOT_HERE.has(address)) return res.writeHead(302, { location: "/", "cache-control": "no-store" }).end();
    const found = files.get(address), f = found ?? files.get("/+not-found"), page = f?.type.startsWith("text/html");
    if (!f) return res.writeHead(404).end();
    const headers = { "content-type": f.type, etag: f.tag, "cache-control": address.startsWith("/_expo/static/") || address.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache", ...(page ? { "content-security-policy": policy } : {}) };
    if (found && req.headers["if-none-match"] === f.tag) return res.writeHead(304, headers).end();
    res.writeHead(found ? 200 : 404, { ...headers, "content-length": f.size });
    if (req.method === "HEAD") return res.end();
    await pipeline(createReadStream(f.path), res).catch(() => {});
  };
}
