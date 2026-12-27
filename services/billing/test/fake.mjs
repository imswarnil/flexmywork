// What the tests share: a table in memory that reads our real condition and update expressions, a stand-in for
// Dodo that speaks http (so the official SDK is used for real, signatures too), and signed tokens.
// Every key here is made up, and put together from parts so that no scanner takes it for a real one.
import { createServer } from "node:http";
import { generateKeyPairSync, randomBytes, sign } from "node:crypto";
import DodoPayments from "dodopayments";
import { Webhook } from "standardwebhooks";
import { APP_CLIENT, ISSUER } from "../../api/src/token.mjs";
import { PROJECTS, projectsAs } from "../../app/test/projects-table.mjs";

export const TEST_KEY = ["dodo", "test", "made-up-for-tests"].join("_");
export const LIVE_KEY = ["dodo", "live", "made-up-for-tests"].join("_");
export const SIGNING = `whsec_${randomBytes(24).toString("base64")}`;
export const MONTHLY = "pdt_monthly_made_up", YEARLY = "pdt_yearly_made_up", PLUS = "pdt_plus_made_up", PLUS_YEARLY = "pdt_plus_yearly_made_up", BOOSTED = "pdt_boost_made_up", EDGE = "edge-made-up";
export const ADA = "11111111-aaaa-4aaa-8aaa-111111111111", BOB = "22222222-bbbb-4bbb-8bbb-222222222222";
export const DAY = 86400000;

export const settings = (over = {}) => {
  for (const k of ["BILLING_ALLOW_LIVE", "BILLING_TESTERS", "BILLING_ENVIRONMENT"]) delete process.env[k];
  Object.assign(process.env, { DODO_PAYMENTS_ENVIRONMENT: "test_mode", DODO_PAYMENTS_API_KEY: TEST_KEY, DODO_PAYMENTS_WEBHOOK_KEY: SIGNING, DODO_PAYMENTS_PRODUCT_ID: MONTHLY, DODO_PAYMENTS_PRODUCT_ID_YEARLY: YEARLY, DODO_PAYMENTS_PRODUCT_ID_PLUS: PLUS, DODO_PAYMENTS_PRODUCT_ID_PLUS_YEARLY: PLUS_YEARLY, DODO_PAYMENTS_PRODUCT_ID_BOOST: BOOSTED, EDGE_SECRET: EDGE, ...over });
  for (const [k, v] of Object.entries(over)) if (v === undefined) delete process.env[k];
};

// ---- The tables ----
const failed = () => Object.assign(new Error("condition"), { name: "ConditionalCheckFailedException" });
const denied = () => Object.assign(new Error("denied"), { name: "AccessDeniedException" });
export function makeTables(billing = new Map()) {
  const people = new Map(), trouble = { next: null }, calls = [], board = projectsAs("billing-role-policy.json");
  const id = (k) => `${k.pk}|${k.sk}`;
  const clean = (row) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));
  async function send(cmd) {
    const i = cmd.input, kind = cmd.constructor.name;
    calls.push({ kind, table: i.TableName, input: i });
    if (trouble.next) { const name = trouble.next(kind, i); if (name) throw Object.assign(new Error(name), { name }); }
    const N = (n) => i.ExpressionAttributeNames?.[n] ?? n, V = (v) => i.ExpressionAttributeValues[v];
    const holds = (row) => {
      if (!i.ConditionExpression) return true;
      const js = i.ConditionExpression.replace(/attribute_not_exists\(([#\w]+)\)/g, (_, n) => `(row[${JSON.stringify(N(n))}]===undefined)`).replace(/attribute_exists\(([#\w]+)\)/g, (_, n) => `(row[${JSON.stringify(N(n))}]!==undefined)`)
        .replace(/(#\w+) (=|<) (:\w+)/g, (_, n, op, v) => `(row[${JSON.stringify(N(n))}] ${op === "=" ? "===" : "<"} ${JSON.stringify(V(v))})`).replace(/\bAND\b/g, "&&").replace(/\bOR\b/g, "||");
      return Function("row", `return ${js}`)(row || {});
    };
    if (i.TableName === "flexmywork-newsletter") {   // as the role says: a change of three fields, on a row named by its email, and nothing read
      if (kind !== "UpdateCommand" || i.ReturnValues || Object.values(i.ExpressionAttributeNames).some((n) => !["plan", "planBy", "updatedAt"].includes(n))) throw denied();
      const row = people.get(i.Key.email);
      if (!holds(row)) throw failed();
      for (const part of i.UpdateExpression.replace(/^SET /, "").split(", ")) { const [l, r] = part.split(" = "); row[N(l)] = V(r); }
      return {};
    }
    if (i.TableName === PROJECTS) return board(cmd);
    if (i.TableName !== "flexmywork-billing") throw denied();
    if (kind === "GetCommand") { const r = billing.get(id(i.Key)); return { Item: r && structuredClone(r) }; }
    if (kind === "QueryCommand") return { Items: [...billing.values()].filter((r) => r.pk === V(":pk") && r.sk.startsWith(V(":s"))).map((r) => structuredClone(r)) };
    if (kind === "PutCommand") { if (!holds(billing.get(id(i.Item)))) throw failed(); billing.set(id(i.Item), structuredClone(clean(i.Item))); return {}; }
    if (kind === "DeleteCommand") { billing.delete(id(i.Key)); return {}; }
    if (kind === "UpdateCommand") {
      const row = { ...i.Key, ...billing.get(id(i.Key)) };
      if (!holds(billing.get(id(i.Key)))) throw failed();
      const [, set, add] = i.UpdateExpression.match(/^SET (.*?)(?: ADD (.*))?$/);
      for (const part of set.split(/, (?![^(]*\))/)) { const [l, r] = part.split(" = "), keep = r.match(/^if_not_exists\((\S+), (\S+)\)$/); if (keep) row[N(l)] ??= V(keep[2]); else row[N(l)] = V(r); }
      if (add) { const [n, v] = add.split(" "); row[N(n)] = (row[N(n)] || 0) + V(v); }
      billing.set(id(i.Key), row);
      return {};
    }
    throw new Error("unexpected " + kind);
  }
  return { db: { send }, billing, people, trouble, calls, row: (sub, sk) => billing.get(`USER#${sub}|${sk}`) };
}

// ---- Dodo ----
/** A small Dodo on this machine. `state` is what it knows; `asked` every request it got. */
export async function makeDodo({ pay } = {}) {
  const state = { sessions: new Map(), payments: new Map(), subscriptions: new Map(), byKey: new Map() }, asked = [];
  let n = 0;
  const server = createServer(async (req, res) => {
    let text = ""; for await (const c of req) text += c;
    const url = new URL(req.url, "http://x"), parts = url.pathname.split("/").filter(Boolean), body = text ? JSON.parse(text) : undefined;
    if (pay && (await pay(req, res, url, state))) return;
    asked.push({ method: req.method, path: url.pathname, body, auth: req.headers.authorization, key: req.headers["x-idempotency-key"] || req.headers["idempotency-key"] });
    const say = (code, o) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (req.headers.authorization !== `Bearer ${TEST_KEY}`) return say(401, { code: "UNAUTHORIZED", message: "no" });
    if (req.method === "POST" && url.pathname === "/checkouts") {
      const key = asked.at(-1).key, known = state.byKey.get(key);
      if (known) return known.text === text ? say(200, known.out) : say(422, { code: "IDEMPOTENCY_KEY_REUSED" });
      // a product with "pay what you want": the amount we send is the price, and one under the product's own smallest is refused
      const line = body.product_cart[0];
      if (line.product_id === BOOSTED && !(Number.isInteger(line.amount) && line.amount >= 100)) return say(422, { code: "INVALID_REQUEST_BODY" });
      n += 1;
      const id = `cks_${n}`, out = { session_id: id, checkout_url: `${state.pages || "https://test.checkout.dodopayments.com"}/session/${id}` };
      state.sessions.set(id, { id, created_at: new Date().toISOString(), payment_id: null, payment_status: null, body });
      state.byKey.set(key, { text, out });
      return say(200, out);
    }
    if (parts[0] === "checkouts" && parts[2] === "expire") { const s = state.sessions.get(parts[1]); if (s.payment_id) return say(409, { code: "CHECKOUT_SESSION_NOT_OPEN" }); s.expired = true; return say(200, {}); }
    if (parts[0] === "subscriptions" && parts[2] === "change-plan") {
      const s = state.subscriptions.get(parts[1]);
      if (!s) return say(404, { code: "NOT_FOUND" });
      if (req.method === "DELETE") { delete s.scheduled_change; return say(200, {}); }
      if (parts[3] === "preview") return say(200, { immediate_charge: { effective_at: s.next_billing_date, line_items: [], summary: { currency: "USD", total_amount: 750, customer_credits: 0 } }, new_plan: s });
      if (state.decline) return say(state.decline, { code: "PAYMENT_FAILED" });
      if (body.effective_at === "next_billing_date") s.scheduled_change = { id: "chg_1", product_id: body.product_id, effective_at: s.next_billing_date };
      else if (!state.slow) { delete s.scheduled_change; Object.assign(s, { product_id: body.product_id, next_billing_date: new Date(Date.now() + 30 * DAY).toISOString() }); }
      return say(200, {});
    }
    const found = { checkouts: state.sessions, payments: state.payments, subscriptions: state.subscriptions }[parts[0]]?.get(parts[1]);
    if (req.method === "GET" && found) { const { body: _b, ...rest } = found; return say(200, rest); }
    if (req.method === "POST" && parts[0] === "customers" && parts[2] === "customer-portal") return say(200, { link: `${state.pages || "https://test.customer.dodopayments.com"}/session/${parts[1]}` });
    return say(404, { code: "NOT_FOUND" });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { state, asked, base, stop: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }),
    client: (over = {}) => new DodoPayments({ bearerToken: TEST_KEY, webhookKey: SIGNING, baseURL: base, maxRetries: 0, logLevel: "off", ...over }) };
}
/** A subscription as Dodo writes one. */
export const subscription = (over = {}) => ({ payload_type: "Subscription", subscription_id: "sub_1", product_id: MONTHLY, status: "active", customer: { customer_id: "cus_1", email: "ada@example.com", name: "Ada" },
  metadata: { account: ADA }, next_billing_date: new Date(Date.now() + 30 * DAY).toISOString(), previous_billing_date: new Date().toISOString(), created_at: new Date().toISOString(), cancel_at_next_billing_date: false, currency: "USD", recurring_pre_tax_amount: 900, quantity: 1, ...over });
export const payment = (over = {}) => ({ payload_type: "Payment", payment_id: "pay_1", subscription_id: "sub_1", status: "succeeded", metadata: { account: ADA }, customer: { customer_id: "cus_1", email: "ada@example.com", name: "Ada" }, total_amount: 900, currency: "USD", is_update_payment_method: false, ...over });

/** The payment of a boost's session, as Dodo writes one: the amount of the session, and tax on top. */
export const boostPayment = (session, over = {}) => ({ payload_type: "Payment", payment_id: `pay_${session.id}`, subscription_id: null, status: "succeeded", metadata: session.body.metadata, customer: { customer_id: "cus_1", email: "ada@example.com", name: "Ada" },
  total_amount: Math.round(session.body.product_cart[0].amount * 1.18), tax: Math.round(session.body.product_cart[0].amount * 0.18), currency: "USD", checkout_session_id: session.id, product_cart: [{ product_id: session.body.product_cart[0].product_id, quantity: 1 }], refunds: [], disputes: [], created_at: new Date().toISOString(), ...over });

let made = 0;
/** One webhook, signed the way Standard Webhooks says. `at` is when it happened, `sentAt` when it was sent. */
export function signed(type, data, { at = Date.now(), sentAt = Date.now(), id = `msg_${(made += 1)}`, key = SIGNING, body } = {}) {
  const raw = body ?? JSON.stringify({ business_id: "bus_1", type, timestamp: new Date(at).toISOString(), data });
  return { raw, headers: { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": String(Math.floor(sentAt / 1000)), "webhook-signature": new Webhook(key).sign(id, new Date(sentAt), raw) } };
}

// ---- Sign-in tokens ----
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
export const jwks = [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const token = (claims = {}) => {
  const body = `${b64({ alg: "RS256", kid: "k1" })}.${b64({ iss: ISSUER, token_use: "id", aud: APP_CLIENT, sub: ADA, email: "ada@example.com", email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600, "cognito:groups": ["owner"], ...claims })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
};
export const ada = token(), bob = token({ sub: BOB, email: "bob@example.com", "cognito:groups": undefined });

/** `call(method, route, body, token)` by the signed way in; `hook(signed(...))` by the webhook's own. */
export const caller = (handler) => {
  const read = (r) => ({ status: r.statusCode, text: r.body, ...JSON.parse(r.body) });
  return {
    call: async (method, route, body, t = ada, headers = {}) => read(await handler({ requestContext: { http: { method } }, rawPath: `/api/billing/${route}`, headers: { ...(t ? { "x-fmw-token": t } : {}), ...headers }, body: body && JSON.stringify(body) }, { invokedFunctionArn: "arn:aws:lambda:ap-south-1:000000000000:function:flexmywork-billing" })),
    hook: async (w, { edge = EDGE, route = "webhook", method = "POST", alias = true, base64 = false } = {}) => read(await handler({ requestContext: { http: { method } }, rawPath: `/api/billing/${route}`, headers: { ...w.headers, ...(edge ? { "x-fmw-edge": edge } : {}) }, body: base64 ? Buffer.from(w.raw).toString("base64") : w.raw, isBase64Encoded: base64 }, { invokedFunctionArn: `arn:aws:lambda:ap-south-1:000000000000:function:flexmywork-billing${alias ? ":webhook" : ""}` })),
  };
};
/** Runs `fn` and answers what it wrote to the log. */
export async function logged(fn) {
  const lines = [], was = [console.error, console.log];
  console.error = console.log = (...a) => lines.push(a.map(String).join(" "));
  try { await fn(); } finally { [console.error, console.log] = was; }
  return lines;
}
