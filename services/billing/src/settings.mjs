// The function's settings, and what they allow. Payments are in TEST MODE: live mode is refused unless a
// second setting says yes in so many words, so one wrong value can never take real money.
//   DODO_PAYMENTS_ENVIRONMENT        test_mode. live_mode only counts together with BILLING_ALLOW_LIVE=yes
//   DODO_PAYMENTS_API_KEY            starts with dodo_test_ (scripts/set-dodo-keys.sh)
//   DODO_PAYMENTS_WEBHOOK_KEY        the signing secret of the webhook endpoint
//   DODO_PAYMENTS_PRODUCT_ID              Pro by the month
//   DODO_PAYMENTS_PRODUCT_ID_YEARLY       Pro by the year
//   DODO_PAYMENTS_PRODUCT_ID_PLUS         Plus by the month
//   DODO_PAYMENTS_PRODUCT_ID_PLUS_YEARLY  Plus by the year. Any of the four may be missing: it is then not sold
//   DODO_PAYMENTS_PRODUCT_ID_BOOST        a boost of a project: one payment, the amount is picked. Missing: boosting is not open
//   BILLING_TESTERS                  account ids that may pay with a test card, with commas between
// Set by infra/create-billing.sh: BILLING_TABLE, PEOPLE_TABLE, PROJECTS_TABLE, EDGE_SECRET (the header only CloudFront knows).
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
const SOLD = [["", "pro", "monthly"], ["_YEARLY", "pro", "yearly"], ["_PLUS", "plus", "monthly"], ["_PLUS_YEARLY", "plus", "yearly"]];
/** The products we sell: product id -> { plan, period }. Nothing else is ever sold or granted. */
export function products(env = process.env) {
  const out = new Map();
  for (const [end, plan, period] of SOLD) { const id = env[`DODO_PAYMENTS_PRODUCT_ID${end}`]; if (PRODUCT.test(id || "") && !out.has(id)) out.set(id, { plan, period }); }
  return out;
}
/** The product of a plan and a period, or undefined when it is not sold. */
export const productOf = (plan, period, env = process.env) => [...products(env)].find(([, p]) => p.plan === plan && p.period === period)?.[0];
/** The product of a boost, or "": boosting is then not open. Never one that also gives a plan. */
export function boostProduct(env = process.env) { const id = env.DODO_PAYMENTS_PRODUCT_ID_BOOST || ""; return PRODUCT.test(id) && !products(env).has(id) ? id : ""; }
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
