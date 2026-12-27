// The work of scripts/setup-dodo.sh, which reads the key and hands it over on standard input. Test mode only: the client is
// made for Dodo's test address, where a live key does not work. What is ours carries `flexmywork` in its metadata, or, for
// the webhook, our address. Nothing else is read beyond its label, changed or removed.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const prices = JSON.parse(readFileSync(at("packages/shared/pricing.json"), "utf8")).prices;
export const HOOK = "https://app.flexmywork.com/api/billing/webhook";
export const EVENTS = ["active", "renewed", "on_hold", "past_due", "paused", "unpaused", "cancelled", "failed", "expired", "plan_changed", "updated", "update_payment_method", "payment_method_inactive"].map((e) => `subscription.${e}`)
  .concat("payment.succeeded", "payment.failed", "refund.succeeded", ["opened", "expired", "accepted", "cancelled", "challenged", "won", "lost"].map((e) => `dispute.${e}`));

const plan = (id, name, price, unit) => ({ id, setting: `DODO_PAYMENTS_PRODUCT_ID${{ "plus-monthly": "_PLUS", "plus-yearly": "_PLUS_YEARLY", "pro-monthly": "", "pro-yearly": "_YEARLY" }[id]}`, name, inr: price.inr * 100,
  price: { type: "recurring_price", currency: "USD", price: price.usd * 100, payment_frequency_count: 1, payment_frequency_interval: unit, subscription_period_count: 20, subscription_period_interval: "Year", tax_inclusive: false } });
/** The five products, with the prices the site and the app show. */
export const WANTED = [
  plan("plus-monthly", "Flexmywork Plus monthly", prices.plus.monthly, "Month"), plan("plus-yearly", "Flexmywork Plus yearly", prices.plus.yearly, "Year"),
  plan("pro-monthly", "Flexmywork Pro monthly", prices.pro.monthly, "Month"), plan("pro-yearly", "Flexmywork Pro yearly", prices.pro.yearly, "Year"),
  { id: "boost", setting: "DODO_PAYMENTS_PRODUCT_ID_BOOST", name: "Flexmywork project boost", inr: 0, price: { type: "one_time_price", currency: "USD", price: 100, pay_what_you_want: true, tax_inclusive: false } },
];

/** Finds or makes everything. Answers the settings for the function. `say` gets plain lines without any secret. */
export async function setUp(dodo, say = () => {}) {
  const ours = new Map();
  for await (const p of dodo.products.list({ page_size: 100 })) { const id = p.metadata?.flexmywork; if (id && !ours.has(id)) ours.set(id, p); }
  const out = {};
  for (const w of WANTED) {
    const extra = w.inr ? { pricing_mode: "by_currency" } : {};
    let id = ours.get(w.id)?.product_id, did = "was there";
    if (!id) { id = (await dodo.products.create({ name: w.name, price: w.price, tax_category: "saas", metadata: { flexmywork: w.id }, ...extra })).product_id; did = "made"; }
    else {
      const have = (await dodo.products.retrieve(id)), p = have.price;
      if (Object.entries(w.price).some(([k, v]) => (p?.[k] ?? false) !== v) || (w.inr && have.pricing_mode !== "by_currency")) { await dodo.products.update(id, { price: w.price, ...extra }); did = "price corrected"; }
    }
    if (w.inr) {
      const own = (await dodo.products.localizedPrices.list(id)).items.find((l) => l.currency === "INR" && !l.country_code);
      if (!own) await dodo.products.localizedPrices.create(id, { currency: "INR", amount: w.inr });
      else if (own.amount !== w.inr) { await dodo.products.localizedPrices.update(own.id, { product_id: id, amount: w.inr }); did = "price corrected"; }
    }
    out[w.setting] = id;
    say(`${w.name}: ${did}`);
  }
  let hook = null;
  for await (const h of dodo.webhooks.list()) if (h.url === HOOK) { hook = h; break; }
  if (hook) { await dodo.webhooks.update(hook.id, { filter_types: EVENTS, disabled: false }); say("Webhook: was there, events set"); }
  else { hook = await dodo.webhooks.create({ url: HOOK, description: "Flexmywork billing", filter_types: EVENTS }); say("Webhook: made"); }
  out.DODO_PAYMENTS_WEBHOOK_KEY = (await dodo.webhooks.retrieveSecret(hook.id)).secret;
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const key = readFileSync(0, "utf8").trim(), aws = (...a) => execFileSync("aws", ["lambda", ...a, "--function-name", "flexmywork-billing", "--region", "ap-south-1", "--output", "json"], { encoding: "utf8", env: { ...process.env, AWS_PROFILE: process.env.AWS_PROFILE || "flexmywork", AWS_PAGER: "" } });
  let had;
  try { had = JSON.parse(aws("get-function-configuration", "--query", "Environment.Variables")) || {}; } catch { console.error("AWS did not answer. Nothing was changed."); process.exit(1); }
  const Dodo = createRequire(at("services/billing/package.json"))("dodopayments");
  const dodo = new (Dodo.default || Dodo)({ bearerToken: key, environment: "test_mode", baseURL: null, timeout: 15000, maxRetries: 2, logLevel: "off" });
  let got;
  try { got = await setUp(dodo, (line) => console.log(`  ${line}`)); }
  catch (err) {   // the status and nothing of the request, which holds the key
    console.error(err?.status === 401 || err?.status === 403 ? "Dodo refused the key. It must be a Test Mode key with write access." : `Dodo said no (${err?.status || err?.name}). Run it again: what was made is found, not made twice.`);
    console.error("The function's settings were not changed."); process.exit(1);
  }
  const dir = mkdtempSync(`${tmpdir()}/dodo-`), file = `${dir}/env.json`;
  try {
    const next = { ...had, ...got, DODO_PAYMENTS_API_KEY: key, DODO_PAYMENTS_ENVIRONMENT: "test_mode" }; delete next.BILLING_ALLOW_LIVE;
    writeFileSync(file, JSON.stringify({ Variables: next }), { mode: 0o600 });
    aws("update-function-configuration", "--environment", `file://${file}`, "--query", "LastModified");
  } catch { console.error("AWS did not take the settings. Run it again."); process.exit(1); } finally { rmSync(dir, { recursive: true, force: true }); }
  console.log("Saved in the billing function, in test mode. In a minute the plans and boosts can be tried with a test card: docs/payments.md.");
}
