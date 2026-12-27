// Signing in to a copy you run yourself. It speaks the part of the sign-in the app already knows (a code, exchanged
// once, with PKCE), so the app needs no change. There is no sign-up: accounts are made with user.mjs, on the server.
//
//   GET  /oauth2/authorize   the page that asks for the email and the password
//   POST /oauth2/authorize   checks them, then sends the person back to the app with a code that works once
//   POST /oauth2/token       the code, and proof that the same browser asked for it, for a token
//   GET  /logout             ends the session. Every token made from it stops working at once
//
// Passwords are kept as scrypt hashes, sessions as SHA-256 hashes. Nothing here is ever logged.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, randomUUID, scrypt, sign, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { ISSUER, checkToken } from "../../services/api/src/token.mjs";
import { CLIENT } from "./settings.mjs";
import { signInPage, sorryPage } from "./pages.mjs";

const SESSION_SECONDS = 7 * 86400, TOKEN_SECONDS = 12 * 3600, CODE_MS = 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000, TRIES = { pair: 5, address: 20, account: 50 };   // wrong passwords in 15 minutes
const COST = { N: 2 ** 16, r: 8, p: 2, maxmem: 128 * 1024 * 1024 }, WAITING = 10;
export const PASSWORD = { min: 10, max: 200 };

const hash = (text) => createHash("sha256").update(text).digest("base64url");
const random = () => randomBytes(32).toString("base64url");
const seconds = () => Math.floor(Date.now() / 1000);
const derive = promisify(scrypt);
export const emailOf = (v) => { const e = String(v ?? "").trim().toLowerCase(); return e.length <= 160 && /^[^\s@]+@[^\s@]+$/.test(e) ? e : ""; };

/** The key that signs tokens and the secret that seals file addresses. Made on the first start, readable by the owner only. */
export function openKeys(folder) {
  const file = join(folder, "keys.json");
  if (!existsSync(file)) {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    writeFileSync(file, JSON.stringify({ kid: randomBytes(8).toString("hex"), jwk: privateKey.export({ format: "jwk" }), files: random() }), { mode: 0o600, flag: "wx" });
  }
  chmodSync(file, 0o600);
  const { kid, jwk, files } = JSON.parse(readFileSync(file, "utf8")), key = createPrivateKey({ key: jwk, format: "jwk" });
  return { kid, key, files, jwks: [{ ...createPublicKey(key).export({ format: "jwk" }), kid }] };
}

// One password is worked out at a time: each takes 64 MB, and a small server should not be brought down by a queue of guesses.
let line = Promise.resolve(), waiting = 0;
const inTurn = (work) => { const mine = line.then(work); waiting += 1; line = mine.then(() => {}, () => {}).finally(() => { waiting -= 1; }); return mine; };
const stretch = (password, salt, { N, r, p } = COST) => inTurn(() => derive(password.normalize("NFKC"), salt, 32, { ...COST, N, r, p }));
async function hashPassword(password) {
  if (typeof password !== "string" || password.length < PASSWORD.min || password.length > PASSWORD.max) throw new Error(`A password has ${PASSWORD.min} to ${PASSWORD.max} characters.`);
  const salt = randomBytes(16);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), (await stretch(password, salt)).toString("base64url")].join("$");
}
async function samePassword(password, kept) {
  const [, N, r, p, salt, key] = kept.split("$");
  return timingSafeEqual(Buffer.from(key, "base64url"), await stretch(password, Buffer.from(salt, "base64url"), { N: +N, r: +r, p: +p }));
}
// Checked when no account has the email, so that a wrong email takes as long as a wrong password.
const NOBODY = ["scrypt", COST.N, COST.r, COST.p, randomBytes(16).toString("base64url"), randomBytes(32).toString("base64url")].join("$");

/** The accounts themselves. user.mjs uses this from the command line; the server only reads. */
export function openAccounts(store) {
  const { db } = store;
  db.exec(`CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, created TEXT NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE, ends INTEGER NOT NULL) STRICT`);
  const byEmail = db.prepare("SELECT * FROM accounts WHERE email = ?");
  const need = (email) => { const a = byEmail.get(emailOf(email)); if (!a) throw new Error("There is no account with that email."); return a; };
  return {
    list: () => db.prepare("SELECT email, created FROM accounts ORDER BY created").all(),
    find: (email) => byEmail.get(emailOf(email)),
    async add(email, password) {
      const clean = emailOf(email);
      if (!clean) throw new Error("That is not an email address.");
      if (byEmail.get(clean)) throw new Error("There is already an account with that email.");
      const a = { id: randomUUID(), email: clean, password: await hashPassword(password), created: new Date().toISOString() };
      db.prepare("INSERT INTO accounts (id, email, password, created) VALUES (?, ?, ?, ?)").run(a.id, a.email, a.password, a.created);
      return a.id;
    },
    /** A new password also ends every session. */
    async password(email, password) {
      const a = need(email), next = await hashPassword(password);
      store.whole(() => { db.prepare("UPDATE accounts SET password = ? WHERE id = ?").run(next, a.id); db.prepare("DELETE FROM sessions WHERE account = ?").run(a.id); });
    },
    remove(email) { const a = need(email); db.prepare("DELETE FROM accounts WHERE id = ?").run(a.id); return a.id; },
  };
}

export function openSignIn({ store, keys, origin, secure }) {
  const accounts = openAccounts(store), home = `${origin}/`, COOKIE = secure ? "__Host-fmw" : "fmw";
  const sql = {
    start: store.db.prepare("INSERT INTO sessions (hash, account, ends) VALUES (?, ?, ?)"),
    get: store.db.prepare("SELECT s.hash, s.ends, a.id, a.email FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.hash = ? AND s.ends > ?"),
    end: store.db.prepare("DELETE FROM sessions WHERE hash = ?"),
    old: store.db.prepare("DELETE FROM sessions WHERE ends <= ?"),
  };
  const session = (h) => (h ? sql.get.get(h, seconds()) : undefined);
  const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
  const kept = (req) => { const v = String(req.headers.cookie || "").split(/; */).find((c) => c.startsWith(`${COOKIE}=`)); return v ? hash(v.slice(COOKIE.length + 1)) : ""; };

  // ---- Wrong passwords, counted in memory. Only what is wrong counts, and it is forgotten after the window ----
  const wrong = new Map();   // what -> { n, until }
  const names = (email, ip) => [[`pair ${ip} ${hash(email)}`, TRIES.pair], [`address ${ip}`, TRIES.address], [`account ${hash(email)}`, TRIES.account]];
  const tooMany = (email, ip) => names(email, ip).some(([k, max]) => { const w = wrong.get(k); return w && w.until > Date.now() && w.n >= max; });
  // Counted before the password is checked, and given back when it was right: guesses sent at the same moment all count.
  function count(email, ip) {
    if (wrong.size > 10000) for (const [k, w] of wrong) if (w.until <= Date.now()) wrong.delete(k);
    if (wrong.size > 50000) wrong.clear();
    for (const [k] of names(email, ip)) { const w = wrong.get(k); if (w && w.until > Date.now()) w.n += 1; else wrong.set(k, { n: 1, until: Date.now() + WINDOW_MS }); }
  }
  const uncount = (email, ip) => { const [pair, ...rest] = names(email, ip); wrong.delete(pair[0]); for (const [k] of rest) { const w = wrong.get(k); if (w) w.n -= 1; } };

  // ---- Codes: in memory, for a minute, once ----
  const codes = new Map();
  function codeFor(h, q) {
    for (const [k, c] of codes) if (c.until <= Date.now()) codes.delete(k);
    const code = random();
    codes.set(code, { hash: h, challenge: q.code_challenge, until: Date.now() + CODE_MS });
    return `${home}?${new URLSearchParams({ code, state: q.state })}`;
  }

  /** The app's own question, or null. The way back is compared letter by letter, and a wrong question never sends anyone anywhere. */
  function asked(q) {
    const g = (k) => q.get(k) ?? "";
    const ok = g("response_type") === "code" && g("client_id") === CLIENT && g("redirect_uri") === home && g("code_challenge_method") === "S256" && /^[A-Za-z0-9_-]{43}$/.test(g("code_challenge")) && /^[A-Za-z0-9_-]{16,200}$/.test(g("state"));
    return ok ? Object.fromEntries(["response_type", "client_id", "redirect_uri", "code_challenge_method", "code_challenge", "state"].map((k) => [k, g(k)])) : null;
  }
  const page = (res, status, html, headers = {}) => { res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...headers }).end(html); };
  const go = (res, to, headers = {}) => { res.writeHead(303, { location: to, "cache-control": "no-store", ...headers }).end(); };
  const json = (res, status, body) => { res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(body)); };

  return {
    accounts,
    sweep: () => sql.old.run(seconds()),

    look(req, res, url) {
      const q = asked(url.searchParams);
      if (!q) return page(res, 400, sorryPage("This sign-in link is not complete. Open the app and press sign in again."));
      const s = session(kept(req));
      return s ? go(res, codeFor(s.hash, q)) : page(res, 200, signInPage(q));
    },

    /** `form` is what was sent; `ip` the visitor's address. */
    async enter(req, res, form, ip) {
      const q = asked(form);
      // a form on another site must not sign anyone in here
      if (!q || req.headers.origin !== origin) return page(res, 400, sorryPage("This sign-in did not start here. Open the app and press sign in again."));
      const email = emailOf(form.get("email")), password = (form.get("password") ?? "").slice(0, PASSWORD.max + 1);
      if (tooMany(email, ip) || waiting >= WAITING) return page(res, 429, signInPage(q, { email, problem: "Too many tries. Wait 15 minutes, then try again." }), { "retry-after": "900" });
      count(email, ip);
      const account = email ? accounts.find(email) : undefined, right = await samePassword(password, account?.password ?? NOBODY);
      if (!account || !right) return page(res, 401, signInPage(q, { email, problem: "The email or the password is not right." }));
      uncount(email, ip);
      const value = random();
      try { sql.start.run(hash(value), account.id, seconds() + SESSION_SECONDS); }
      catch { return page(res, 401, signInPage(q, { email, problem: "The email or the password is not right." })); }   // removed a moment ago
      return go(res, codeFor(hash(value), q), { "set-cookie": cookie(value, SESSION_SECONDS) });
    },

    token(res, form) {
      const code = form.get("code") ?? "", c = codes.get(code), verifier = form.get("code_verifier") ?? "";
      codes.delete(code);   // one try, right or wrong
      const ok = c && c.until > Date.now() && form.get("grant_type") === "authorization_code" && form.get("client_id") === CLIENT && form.get("redirect_uri") === home
        && /^[A-Za-z0-9._~-]{43,128}$/.test(verifier) && hash(verifier) === c.challenge;
      const s = ok ? session(c.hash) : undefined;
      if (!s) return json(res, 400, { error: "invalid_grant" });
      const iat = seconds(), exp = Math.min(iat + TOKEN_SECONDS, s.ends);
      const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const body = `${part({ alg: "RS256", kid: keys.kid })}.${part({ iss: ISSUER, aud: CLIENT, token_use: "id", sub: s.id, email: s.email, sid: s.hash, iat, exp })}`;
      return json(res, 200, { id_token: `${body}.${sign("RSA-SHA256", Buffer.from(body), keys.key).toString("base64url")}`, token_type: "Bearer", expires_in: exp - iat });
    },

    leave(req, res, url) {
      if (url.searchParams.get("client_id") !== CLIENT || url.searchParams.get("logout_uri") !== home) return page(res, 400, sorryPage("This link is not complete."));
      sql.end.run(kept(req));
      return go(res, home, { "set-cookie": cookie("", 0) });
    },

    /** Is this token ours, and is its session still open? The app API checks the token again itself. */
    async holds(token) {
      const claims = await checkToken(token, { clients: [CLIENT], jwks: keys.jwks });
      return !!claims && typeof claims.sid === "string" && session(claims.sid)?.id === claims.sub;
    },
  };
}
