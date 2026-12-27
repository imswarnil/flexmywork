// Checks a sign-in token from the Flexmywork user pool (Cognito). No library: the pool's public keys
// are fetched once and kept while the function stays warm. A token is trusted only when its signature,
// issuer, kind, audience and expiry are all right. Returns the claims, or null. Never throws, never logs a token.
import { createPublicKey, verify as verifySignature } from "node:crypto";

const REGION = process.env.POOL_REGION || "ap-south-1";
const POOL = process.env.POOL_ID || "ap-south-1_UdlcFcDxy";
export const ISSUER = `https://cognito-idp.${REGION}.amazonaws.com/${POOL}`;
// identifiers, not secrets
export const APP_CLIENT = process.env.APP_CLIENT || "7anptoo7senphlgv70ihs3a2a8";   // staging has a client of its own, so its sign-ins open nothing in production
export const ADMIN_CLIENT = "4qllilp2co4vql63natav7vftp";

let keys = null, fetchedAt = 0;
async function poolKeys() {
  if (keys && Date.now() - fetchedAt < 6 * 3600 * 1000) return keys;
  const res = await fetch(`${ISSUER}/.well-known/jwks.json`, { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error("keys");
  keys = (await res.json()).keys || []; fetchedAt = Date.now();
  return keys;
}
const part = (s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

/** `clients`: the app ids this token may have been made for. `jwks`: only tests pass this. */
export async function checkToken(token, { clients, jwks } = {}) {
  try {
    if (typeof token !== "string" || token.length > 4096) return null;
    const [h, p, s, extra] = token.split(".");
    if (!h || !p || !s || extra !== undefined) return null;
    const head = part(h), claims = part(p);
    if (head.alg !== "RS256") return null;
    const jwk = (jwks || await poolKeys()).find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const ok = verifySignature("RSA-SHA256", Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(s, "base64url"));
    if (!ok) return null;
    if (claims.iss !== ISSUER || claims.token_use !== "id") return null;
    if (!clients?.includes(claims.aud)) return null;
    if (!(claims.exp * 1000 > Date.now()) || typeof claims.sub !== "string") return null;
    return claims;
  } catch { return null; }
}
