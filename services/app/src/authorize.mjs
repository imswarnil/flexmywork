// What a signed-in person decides about other tools: the page a tool sends them to (`/authorize`), and the list of
// what they let in, with their API keys and their own apps. These are ordinary routes of the app: the person
// comes from the app's own sign-in, never from the tool. Contract: API.md, "Other tools".
import { LIMITS } from "./limits.mjs";
import { Refused, oneLine } from "./check.mjs";
import { ID, bump, count, del, newId, patch, put } from "./store.mjs";
import { ISSUER, isOurs } from "./oauth.mjs";
import { on, mint, appId, openApp, mintSecret } from "./credential.mjs";
import { clientFor, appFields } from "./clients.mjs";
import { makeCode, scopesOf, letIn, keyWire, appWire } from "./grants.mjs";

const needOn = () => { if (!on()) throw new Refused("Connecting other tools is not switched on yet."); };
const today = async ({ db, sub }, what, max, line) => { if (!(await bump(db, sub, what, max))) throw new Refused(line, 429); };

/** The scopes in a request: reading always, writing when it is asked for. No scope at all asks for both. */
const wantsWrite = (scope) => scope === undefined || scope === "" || String(scope).split(/\s+/).includes("write");
/** The scopes a person ticked. */
function ticked(v) {
  if (!Array.isArray(v) || !v.length || v.some((s) => !["read", "write"].includes(s))) throw new Refused("Pick what it may do: read, or read and write.");
  return v.includes("write");
}

const INCOMPLETE = "This app's request is not complete, so we stopped here. Start again from the app.";
/**
 * Checks a request as the tool sent it. Anything wrong is a line on our own page: we never send a person on with an error
 * unless they pressed No, so our address cannot be used to bounce people to someone else's.
 */
async function asked(ctx, b) {
  needOn();
  const client = await clientFor(ctx, b.client_id, b.redirect_uri);
  if (b.response_type !== "code" || b.code_challenge_method !== "S256" || typeof b.code_challenge !== "string" || !/^[0-9A-Za-z_-]{43}$/.test(b.code_challenge)) throw new Refused(INCOMPLETE);
  if ((b.state !== undefined && (typeof b.state !== "string" || b.state.length > LIMITS.stateLength)) || (b.scope !== undefined && (typeof b.scope !== "string" || b.scope.length > 500))) throw new Refused(INCOMPLETE);
  if (b.resource !== undefined && b.resource !== "" && !isOurs(b.resource)) throw new Refused("This app asked for a sign-in to something that is not Flexmywork. We stopped here.");
  return { client, write: wantsWrite(b.scope) };
}

export async function consentLook(ctx, body) {
  const { client: { name, host, kind, known }, write } = await asked(ctx, body);
  return { client: { name, host, kind, known }, scopes: scopesOf(write) };
}

export async function consentAnswer(ctx, body) {
  if (typeof body.allow !== "boolean") throw new Refused("Say yes or no.", 400);
  const { client, write } = await asked(ctx, body);
  const back = (o) => ({ to: `${body.redirect_uri}${body.redirect_uri.includes("?") ? "&" : "?"}${new URLSearchParams({ ...o, ...(body.state ? { state: body.state } : {}), iss: ISSUER })}` });
  if (!body.allow) return back({ error: "access_denied" });
  const mayWrite = write && (body.scopes === undefined || ticked(body.scopes));   // a person can give less than was asked, never more
  await today(ctx, "consents", LIMITS.consentsPerDay, `That is ${LIMITS.consentsPerDay} connections today, which is the limit. Try again tomorrow.`);
  if (await count(ctx.db, ctx.sub, "GRANT#") >= LIMITS.connections) throw new Refused(`You have ${LIMITS.connections} connections. Remove one you no longer use, then try again.`);
  return back({ code: await makeCode(ctx, client, { redirect: body.redirect_uri, challenge: body.code_challenge, write: mayWrite }) });
}

export const connectionsRead = async (ctx) => ({ on: on(), ...(await letIn(ctx)), limits: { keys: LIMITS.apiKeys, apps: LIMITS.devApps } });

// Removing twice is fine: it is gone either way.
const idOf = (v) => { if (typeof v !== "string" || !ID.test(v)) throw new Refused("That is no longer here.", 400); return v; };
export async function connectionRemove({ db, sub }, body) { await del(db, sub, `GRANT#${idOf(body.id)}`); return {}; }
export async function keyRemove({ db, sub }, body) { await del(db, sub, `KEY#${idOf(body.id)}`); return {}; }

export async function keyWrite(ctx, body) {
  needOn();
  const { db, sub } = ctx, name = oneLine(body.name ?? "", LIMITS.clientName, "The name"), write = ticked(body.scopes), { days } = body;
  if (!name) throw new Refused("Give the key a name, so you know later what uses it.");
  if (days !== undefined && (!Number.isInteger(days) || days < 1 || days > LIMITS.keyDays)) throw new Refused(`A key can last 1 to ${LIMITS.keyDays} days, or have no end.`);
  if (await count(db, sub, "KEY#") >= LIMITS.apiKeys) throw new Refused(`You can keep up to ${LIMITS.apiKeys} API keys. Remove one first.`);
  await today(ctx, "keys", LIMITS.keysPerDay, `That is ${LIMITS.keysPerDay} new keys today, which is the limit. Try again tomorrow.`);
  const id = newId(), exp = days ? Math.floor(Date.now() / 1000) + days * 86400 : 0, k = mint("pk", { sub, id, exp });
  // a key that ran out stays on the page for a week, so the person sees why something stopped
  const row = { id, name, write, h: k.hash, end: k.end, createdAt: new Date().toISOString(), until: exp ? exp * 1000 : undefined, expiresAt: exp ? exp + 7 * 86400 : undefined };
  await put(db, sub, `KEY#${id}`, row, { fresh: true });
  return { key: keyWire(row), secret: k.token };
}

const APPS_TODAY = `That is ${LIMITS.devAppsPerDay} new apps and secrets today, which is the limit. Try again tomorrow.`;
export async function devAppWrite(ctx, body) {
  needOn();
  const { db, sub } = ctx, f = appFields(body);
  if (await count(db, sub, "DEVAPP#") >= LIMITS.devApps) throw new Refused(`You can keep up to ${LIMITS.devApps} apps. Remove one first.`);
  await today(ctx, "devApps", LIMITS.devAppsPerDay, APPS_TODAY);
  const id = newId(), clientId = appId(sub, id), s = mintSecret(clientId), row = { id, clientId, ...f, h: s.hash, end: s.end, createdAt: new Date().toISOString() };
  await put(db, sub, `DEVAPP#${id}`, row, { fresh: true });
  return { app: appWire(row), secret: s.token };
}
/** Only the person's own app: an id that names someone else's is not here. */
function mine(ctx, clientId) {
  const at = openApp(clientId);
  if (!at || at.sub !== ctx.sub) throw new Refused("That app is no longer here.", 400);
  return at.id;
}
/** A new secret. The old one stops now, and so do the tokens the app got with it for its owner's own data. */
export async function devAppSecret(ctx, body) {
  needOn();
  const id = mine(ctx, body.clientId);
  await today(ctx, "devApps", LIMITS.devAppsPerDay, APPS_TODAY);
  const s = mintSecret(body.clientId);
  if (!(await patch(ctx.db, ctx.sub, `DEVAPP#${id}`, { h: s.hash, end: s.end }, { touch: false, mustExist: true }))) throw new Refused("That app is no longer here.", 400);
  await del(ctx.db, ctx.sub, `GRANT#${id}`);
  return { secret: s.token };
}
/** Other people's connections to it end within the hour: without the app's row its secret is worth nothing, so no token can be renewed. */
export async function devAppRemove(ctx, body) {
  needOn();
  const id = mine(ctx, body.clientId);
  await del(ctx.db, ctx.sub, `DEVAPP#${id}`);
  await del(ctx.db, ctx.sub, `GRANT#${id}`);
  return {};
}
