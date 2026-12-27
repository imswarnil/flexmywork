// One server for the whole app: its pages, its API, its files and its sign-in. The API is the real one
// (services/app), called with this server's own table, files and keys in place of AWS.
import { createServer } from "node:http";
import { mkdirSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { makeHandler } from "../../services/app/src/handler.mjs";
import { LIMITS } from "../../services/app/src/limits.mjs";
import { nobody, openStore, personTable } from "./tables.mjs";
import { openFiles } from "./files.mjs";
import { openKeys, openSignIn } from "./signin.mjs";
import { openWeb } from "./web.mjs";

const API_BYTES = 4 * Math.max(LIMITS.bodyBytes, ...Object.values(LIMITS.bodyBytesFor));   // the API counts letters, and one can take four bytes
/** What only the hosted version has: the public page and its chat, the connector and API keys, our support chat, visits, payments. */
const NOT_HERE = /^(?:public.*|site.*|talks?(?:-.*)?|support.*|signal|forget-visitor|mcp|claude-.*|consent-.*|connections?(?:-.*)?|key(?:-.*)?|dev-app.*|billing|gifs|board|listing.*|promoted.*)$/;

/** The data folder and what is in it: used by the server and by user.mjs. */
export function openData(folder) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  chmodSync(folder, 0o700);
  const file = join(folder, "flexmywork.db"), store = openStore(file);
  chmodSync(file, 0o600);
  return { store, keys: openKeys(folder), folder: join(folder, "files") };
}

/** Reads a request's body, or answers null when it is larger than `most`. */
async function bodyOf(req, most) {
  if (Number(req.headers["content-length"] ?? 0) > most) return null;
  const parts = [];
  let size = 0;
  for await (const part of req) { size += part.length; if (size > most) return null; parts.push(part); }
  return Buffer.concat(parts).toString("utf8");
}

/** `deps` go to the API as they are: tests pass readers that never leave the machine. */
export function makeServer(set, deps = {}) {
  const web = openWeb(set.web), { store, keys, folder } = openData(set.data);
  const files = openFiles({ folder, secret: keys.files, origin: set.origin }), signIn = openSignIn({ store, keys, origin: set.origin, secure: set.secure });
  const api = makeHandler({ jwks: keys.jwks, tableFor: async (sub) => personTable(store, sub), publicTable: nobody, signalsTable: nobody, embed: async () => null,
    filesFor: async (sub) => files.forPerson(sub), mediaFor: async () => null, letter: async () => {}, ...deps });
  const host = new URL(set.origin).host;
  const say = (res, status, error) => res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...(status === 413 ? { connection: "close" } : {}) }).end(JSON.stringify({ ok: false, error }));
  // Behind a proxy of your own the last address in the list is the one it saw; the ones before it are whatever the visitor wrote.
  const ipOf = (req) => (set.proxy && String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1).trim()) || req.socket.remoteAddress || "none";

  async function answer(req, res) {
    for (const [k, v] of Object.entries({ "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "same-origin", "cross-origin-opener-policy": "same-origin", "cross-origin-resource-policy": "same-origin",
      "permissions-policy": "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)", "content-security-policy": "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      ...(set.secure ? { "strict-transport-security": "max-age=31536000" } : {}) })) res.setHeader(k, v);
    let url;
    try { url = new URL(req.url, set.origin); } catch { return res.writeHead(400).end(); }
    const path = url.pathname;
    if (path === "/healthz") return res.writeHead(200, { "content-type": "text/plain", "cache-control": "no-store" }).end("ok");
    // Only our own name is answered. A page elsewhere that points its name at this computer gets nothing (DNS rebinding).
    if (req.headers.host !== host) return req.method === "GET" && !/^\/(?:api|files|oauth2)\//.test(path) ? res.writeHead(302, { location: `${set.origin}${path}`, "cache-control": "no-store" }).end() : say(res, 421, `Open this app at ${set.origin}`);

    if (path.startsWith("/api/")) {
      const route = path.slice(5);
      if (!/^[a-z-]+$/.test(route) || NOT_HERE.test(route)) return say(res, 400, "This is not part of the copy you run yourself.");
      const token = req.headers["x-fmw-token"];
      if (!(await signIn.holds(token))) return say(res, 401, "Sign in again.");   // before a body is read
      const body = req.method === "POST" ? await bodyOf(req, API_BYTES) : undefined;
      if (body === null) return say(res, 413, "That is too large.");
      const out = await api({ requestContext: { http: { method: req.method } }, rawPath: path, queryStringParameters: Object.fromEntries(url.searchParams), headers: { "x-fmw-token": token }, body });
      return res.writeHead(out.statusCode, out.headers).end(out.body);
    }
    if (path.startsWith("/files/")) return files.serve(req, res, url);
    if (path === "/oauth2/authorize" && req.method === "GET") return signIn.look(req, res, url);
    if ((path === "/oauth2/authorize" || path === "/oauth2/token") && req.method === "POST") {
      const text = await bodyOf(req, 8192);
      if (text === null) return say(res, 413, "That is too large.");
      const form = new URLSearchParams(text);
      return path.endsWith("token") ? signIn.token(res, form) : signIn.enter(req, res, form, ipOf(req));
    }
    if (path === "/logout" && req.method === "GET") return signIn.leave(req, res, url);
    return web(req, res, path);
  }

  const server = createServer({ headersTimeout: 15000, requestTimeout: 120000, maxHeaderSize: 16384 }, (req, res) => {
    answer(req, res).catch((err) => {
      if (!res.destroyed) console.error("server error", err?.name || "error");   // a name, never what was sent
      if (res.headersSent) res.destroy(); else say(res, 500, "That did not work. Try again.");
    });
  });
  const sweep = () => { try { store.sweep(); signIn.sweep(); } catch (err) { console.error("clean-up error", err?.name || "error"); } };
  sweep();
  const timer = setInterval(sweep, 3600 * 1000).unref();
  server.on("close", () => { clearInterval(timer); store.close(); });
  return { server, store, accounts: signIn.accounts };
}
