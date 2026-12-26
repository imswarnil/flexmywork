// The strings we give out so that other tools can call us: how each is made, and what can be told from one
// before AWS is asked anything. Every credential reads
//
//   fmw_<kind>_<whose, base64url>_<row id>_<ends, base 36 seconds, 0 for never>_<secret, 43><seal, 16>
//
// It says whose it is because a person's rows are reached only through scope.tableFor(sub): there is no list
// of tokens to look in. That part is a claim and no more. `seal` is made with the server's own secret over
// everything before it, so a string we did not make is turned away here, cheaply, and never makes AWS sign
// anyone in. What decides is the row: it holds a SHA-256 of the whole string (grants.mjs).
//
// OAUTH_SECRET is a setting of the function (infra/create-oauth.sh). Without it nothing is made or accepted.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { SUB } from "./scope.mjs";
import { ID } from "./store.mjs";

const secret = () => { const s = process.env.OAUTH_SECRET || ""; return s.length >= 32 ? s : ""; };
/** Is any of this switched on? */
export const on = () => !!secret();

export const hash = (text) => createHash("sha256").update(text).digest("hex");
export const same = (a, b) => { const x = Buffer.from(typeof a === "string" ? a : ""), y = Buffer.from(typeof b === "string" ? b : ""); return x.length > 0 && x.length === y.length && timingSafeEqual(x, y); };
/** Something only this server can make from a text. `what` keeps one use apart from another. */
export function seal(what, text, as = "base64url") {
  if (!on()) throw new Error("no secret");
  return createHmac("sha256", secret()).update(`${what}\n${text}`).digest(as);
}
const short = (what, text) => seal(what, text, "hex").slice(0, 16);
const random = () => randomBytes(32).toString("base64url");   // 256 bits, 43 characters

const whose = (sub) => Buffer.from(sub).toString("base64url");
const person = (text) => { const sub = Buffer.from(text, "base64url").toString("latin1"); return SUB.test(sub) && whose(sub) === text ? sub : null; };

/** at: access token. rt: refresh token. ac: the one-time code. pk: a personal API key. `exp` in seconds, 0 for never. */
export function mint(kind, { sub, id, exp = 0, from = random() }) {
  const body = `fmw_${kind}_${whose(sub)}_${id}_${exp.toString(36)}_${from}`, token = body + short("credential", body);
  return { token, hash: hash(token), end: token.slice(-4) };
}
const SHAPE = /^(fmw_(at|rt|ac|pk)_([0-9A-Za-z]{11,88})_(\d{8}T\d{9}Z-[0-9a-f]{12})_([0-9a-z]{1,8})_[0-9A-Za-z_-]{43})([0-9a-f]{16})$/;
/** What a string of ours says, or null: another shape, another kind, not sealed by us, or over. */
export function open(token, kinds) {
  const m = on() && typeof token === "string" && token.length <= 300 && token.match(SHAPE);
  if (!m || !kinds.includes(m[2]) || !same(short("credential", m[1]), m[6])) return null;
  const sub = person(m[3]), exp = parseInt(m[5], 36);
  return sub && (exp === 0 || exp * 1000 > Date.now()) ? { kind: m[2], sub, id: m[4], exp, hash: hash(token) } : null;
}
/** The refresh token after this one. Worked out, not drawn, so a client that asks twice gets the same one twice. */
export const after = (token, { sub, id }) => mint("rt", { sub, id, from: seal("refresh", token) });

/** A developer app's client id says who owns it, and is sealed the same way. Its secret is tied to it. */
export const appId = (sub, id) => { const body = `fmw_app_${whose(sub)}_${id}`; return `${body}_${short("app", body)}`; };
export function openApp(clientId) {
  const m = on() && typeof clientId === "string" && clientId.length <= 200 && clientId.match(/^(fmw_app_([0-9A-Za-z]{11,88})_(\d{8}T\d{9}Z-[0-9a-f]{12}))_([0-9a-f]{16})$/);
  if (!m || !same(short("app", m[1]), m[4])) return null;
  const sub = person(m[2]);
  return sub ? { sub, id: m[3] } : null;
}
export function mintSecret(clientId) {
  const from = random(), token = `fmw_cs_${from}${short("secret", `${clientId}\n${from}`)}`;
  return { token, hash: hash(token), end: token.slice(-4) };
}
export function openSecret(clientId, token) {
  const m = on() && typeof token === "string" && token.match(/^fmw_cs_([0-9A-Za-z_-]{43})([0-9a-f]{16})$/);
  return m && same(short("secret", `${clientId}\n${m[1]}`), m[2]) ? hash(token) : null;
}

/** PKCE, S256 only: does this verifier belong to that challenge? */
export const proves = (verifier, challenge) => typeof verifier === "string" && /^[0-9A-Za-z._~-]{43,128}$/.test(verifier) && same(createHash("sha256").update(verifier).digest("base64url"), challenge);
