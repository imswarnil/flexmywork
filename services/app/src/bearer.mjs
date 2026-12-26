// Checks the token the Claude connector sends: an access token or an ID token from the Flexmywork user
// pool, made for the connector's own client id, or for Claude's own (oauth.mjs), and no other. The same approach as services/api/src/token.mjs
// (no library, the pool's public keys kept while the function stays warm), written beside it because that
// one takes ID tokens only. Returns the claims, or null. Never throws, never logs a token.
import { createPublicKey, verify as verifySignature } from "node:crypto";
import { ISSUER } from "../../api/src/token.mjs";
import { CLAUDE_CLIENTS, RESOURCE } from "./oauth.mjs";

let keys = null, fetchedAt = 0;
async function poolKeys() {
  if (keys && Date.now() - fetchedAt < 6 * 3600 * 1000) return keys;
  const res = await fetch(`${ISSUER}/.well-known/jwks.json`, { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error("keys");
  keys = (await res.json()).keys || []; fetchedAt = Date.now();
  return keys;
}
const part = (s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

const slash = (v) => String(v).replace(/\/$/, "");
/** An access token made in someone's name says so in `aud`. When it does, that must be us (RFC 8707). */
const forUs = (aud) => aud === undefined || (Array.isArray(aud) ? aud : [aud]).some((a) => slash(a) === RESOURCE);

/** `client`: the connector's client id; with none, nothing is accepted. `jwks`: only tests pass this. */
export async function checkBearer(token, { client, jwks } = {}) {
  try {
    if (!client || typeof token !== "string" || token.length > 4096) return null;
    const [h, p, s, extra] = token.split(".");
    if (!h || !p || !s || extra !== undefined) return null;
    const head = part(h), claims = part(p);
    if (head.alg !== "RS256") return null;
    const jwk = (jwks || await poolKeys()).find((k) => k.kid === head.kid);
    if (!jwk) return null;
    if (!verifySignature("RSA-SHA256", Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(s, "base64url"))) return null;
    if (claims.iss !== ISSUER) return null;
    // an access token names its client in `client_id`, an ID token in `aud`
    const madeFor = claims.token_use === "access" ? claims.client_id : claims.token_use === "id" ? claims.aud : null;
    if (typeof madeFor !== "string" || (madeFor !== client && !CLAUDE_CLIENTS.includes(madeFor))) return null;
    if (claims.token_use === "access" && !forUs(claims.aud)) return null;
    if (!(claims.exp * 1000 > Date.now()) || typeof claims.sub !== "string") return null;
    return claims;
  } catch { return null; }
}
