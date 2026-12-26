// What a person has let in, as rows in their own space (USER#<sub>). Only hashes of secrets are kept.
//
//   GRANT#<id>   one connection: the client, may it write, live access tokens, the refresh token and the one before it
//   CODE#<id>    the one-time code between the page and the tool, for a minute and a half
//   KEY#<id>     a personal API key
//   DEVAPP#<id>  an app the person made: its secret and its return addresses. GRANT#<the same id> with `own` holds
//                the tokens the app gets for its owner's own data (client_credentials)
//
// No tool can read these rows (mcp/gate.mjs names the kinds it opens). Reads here are the strong kind: a token
// works from the moment it is made, and stops from the moment it is taken away.
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { LIMITS } from "./limits.mjs";
import { SUPPORT_TABLE, keyOf } from "./scope.mjs";
import { bump, del, newId, all, patch, patchAtRev, put, sure } from "./store.mjs";
import { after, hash, mint, open, openApp, openSecret, proves, same } from "./credential.mjs";

/** An answer of the token endpoint that is not a token (RFC 6749, 5.2). */
export class OAuthError extends Error {
  constructor(error, description, status = 400) { super(description); this.name = "OAuthError"; this.error = error; this.status = status; }
}
const no = (why) => new OAuthError("invalid_grant", why);
const OVER = "This sign-in is over. Connect again.";
const now = () => Date.now(), seconds = () => Math.floor(Date.now() / 1000), iso = (ms) => new Date(ms).toISOString();
export const scopesOf = (write) => (write ? ["read", "write"] : ["read"]);

// ---- An account the team switched off ----
// The console leaves one row for that person in the table both APIs share (services/admin/src/accounts.mjs): { shut, at }.
// While `shut`, nothing of theirs opens. Let back in, everything made before `at` stays over: they connect again. So a key that
// got into wrong hands does not wake up with the account. An id begins with the time it was made.
const stopped = async (db, sub, id) => {
  const row = (await db.send(new GetCommand({ TableName: SUPPORT_TABLE, Key: keyOf(sub, "SHUT"), ConsistentRead: true }))).Item;
  return !!row && (row.shut !== false || id.slice(0, 19) <= String(row.at).replace(/[-:.]/g, ""));
};

const alive = (g) => !!g && (g.own === true || g.until > now());

/** One more access token on a grant. `keep` are other fields to write with it. Null when someone else wrote first. */
async function addAccess(db, sub, row, write, keep = {}) {
  if (await stopped(db, sub, row.id)) throw no(OVER);
  const exp = seconds() + LIMITS.accessSeconds, t = mint("at", { sub, id: row.id, exp });
  const access = [...(row.access || []).filter((a) => a.x > seconds()), { h: t.hash, x: exp, w: write }].slice(-LIMITS.liveTokens);
  const saved = await patchAtRev(db, sub, `GRANT#${row.id}`, { ...keep, access, ...(row.own ? { expiresAt: exp + 86400 } : {}) }, row.rev);
  return saved && { access_token: t.token, token_type: "Bearer", expires_in: LIMITS.accessSeconds, scope: scopesOf(write).join(" ") };
}
const refreshFor = () => { const until = now() + LIMITS.refreshSeconds * 1000; return { until, expiresAt: Math.floor(until / 1000) + 86400 }; };   // expiresAt: the row then deletes itself
const counted = async (db, sub) => { if (!(await bump(db, sub, "tokens", LIMITS.tokensPerDay))) throw new OAuthError("temporarily_unavailable", "Too many tokens today. Try again tomorrow.", 429); };

// ---- The code ----
export async function makeCode({ db, sub }, client, { redirect, challenge, write }) {
  const id = newId(), exp = seconds() + LIMITS.codeSeconds, code = mint("ac", { sub, id, exp });
  await put(db, sub, `CODE#${id}`, { id, h: code.hash, client: client.key, name: client.name, kind: client.kind, redirect, challenge, write, expiresAt: exp }, { fresh: true });
  return code.token;
}
/**
 * The code for tokens, once. The connection takes the code's own id, and is made only when none is there: that
 * decides who was first. A code that comes a second time undoes what the first one made, since one of the two
 * is not the tool the person let in.
 */
export async function redeem(tableFor, { code, client, redirect, verifier }) {
  const t = open(code, ["ac"]);
  if (!t) throw no("This code is wrong or too old. Connect again.");
  const { sub, id } = t, db = await tableFor(sub), row = await sure(db, sub, `CODE#${id}`);
  const undo = async () => { await del(db, sub, `CODE#${id}`); await del(db, sub, `GRANT#${id}`); return no("This code was used before. Connect again."); };
  if (!row) throw await undo();
  // a wrong answer does not use the code up: whoever holds it without the verifier cannot spoil it for the tool
  if (!same(t.hash, row.h) || !same(row.client, client.key)) throw no("This code was made for another client.");
  if (redirect !== undefined && redirect !== row.redirect) throw no("redirect_uri is not the one the code was sent to.");
  if (!proves(verifier, row.challenge)) throw no("code_verifier does not match.");
  const refresh = mint("rt", { sub, id }), at = iso(now());
  const grant = { id, client: row.client, name: row.name, kind: row.kind, write: row.write === true, refresh: refresh.hash, before: "", beforeAt: 0, ...refreshFor(), access: [], createdAt: at, lastUsedAt: at, rev: 1 };
  try { await put(db, sub, `GRANT#${id}`, grant, { fresh: true }); }
  catch (err) { if (err?.name === "ConditionalCheckFailedException") throw await undo(); throw err; }
  if (!(await del(db, sub, `CODE#${id}`))) throw await undo();   // it was taken back between our reading and here
  const out = await addAccess(db, sub, grant, grant.write);
  if (!out) throw no(OVER);
  return { ...out, refresh_token: refresh.token };
}

/**
 * A new access token for a refresh token, which is replaced each time. The one before it still works for a minute, for a
 * tool whose answer got lost or that asks twice at once: it gets the same replacement. Later than that it is
 * a copy in someone else's hands, or as good as one, and the connection ends.
 */
export async function renew(tableFor, { token, client, wants }) {
  const t = open(token, ["rt"]);
  if (!t) throw no(OVER);
  const { sub, id } = t, db = await tableFor(sub);
  for (let tries = 0; tries < 4; tries += 1) {
    const row = await sure(db, sub, `GRANT#${id}`);
    if (!alive(row) || row.own || !same(row.client, client.key)) throw no(OVER);
    if (wants === "write" && !row.write) throw new OAuthError("invalid_scope", "The person allowed reading only.");
    const next = after(token, t), first = same(t.hash, row.refresh), again = same(t.hash, row.before) && same(next.hash, row.refresh) && now() - row.beforeAt <= LIMITS.graceSeconds * 1000;
    if (!first && !again) { await del(db, sub, `GRANT#${id}`); throw no(OVER); }
    if (!tries) await counted(db, sub);
    const out = await addAccess(db, sub, row, row.write && wants !== "read", first ? { refresh: next.hash, before: t.hash, beforeAt: now(), ...refreshFor() } : {});
    if (out) return { ...out, refresh_token: next.token };
  }
  throw new OAuthError("temporarily_unavailable", "Try again.", 429);
}

/** The tool gives a token back (RFC 7009). A refresh token ends the connection, an access token only itself. An API key is its owner's to remove. */
export async function giveBack(tableFor, { token, client }) {
  const t = open(token, ["at", "rt"]);
  if (!t) return;
  const { sub, id } = t, db = await tableFor(sub);
  for (let tries = 0; tries < 4; tries += 1) {
    const row = await sure(db, sub, `GRANT#${id}`);
    if (!row || !same(row.client, client.key)) return;
    if (t.kind === "rt") { if (same(t.hash, row.refresh)) await del(db, sub, `GRANT#${id}`); return; }
    if (await patchAtRev(db, sub, `GRANT#${id}`, { access: row.access.filter((a) => !same(a.h, t.hash)) }, row.rev)) return;
  }
}

// ---- An app with a secret ----
/** Is this the secret of that app? Answers whose app it is, or null. A made-up secret never reaches AWS. */
export async function appWith(tableFor, clientId, secret) {
  const at = openApp(clientId), h = at && openSecret(clientId, secret);
  if (!h) return null;
  const db = await tableFor(at.sub), row = await sure(db, at.sub, `DEVAPP#${at.id}`);
  return row && same(h, row.h) && !(await stopped(db, at.sub, at.id)) ? { ...at, db, key: hash(clientId), name: row.name } : null;
}
/** A token for the app itself: its owner's own data, and nobody else's. */
export async function ownToken(app, wants) {
  const { db, sub, id } = app, sk = `GRANT#${id}`;
  await counted(db, sub);
  for (let tries = 0; tries < 4; tries += 1) {
    let row = await sure(db, sub, sk);
    if (!row) {
      row = { id, own: true, client: app.key, name: app.name, kind: "app", write: true, access: [], createdAt: iso(now()), rev: 1 };
      try { await put(db, sub, sk, row, { fresh: true }); } catch (err) { if (err?.name !== "ConditionalCheckFailedException") throw err; continue; }
    }
    const out = await addAccess(db, sub, row, wants !== "read");
    if (out) return out;
  }
  throw new OAuthError("temporarily_unavailable", "Try again.", 429);
}

// ---- A call ----
/**
 * Whose token this is and what it may do, or null. One row is read, in the space of the person the token names, and the
 * hash in it decides. Throws when AWS does not answer: that is not a wrong token, and must not look like one.
 */
export async function whoHas(tableFor, token) {
  const t = open(token, ["at", "pk"]);
  if (!t) return null;
  const { sub, id } = t, db = await tableFor(sub), sk = `${t.kind === "pk" ? "KEY#" : "GRANT#"}${id}`;
  const [row, off] = await Promise.all([sure(db, sub, sk), stopped(db, sub, id)]);
  if (off) return null;
  let write;
  if (t.kind === "pk") {
    if (!row || !same(t.hash, row.h) || (row.until && row.until <= now())) return null;
    write = row.write === true;
  } else {
    const hit = alive(row) && (row.access || []).find((a) => same(a.h, t.hash));
    if (!hit || hit.x <= seconds()) return null;
    write = hit.w === true && row.write === true;
  }
  if (!(now() - Date.parse(row.lastUsedAt || "") < 3600 * 1000)) {
    // `mustExist`: a call that is under way never brings back what the person just took away
    try { await patch(db, sub, sk, { lastUsedAt: iso(now()) }, { touch: false, mustExist: true }); } catch (err) { console.error("used error", err?.name || "error"); }
  }
  return { sub, write, source: row.kind === "claude" ? "claude" : "api" };
}

// ---- For the page, and the copy of everything ----
export const connectionWire = (g) => ({ id: g.id, name: g.name, kind: g.kind, scopes: scopesOf(g.write), createdAt: g.createdAt, lastUsedAt: g.lastUsedAt });
export const keyWire = (k) => ({ id: k.id, name: k.name, scopes: scopesOf(k.write), createdAt: k.createdAt, lastUsedAt: k.lastUsedAt, expiresAt: k.until ? iso(k.until) : undefined, end: k.end });
export const appWire = (a) => ({ clientId: a.clientId, name: a.name, redirectUris: a.redirectUris, createdAt: a.createdAt, end: a.end });
export async function letIn({ db, sub }) {
  const [grants, keys, apps] = await Promise.all(["GRANT#", "KEY#", "DEVAPP#"].map((p) => all(db, sub, p, Infinity, { ConsistentRead: true })));
  return { connections: grants.filter((g) => alive(g) && !g.own).map(connectionWire), keys: keys.map(keyWire), apps: apps.map(appWire) };
}
/** Before an account is removed: every way in is shut first, so nothing is written behind the broom. */
export async function shutAll({ db, sub }) {
  for (const p of ["CODE#", "DEVAPP#", "GRANT#", "KEY#"]) {
    const rows = await all(db, sub, p, Infinity, { ConsistentRead: true });
    for (let i = 0; i < rows.length; i += 25) await Promise.all(rows.slice(i, i + 25).map((r) => del(db, sub, r.sk)));
  }
}
