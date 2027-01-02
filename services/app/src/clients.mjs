// Who is asking to be let in, and where a person may be sent back to. Four kinds of client:
//
//   Claude          its two published client documents, written down here; and the older client id people may have pasted
//   a document      the client id is an https address of a public document about the client (read by fetch.mjs)
//   registered      POST oauth/register keeps nothing: the client id is what was registered, sealed by us
//   a person's app  made in Flexmywork (DEVAPP# in its owner's rows), with a client secret
//
// The rule that matters: a person is sent back only to an address the client gave us beforehand, compared letter
// by letter. The one exception is the port of an address on the person's own computer (RFC 8252).
import net from "node:net";
import { LIMITS } from "./limits.mjs";
import { Refused, oneLine } from "./check.mjs";
import { bump, sure } from "./store.mjs";
import { checkUrl } from "./fetch.mjs";
import { hash, same, seal, openApp } from "./credential.mjs";

const BACK = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"];
/** Claude (web, desktop, phone), then Claude Code. Read from the two documents on 26 December 2026. */
export const CLAUDE_CLIENTS = Object.freeze({
  "https://claude.ai/oauth/mcp-oauth-client-metadata": { name: "Claude", back: BACK },
  "https://claude.ai/oauth/claude-code-client-metadata": { name: "Claude Code", back: ["http://localhost/callback", "http://127.0.0.1/callback"] },
});
/** The client the connector had in the user pool. Only its id lives on, as another name for Claude. */
const claude = (id) => (Object.hasOwn(CLAUDE_CLIENTS, id) ? CLAUDE_CLIENTS[id] : process.env.CONNECTOR_CLIENT && id === process.env.CONNECTOR_CLIENT ? { name: "Claude", back: BACK } : null);

/**
 * Apps that open their own kind of address. Another program on the computer could claim the same kind, and then
 * it would get the code. It could not use it: PKCE is always required, and the verifier never left the app that
 * asked. So it is as safe as an address on localhost. A short list, so that `javascript:` and the like can never be one.
 */
const SCHEMES = ["cursor:", "vscode:", "vscode-insiders:"];
const LOOPBACK = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?(\/[^#]*)?$/;
const noPort = (uri) => { const m = uri.match(LOOPBACK); return m ? `http://${m[1]}${m[2] || "/"}` : null; };

/** May this be an address to send people back to at all? It must already be written the one way a browser reads it. */
export function goodRedirect(uri) {
  if (typeof uri !== "string" || uri.length > LIMITS.redirectLength || !/^[\x21-\x7e]+$/.test(uri) || /[\\#"<>]/.test(uri)) return false;
  let u;
  try { u = new URL(uri); } catch { return false; }
  if ((u.href !== uri && u.href !== `${uri}/`) || u.username || u.password || ["code", "state", "iss", "error"].some((k) => u.searchParams.has(k))) return false;
  if (u.protocol === "https:") return u.hostname.includes(".") && !net.isIP(u.hostname.replace(/^\[|\]$/g, ""));
  return u.protocol === "http:" ? LOOPBACK.test(uri) : SCHEMES.includes(u.protocol) && !!u.host;
}
const allowed = (uri, back) => goodRedirect(uri) && (back.includes(uri) || (noPort(uri) !== null && back.some((b) => noPort(b) === noPort(uri))));
/** A list of them, each once, or null. */
export function redirects(list, { min = 1 } = {}) {
  if (!Array.isArray(list) || list.length < min || list.length > LIMITS.redirectUris || !list.every(goodRedirect)) return null;
  return [...new Set(list)];
}
const hostOf = (uri) => { const u = new URL(uri); return u.protocol === "https:" ? u.host : u.protocol === "http:" ? "localhost" : u.protocol.slice(0, -1); };

const TAKEN = /claude|anthropic|flex\W*my\W*work/i;
/** Does a name borrow one the person trusts? */
export const borrowed = (name) => TAKEN.test(name.normalize("NFKC"));
/** Names only their own site may use: whoever calls itself ChatGPT and sends people elsewhere is shown by its address. */
const THEIRS = [[/chat\W*gpt|open\W*ai/i, /(^|\.)(chatgpt|openai)\.com$/], [/gemini|google/i, /(^|\.)google\.com$/], [/copilot|microsoft/i, /(^|\.)(microsoft\.com|vscode\.dev)$/]];
const pretends = (name, host) => THEIRS.some(([says, at]) => says.test(name.normalize("NFKC")) && host !== "localhost" && !at.test(host));
/** A name a stranger chose: one line, no unseen characters, and never Claude's or ours. */
function shown(name, host) {
  const line = typeof name === "string" ? name.normalize("NFKC").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "").replace(/\s+/g, " ").trim().slice(0, LIMITS.clientName) : "";
  return line && !borrowed(line) && !pretends(line, host) ? line : host === "localhost" ? "An app on this computer" : host;
}

// ---- Registered: nothing is stored ----
/** A client id that carries its own name and addresses. `null` when the addresses are not ones we take. */
export function register({ client_name, redirect_uris }) {
  const back = redirects(redirect_uris);
  if (!back) return null;
  const name = shown(client_name, hostOf(back[0])), issued = Math.floor(Date.now() / 1000);
  const said = Buffer.from(JSON.stringify({ n: name, r: back, t: issued })).toString("base64url");
  return { id: `fmw_dc_${said}.${seal("client", said)}`, name, back, issued };
}
function registered(id) {
  const m = id.match(/^fmw_dc_([0-9A-Za-z_-]+)\.([0-9A-Za-z_-]{43})$/);
  if (!m || !same(seal("client", m[1]), m[2])) return null;   // changed, or not ours: it is not even read
  const { n, r } = JSON.parse(Buffer.from(m[1], "base64url").toString("utf8"));
  return { name: n, back: r };
}

// ---- A document ----
const kept = new Map();   // address -> { doc, until }, so that looking and answering read it once
const NOT_READ = "We could not read who this app is. Start again from the app, or ask its maker.";
async function document(ctx, id) {
  const hit = kept.get(id);
  if (hit && hit.until > Date.now()) return hit.doc;
  let u;
  try { u = checkUrl(id); } catch { throw new Refused(NOT_READ); }
  if (u.href !== id || u.pathname === "/") throw new Refused(NOT_READ);
  if (!(await bump(ctx.db, ctx.sub, "clientDocs", LIMITS.clientDocsPerDay))) throw new Refused("Too many apps looked at today. Try again tomorrow.", 429);
  let d;
  try { d = JSON.parse((await ctx.deps.fetchDocument(id)).text); } catch { throw new Refused(NOT_READ); }
  // It must be about itself, and a client we can serve this way: one that proves itself with PKCE alone, or says it also can. ChatGPT
  // would rather sign its requests, and lists "none" beside it; it picks what our metadata offers.
  const alone = d && (["none", undefined].includes(d.token_endpoint_auth_method) || (Array.isArray(d.token_endpoint_auth_methods_supported) && d.token_endpoint_auth_methods_supported.includes("none")));
  if (!d || typeof d !== "object" || d.client_id !== id || !Array.isArray(d.redirect_uris) || d.client_secret !== undefined || !alone) throw new Refused(NOT_READ);
  const doc = { name: shown(d.client_name, u.hostname), host: u.hostname, back: d.redirect_uris.filter(goodRedirect).slice(0, 20) };
  if (kept.size >= 100) kept.clear();
  kept.set(id, { doc, until: Date.now() + 5 * 60 * 1000 });
  return doc;
}

const UNKNOWN = "We do not know this app. Start again from the app you want to connect.";
const ELSEWHERE = "This app asked to send you to an address it did not register. We stopped here. Nothing was shared.";
/**
 * The client behind an id, when `redirect` is one of its addresses. Throws Refused otherwise: with a wrong client or a
 * wrong address nobody is ever sent anywhere. `ctx` is the signed-in person. `key` is what rows keep of the id.
 */
export async function clientFor(ctx, id, redirect) {
  if (typeof id !== "string" || !id || id.length > LIMITS.clientId || typeof redirect !== "string") throw new Refused(UNKNOWN);
  const found = (name, host, kind) => ({ name, host, kind, known: kind === "claude", key: hash(id) });
  if (!goodRedirect(redirect)) throw new Refused(ELSEWHERE);
  const known = claude(id);
  if (known && allowed(redirect, known.back)) return found(known.name, hostOf(redirect), "claude");
  if (id.startsWith("fmw_app_")) {
    const at = openApp(id), row = at && await sure(await ctx.tableFor(at.sub), at.sub, `DEVAPP#${at.id}`);
    if (!row) throw new Refused(UNKNOWN);
    if (!allowed(redirect, row.redirectUris)) throw new Refused(ELSEWHERE);
    return found(row.name, hostOf(redirect), "app");
  }
  if (id.startsWith("fmw_dc_")) {
    const c = registered(id);
    if (!c) throw new Refused(UNKNOWN);
    if (!allowed(redirect, c.back)) throw new Refused(ELSEWHERE);
    // every address it may use is Claude's own, so whoever registered it, only Claude can get the code
    return c.back.every((b) => BACK.includes(b)) ? found("Claude", hostOf(redirect), "claude") : found(c.name, hostOf(redirect), "other");
  }
  if (!id.startsWith("https://")) throw new Refused(UNKNOWN);
  const doc = await document(ctx, id);   // also when Claude's own document has an address we have not written down yet
  if (!allowed(redirect, doc.back)) throw new Refused(ELSEWHERE);
  return known ? found(known.name, hostOf(redirect), "claude") : found(doc.name, doc.host, "other");
}

/** What a person types when they make an app of their own. */
export function appFields(body) {
  const name = oneLine(body.name ?? "", LIMITS.clientName, "The name");
  if (!name) throw new Refused("Give the app a name.");
  if (borrowed(name)) throw new Refused("Pick a name without Claude, Anthropic or Flexmywork in it, so nobody mistakes your app for one of those.");
  const redirectUris = redirects(body.redirectUris ?? [], { min: 0 });
  if (!redirectUris) throw new Refused(`Return addresses: up to ${LIMITS.redirectUris}, each a full https address, or http://localhost on your own computer, with no # in it.`);
  return { name, redirectUris };
}
