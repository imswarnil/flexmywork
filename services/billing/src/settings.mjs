// The function's settings, and what they allow. Payments are in TEST MODE: live mode is refused unless a
// second setting says yes in so many words, so one wrong value can never take real money.
//   DODO_PAYMENTS_ENVIRONMENT        test_mode. live_mode only counts together with BILLING_ALLOW_LIVE=yes
//   DODO_PAYMENTS_API_KEY            starts with dodo_test_ (scripts/set-dodo-keys.sh)
//   DODO_PAYMENTS_WEBHOOK_KEY        the signing secret of the webhook endpoint
//   DODO_PAYMENTS_PRODUCT_ID         the monthly product
//   DODO_PAYMENTS_PRODUCT_ID_YEARLY  the yearly product, optional
//   BILLING_TESTERS                  account ids that may pay with a test card, with commas between
// Set by infra/create-billing.sh: BILLING_TABLE, PEOPLE_TABLE, EDGE_SECRET (the header only CloudFront knows).
import DodoPayments from "dodopayments";

/** Something is missing or not allowed. The message says which, and never holds a value. */
export class NotReady extends Error { constructor(why) { super(why); this.name = "NotReady"; } }

const PRODUCT = /^[A-Za-z0-9_-]{6,80}$/;

/** The environment, or a NotReady. Asked for before anything else. */
export function environment(env = process.env) {
  const mode = env.DODO_PAYMENTS_ENVIRONMENT;
  if (mode !== "test_mode" && mode !== "live_mode") throw new NotReady("environment");
  if (mode === "live_mode" && env.BILLING_ALLOW_LIVE !== "yes") throw new NotReady("live mode is not allowed");
  // Dodo's keys say which mode they are for. One from the wrong side is refused here, before it is ever sent.
  const wrong = mode === "test_mode" ? "dodo_live_" : "dodo_test_";
  if (String(env.DODO_PAYMENTS_API_KEY || "").startsWith(wrong)) throw new NotReady("the key is for the other mode");
  return mode;
}
/** The products we sell: product id -> period. Nothing else is ever sold or granted. */
export function products(env = process.env) {
  const out = new Map();
  if (PRODUCT.test(env.DODO_PAYMENTS_PRODUCT_ID || "")) out.set(env.DODO_PAYMENTS_PRODUCT_ID, "monthly");
  if (PRODUCT.test(env.DODO_PAYMENTS_PRODUCT_ID_YEARLY || "")) out.set(env.DODO_PAYMENTS_PRODUCT_ID_YEARLY, "yearly");
  return out;
}
/** The official client. Its address follows from the environment and nothing else. */
export function makeDodo(env = process.env) {
  const mode = environment(env);
  if (!env.DODO_PAYMENTS_API_KEY) throw new NotReady("key");
  return new DodoPayments({ bearerToken: env.DODO_PAYMENTS_API_KEY, webhookKey: env.DODO_PAYMENTS_WEBHOOK_KEY || null, environment: mode, baseURL: null, timeout: 8000, maxRetries: 1, logLevel: "off" });
}

const list = (v) => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.replace(/^\[|\]$/g, "").split(/[\s,]+/) : []);
/** May this person open a checkout? In test mode only the team and named testers: anyone can know a test card. */
export function mayBuy(who, env = process.env) {
  if (environment(env) === "live_mode") return true;
  return list(who["cognito:groups"]).some((g) => g === "owner" || g === "admin") || list(env.BILLING_TESTERS).includes(who.sub);
}
