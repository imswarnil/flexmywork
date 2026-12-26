// The addresses a tool calls by itself, with no person there: register, token and revoke, and the two documents that
// say where they are. Public, so everything that can be refused is refused before AWS is asked anything. Answers
// are those of the standards (RFC 6749, 7009, 7591, 8414, 9728), and never 403 or 404 (CloudFront replaces those).
import { LIMITS } from "./limits.mjs";
import { isOurs, resourceMetadata, serverMetadata } from "./oauth.mjs";
import { hash, on } from "./credential.mjs";
import { register } from "./clients.mjs";
import { OAuthError, appWith, giveBack, ownToken, redeem, renew } from "./grants.mjs";
import { called } from "./usage.mjs";

const reply = (statusCode, obj, more) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", pragma: "no-cache", "x-content-type-options": "nosniff", ...more }, body: obj === undefined ? "" : JSON.stringify(obj) });
const fails = (error, error_description, status = 400, more) => reply(status, { error, error_description }, more);
const OFF = () => fails("temporarily_unavailable", "Connecting other tools is not switched on.");
const DOC = { "cache-control": "public, max-age=3600", pragma: undefined };
export const resourceDoc = () => reply(200, resourceMetadata(), DOC);
export const serverDoc = () => (on() ? reply(200, serverMetadata(), DOC) : OFF());

function bodyOf(event) {
  const text = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "");
  if (text.length > LIMITS.oauthBytes) throw new OAuthError("invalid_request", "That request is too large.");
  return text;
}
const typeOf = (event) => String(event.headers?.["content-type"] || "").split(";")[0].trim().toLowerCase();

/** The form, each field once (only `resource` may come more than once). */
function form(event) {
  if (typeOf(event) !== "application/x-www-form-urlencoded") throw new OAuthError("invalid_request", "Send application/x-www-form-urlencoded.");
  const p = new URLSearchParams(bodyOf(event)), f = {};
  for (const [k, v] of p) {
    if (k === "resource") { if (!isOurs(v)) throw new OAuthError("invalid_target", "resource is not an address of ours."); continue; }
    if (Object.hasOwn(f, k)) throw new OAuthError("invalid_request", `${k.slice(0, 40)} was sent twice.`);
    f[k] = v;
  }
  return f;
}

/** Who the tool says it is. One with a secret must prove it; for the others the id is only compared with the row. */
async function clientOf(event, f, tableFor) {
  const basic = String(event.headers?.authorization || "").match(/^Basic\s+([0-9A-Za-z+/=]+)$/i)?.[1];
  let id = f.client_id || undefined, secret = f.client_secret || undefined;
  if (basic) {
    const said = Buffer.from(basic, "base64").toString("utf8"), at = said.indexOf(":"), plain = (v) => { try { return decodeURIComponent(v.replace(/\+/g, " ")); } catch { return ""; } };
    if (secret !== undefined || (id !== undefined && id !== plain(said.slice(0, at)))) throw new OAuthError("invalid_request", "Say who you are in one way, not two.");
    id = plain(said.slice(0, at)); secret = plain(said.slice(at + 1)) || undefined;
  }
  const wrong = () => Object.assign(new OAuthError("invalid_client", "Unknown client, or a wrong secret.", 401), { basic: !!basic });
  if (!id || id.length > LIMITS.clientId) throw wrong();
  if (id.startsWith("fmw_app_")) { const app = await appWith(tableFor, id, secret); if (!app) throw wrong(); return { key: app.key, app }; }
  if (secret !== undefined) throw wrong();   // no other client has one
  return { key: hash(id) };
}

/** What a `scope` asks for: "write", "read", or nothing said. */
const wants = (scope) => { if (!scope) return undefined; const s = scope.split(/\s+/); return s.includes("write") ? "write" : s.includes("read") ? "read" : undefined; };

async function token(event, tableFor) {
  const f = form(event);
  if (!["authorization_code", "refresh_token", "client_credentials"].includes(f.grant_type)) throw new OAuthError(f.grant_type ? "unsupported_grant_type" : "invalid_request", "grant_type: authorization_code, refresh_token or client_credentials.");
  const client = await clientOf(event, f, tableFor);
  if (f.grant_type === "authorization_code") {
    if (!f.code || !f.code_verifier) throw new OAuthError("invalid_request", "code and code_verifier are needed.");
    return redeem(tableFor, { code: f.code, client, redirect: f.redirect_uri, verifier: f.code_verifier });
  }
  if (f.grant_type === "refresh_token") {
    if (!f.refresh_token) throw new OAuthError("invalid_request", "refresh_token is needed.");
    return renew(tableFor, { token: f.refresh_token, client, wants: wants(f.scope) });
  }
  if (!client.app) throw new OAuthError("unauthorized_client", "Only an app with a client secret can do this.");
  return ownToken(client.app, wants(f.scope));
}

function registerClient(event) {
  let body;
  try { body = JSON.parse(bodyOf(event)); } catch (err) { if (err instanceof OAuthError) throw err; }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new OAuthError("invalid_client_metadata", "Send the client's metadata as JSON.");
  const c = register(body);
  if (!c) throw new OAuthError("invalid_redirect_uri", `redirect_uris: 1 to ${LIMITS.redirectUris} full addresses, https, or http on localhost, with no fragment.`);
  // Nothing is kept, and no secret is given: whatever was asked for, this client proves itself with PKCE.
  return { client_id: c.id, client_id_issued_at: c.issued, client_name: c.name, redirect_uris: c.back, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "read write" };
}

/** POST /api/oauth/<what> */
export async function oauthApi(event, what, { tableFor }) {
  if (!["token", "register", "revoke"].includes(what)) return fails("invalid_request", "Unknown address.");
  if (event?.requestContext?.http?.method !== "POST") return reply(405, { error: "invalid_request", error_description: "Send a POST." }, { allow: "POST" });
  if (!on()) return OFF();
  try {
    let out;
    if (what === "register") out = reply(201, registerClient(event));
    else if (what === "token") out = reply(200, await token(event, tableFor));
    else {
      const f = form(event), client = await clientOf(event, f, tableFor);
      if (!f.token) throw new OAuthError("invalid_request", "token is needed.");
      await giveBack(tableFor, { token: f.token, client });
      out = reply(200, {});   // the same answer for a token we never knew
    }
    called(`oauth ${what}`);
    return out;
  } catch (err) {
    if (err instanceof OAuthError) return fails(err.error, err.message, err.status, err.basic ? { "www-authenticate": 'Basic realm="Flexmywork"' } : undefined);
    console.error("oauth error", what, err?.name || "error");
    return fails("server_error", "That did not work. Try again.", 500);
  }
}
