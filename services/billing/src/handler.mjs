// Flexmywork billing. One Lambda, the only one that holds the payment key.
//
//   GET  /api/billing/shop       what can be bought and whether this person may: { mode, open, periods, plan }
//   POST /api/billing/checkout   { period: "monthly" | "yearly" } -> { url }: the payment page at Dodo
//   POST /api/billing/check      back from the payment page: we ask Dodo how it went -> { plan, payment }
//   POST /api/billing/portal     { url }: Dodo's own page to cancel, change the card and get invoices
//   POST /api/billing/webhook    Dodo tells us what happened (webhook.mjs)
// (`GET /api/billing`, the plan and what is used of it, is the app API's: it alone can count a person's things.)
//
// Two ways in. The first four come through CloudFront's signed origin and carry the app's sign-in token. Dodo cannot
// send what a signed origin needs, so the webhook has an address of its own (the alias `webhook`, not signed), which
// answers only requests with a header that CloudFront adds and nobody else knows, and serves that one route.
//
// The browser never says a price, a product, an account or an address to come back to. No route gives Pro because
// somebody opened a page. Codes: 400, 401, 405, 422, 429, 500; never 403 or 404 (CloudFront replaces those).
// Logs hold route names and error names: no ids, no addresses, no bodies.
import { randomUUID, timingSafeEqual } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { checkToken, APP_CLIENT } from "../../api/src/token.mjs";
import { planOf } from "../../app/src/plan-limits.mjs";
import { ACCOUNT, makeStore } from "./store.mjs";
import { NotReady, environment, makeDodo, mayBuy, products } from "./settings.mjs";
import { takeIn, webhook } from "./webhook.mjs";

const DODO_PAGES = /^https:\/\/([a-z0-9-]+\.)*dodopayments\.com\//;   // a person is only ever sent to a page there
const BACK = "https://app.flexmywork.com/plan-billing";   // fixed here, never taken from a request
const SAME_SESSION_MS = 10 * 60 * 1000, SESSION_MINUTES = 60;
const PER_DAY = { checkout: 20, portal: 20, check: 200 };
const SOON = "Pro opens soon. Payments are being tested, so nobody can buy it yet.";

const answer = (statusCode, body) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(body) });
class Refused extends Error { constructor(message, status = 422, more) { super(message); this.status = status; this.more = more; } }
const same = (a, b) => { const x = Buffer.from(typeof a === "string" ? a : ""), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const emailOf = (who) => { const e = String(who.email || "").trim().toLowerCase(); return (who.email_verified === true || who.email_verified === "true") && /^[^\s@#]{1,100}@[^\s@]+\.[^\s@]+$/.test(e) ? e : ""; };
const shown = (row, env) => { const { charging: _charging, ...plan } = planOf(row, Date.now(), env); return plan; };

async function shop({ store, env, who, sub }) {
  const row = await store.get(sub, "PLAN");
  return { mode: env === "live_mode" ? "live" : "test", open: mayBuy(who) && products().size > 0, periods: [...products().values()], plan: shown(row, env), ...(mayBuy(who) ? {} : { message: SOON }) };
}

async function checkout({ store, dodo, env, who, sub, pages }, body) {
  if (!mayBuy(who)) throw new Refused(SOON);
  const product = [...products()].find(([, period]) => period === body.period)?.[0];
  if (!product) throw new Refused(body.period === "monthly" || body.period === "yearly" ? "That way to pay is not open yet." : "Pick monthly or yearly.");
  const email = emailOf(who);
  if (!email) throw new Refused("Your sign-in has no confirmed email address, and the receipt needs one.");
  const row = await store.get(sub, "PLAN"), plan = planOf(row, Date.now(), env);
  if (plan.plan === "pro" && plan.by === "owner") throw new Refused("You already have Pro. We gave it to you, so there is nothing to pay.");
  if (row?.live && row.env === env) throw new Refused("You already have a subscription. Use Manage to change the card, keep it or cancel it.");

  // One open checkout at a time. A second press within a few minutes gets the same one: the key below makes Dodo
  // answer with the first session, even when both presses arrive together.
  const open = (r) => r?.key && r.env === env && r.period === body.period && r.product === product && r.email === email && Date.now() - r.keyAt < SAME_SESSION_MS && r.payment === undefined;
  const before = await store.get(sub, "ASKED");
  let reuse = open(before);
  // Dodo's page works once. When a payment was started on it, a fresh one is needed.
  if (reuse && before.sessionId) reuse = !(await dodo.checkoutSessions.retrieve(before.sessionId)).payment_id;
  if (!(await store.bump(sub, "checkout", PER_DAY.checkout))) throw new Refused("That is a lot of tries for one day. Come back tomorrow, or write to us.", 429);
  const row2 = await store.change(sub, "ASKED", (r) => (open(r) && (reuse || r.key !== before?.key) ? null
    : { env, email, period: body.period, product, key: randomUUID(), keyAt: Date.now(), expiresAt: Math.floor(Date.now() / 1000) + 60 * 86400 }));
  if (before?.sessionId && before.key !== row2.key && before.env === env) await dodo.post(`/checkouts/${encodeURIComponent(before.sessionId)}/expire`).catch(() => {});   // so the old page cannot be paid as well; one that was paid says no
  const session = await dodo.checkoutSessions.create({
    product_cart: [{ product_id: product, quantity: 1 }], customer: { email }, metadata: { account: sub },
    return_url: `${BACK}?back=checkout`, cancel_url: `${BACK}?back=cancelled`, session_expires_in_minutes: SESSION_MINUTES,
    feature_flags: { allow_customer_editing_email: false, allow_discount_code: false },
  }, { idempotencyKey: row2.key });
  if (!pages.test(session.checkout_url || "")) throw Object.assign(new Error("no address"), { name: "NoCheckoutUrl" });
  await store.change(sub, "ASKED", (r) => (r?.key === row2.key && r.sessionId !== session.session_id ? { ...r, sessionId: session.session_id } : null));
  return { url: session.checkout_url };
}

/**
 * The person is back from the payment page, or waits for the confirmation. The webhook is usually here first. When it
 * is not, Dodo is asked about the session WE made: nothing in the address of the page is believed.
 */
async function check(ctx) {
  const { store, dodo, env, sub } = ctx;
  if (!(await store.bump(sub, "check", PER_DAY.check))) throw new Refused("That is a lot of checks for one day. Come back tomorrow.", 429);
  let row = await store.get(sub, "PLAN"), payment = "";
  const asked = await store.get(sub, "ASKED");
  if (planOf(row, Date.now(), env).plan !== "pro" && asked?.env === env && asked.sessionId) {
    const at = Date.now() - 2000, session = await dodo.checkoutSessions.retrieve(asked.sessionId);
    payment = session.payment_status || "none";
    if (session.payment_id) {
      const paid = await dodo.payments.retrieve(session.payment_id);
      if (paid.subscription_id) await takeIn(ctx, sub, await dodo.subscriptions.retrieve(paid.subscription_id), at);
    }
    row = await store.get(sub, "PLAN");
  }
  const word = payment === "succeeded" || payment === "failed" || payment === "none" ? payment : payment === "cancelled" ? "failed" : payment ? "processing" : asked?.payment?.state || "none";
  return { plan: shown(row, env), payment: word };
}

async function portal({ store, dodo, env, sub, pages }) {
  const row = await store.get(sub, "PLAN");
  if (!row?.customerId || row.env !== env) throw new Refused("There is nothing to manage yet: you have not paid for anything.");
  if (!(await store.bump(sub, "portal", PER_DAY.portal))) throw new Refused("That is a lot of tries for one day. Come back tomorrow.", 429);
  const made = await dodo.customers.customerPortal.create(row.customerId, { return_url: BACK });
  if (!pages.test(made.link || "")) throw Object.assign(new Error("no address"), { name: "NoPortalUrl" });
  return { url: made.link };
}

const ROUTES = { "GET shop": shop, "POST checkout": checkout, "POST check": check, "POST portal": portal };

let db;
/** Tests, and the local walk, pass their own `dodo`, `db`, `jwks` and `pages`. */
export const makeHandler = ({ dodo: given, db: table, jwks, pages = DODO_PAGES } = {}) => async (event, context) => {
  const method = event?.requestContext?.http?.method || "GET", path = (event?.rawPath || "").replace(/\/+$/, ""), route = path.slice(path.lastIndexOf("/") + 1);
  const outside = /:webhook$/.test(context?.invokedFunctionArn || "");   // came in by the address that is not signed
  try {
    if (outside || route === "webhook") {
      // that way in serves the webhook and nothing else, and the webhook has no other way in
      const edge = process.env.EDGE_SECRET;
      if (!edge || !same(event?.headers?.["x-fmw-edge"], edge)) return answer(401, { ok: false, error: "Not from here." });
      if (route !== "webhook") return answer(400, { ok: false, error: "Unknown route." });
      if (method !== "POST") return answer(405, { ok: false, error: "Method not allowed" });
    }
    if (route === "webhook") {
      const env = environment();
      return await webhook(event, { env, dodo: given || makeDodo(), store: makeStore(table || (db ||= client())) }, answer);
    }
    const run = Object.hasOwn(ROUTES, `${method} ${route}`) ? ROUTES[`${method} ${route}`] : null;
    if (!run) return answer(400, { ok: false, error: "Unknown route." });
    const who = await checkToken(event?.headers?.["x-fmw-token"], { clients: [APP_CLIENT], jwks });
    if (!who || !ACCOUNT.test(who.sub)) return answer(401, { ok: false, error: "Sign in again." });
    let body = {};
    if (method === "POST") {
      try { body = JSON.parse((event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "{}").slice(0, 2000)); if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error(); }
      catch { return answer(400, { ok: false, error: "Invalid request." }); }
    }
    const env = environment();
    return answer(200, { ok: true, ...(await run({ env, who, sub: who.sub, pages, store: makeStore(table || (db ||= client())), get dodo() { return given || makeDodo(); } }, body)) });
  } catch (err) {
    if (err instanceof Refused) return answer(err.status, { ok: false, error: err.message, ...err.more });
    if (err instanceof NotReady) { console.error("billing not ready", err.message); return route === "webhook" ? answer(500, { ok: false, error: "Not set up." }) : answer(422, { ok: false, error: "Payments are not switched on yet.", code: "off" }); }
    console.error("billing error", Object.hasOwn(ROUTES, `${method} ${route}`) || route === "webhook" ? route : "unknown", err?.name || "error");
    return answer(500, { ok: false, error: "That did not work. Try again." });
  }
};
const client = () => DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
export const handler = makeHandler();
