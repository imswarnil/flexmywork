// The whole way on this machine, with the real functions and a stand-in for Dodo: no key, no network, no real money.
//   node services/billing/test/local.mjs                      walks it and says what happened
//   node services/billing/test/local.mjs serve <folder> [port]   the same behind a web build of the app
//                                                             (EXPO_PUBLIC_MODE=live), signed in as a made-up person at /in
// One small server plays CloudFront: it adds the header only CloudFront knows, sends /api/billing/webhook to the
// function's own address, /api/billing/* to the billing function and the rest of /api/* to the app API.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import assert from "node:assert/strict";
import { ADA, DAY, EDGE, jwks, makeDodo, makeTables, payment, settings, signed, subscription, token } from "./fake.mjs";
import { makeHandler as billingHandler } from "../src/handler.mjs";
import { makeHandler as appHandler } from "../../app/src/handler.mjs";
import { forgetPlans } from "../../app/src/plan-gate.mjs";
import { fakeFiles, fakePublic, fakeTable, plans } from "../../app/test/fake.mjs";

settings(); process.env.PLAN_LIMITS = "on";
const log = console.log; console.log = (...a) => { if (!String(a[0]).startsWith('{"_aws"')) log(...a); };   // the app API's counts are not part of the story
const [mode, folder, port = "0"] = process.argv.slice(2), serve = mode === "serve";
const tables = makeTables(plans);
tables.people.set("ada@example.com", { email: "ada@example.com", status: "none", plan: "free" });
const me = token();
let site = "", n = 0;
if (serve) (await import("../../app/test/fake.mjs")).rows.set(`USER#${ADA}|PROFILE`, { pk: `USER#${ADA}`, sk: "PROFILE", name: "Ada Example", headline: "Engineer" });   // so the welcome steps stay out of the way

/** What Dodo would send, to our own address, the way it would. */
async function send(type, data, at = Date.now()) {
  const w = signed(type, data, { at });
  const res = await fetch(`${site}/api/billing/webhook`, { method: "POST", headers: w.headers, body: w.raw });
  console.log(`    webhook ${type} -> ${res.status}`);
  return res.status;
}
const html = (res, title, links) => { res.writeHead(200, { "content-type": "text/html" }); res.end(`<!doctype html><title>${title}</title><h1>${title}</h1><p>A stand-in on this machine. No real money.</p>${links.map(([l, h]) => `<p><a href="${h}">${l}</a></p>`).join("")}`); };
/** The pages of the stand-in: paying, and managing. */
async function pages(req, res, url, state) {
  const [, kind, id, act] = url.pathname.split("/"), go = (to) => { res.writeHead(303, { location: to.replace("https://app.flexmywork.com", site) }); res.end(); return true; };
  if (kind !== "session") return false;
  if (id.startsWith("cks_")) {
    const s = state.sessions.get(id), back = new URL(s.body.return_url);
    if (!act) { html(res, "Pay for Flexmywork Pro", [["Pay with a card that works", `/session/${id}/pay`], ["Pay with a card that is declined", `/session/${id}/declined`], ["Pay, and tell the shop later", `/session/${id}/slow`], ["Go back", s.body.cancel_url.replace("https://app.flexmywork.com", site)]]); return true; }
    const ok = act !== "declined"; n += 1;
    const product = s.body.product_cart[0].product_id, yearly = /yearly/.test(product), sub = subscription({ subscription_id: `sub_${n}`, product_id: product, status: ok ? "active" : "failed", metadata: s.body.metadata, next_billing_date: new Date(Date.now() + (yearly ? 365 : 30) * DAY).toISOString() });
    const pay = payment({ payment_id: `pay_${n}`, subscription_id: sub.subscription_id, status: ok ? "succeeded" : "failed", metadata: s.body.metadata });
    if (act !== "slow") { state.subscriptions.set(sub.subscription_id, sub); state.payments.set(pay.payment_id, pay); Object.assign(s, { payment_id: pay.payment_id, payment_status: pay.status });
      await send(ok ? "payment.succeeded" : "payment.failed", pay); await send(ok ? "subscription.active" : "subscription.failed", sub); }
    for (const [k, v] of [["subscription_id", sub.subscription_id], ["status", ok ? "active" : "failed"], ["email", "ada@example.com"]]) back.searchParams.set(k, v);
    return go(String(back));
  }
  const sub = [...state.subscriptions.values()].findLast((s) => s.status === "active");
  if (!act) { html(res, "Your subscription", [["Cancel at the end of the paid time", `/session/${id}/cancel`], ["Go back", `${site}/plan-billing`]]); return true; }
  sub.cancel_at_next_billing_date = true;
  await send("subscription.updated", sub);
  return go("https://app.flexmywork.com/plan-billing");
}

const dodo = await makeDodo({ pay: pages });
dodo.state.pages = dodo.base;
const billing = billingHandler({ dodo: dodo.client(), db: tables.db, jwks, pages: new RegExp(`^${dodo.base}/`) });
const app = appHandler({ jwks, embed: async () => null, tableFor: async (sub, email) => fakeTable(sub, email), publicTable: fakePublic, signalsTable: fakePublic, filesFor: fakeFiles });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ttf": "font/ttf", ".woff2": "font/woff2", ".ico": "image/x-icon" };

const server = createServer(async (req, res) => {
  const url = new URL(req.url, site); let body = ""; for await (const c of req) body += c;
  if (url.pathname.startsWith("/api/")) {
    const hook = url.pathname === "/api/billing/webhook", ours = url.pathname.startsWith("/api/billing/"), headers = { ...req.headers };
    headers["x-fmw-edge"] = hook || !ours ? EDGE : "";   // the app API is in this same process here and sees the same setting, so it gets the header too
    const out = await (ours ? billing : app)({ requestContext: { http: { method: req.method } }, rawPath: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams), body: body || undefined }, { invokedFunctionArn: `x${hook ? ":webhook" : ""}` });
    res.writeHead(out.statusCode, out.headers); return res.end(out.body);
  }
  if (url.pathname === "/in" && serve) { res.writeHead(200, { "content-type": "text/html" }); return res.end(`<script>sessionStorage.setItem('id',${JSON.stringify(me)});location.replace('/plan-billing')</script>`); }
  if (!serve) { res.writeHead(200); return res.end("the app"); }
  const path = normalize(decodeURIComponent(url.pathname)), file = [path, `${path}.html`, join(path, "index.html")].map((p) => join(folder, p)).find((p) => existsSync(p) && statSync(p).isFile());
  res.writeHead(file ? 200 : 404, { "content-type": TYPES[extname(file || "")] || "application/octet-stream" }); res.end(file ? readFileSync(file) : "");
});
await new Promise((r) => server.listen(Number(port), "127.0.0.1", r));
site = `http://127.0.0.1:${server.address().port}`;

if (serve) { console.log(`Open ${site}/in\nCtrl+C stops it.`); }
else {
  const call = async (method, path, body) => { const r = await fetch(`${site}/api/${path}`, { method, headers: { "x-fmw-token": me }, body: body && JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  const step = (words, ok) => { assert.ok(ok, words); console.log(`ok  ${words}`); };
  const resume = (name) => call("POST", "resume-doc", { name, doc: { name, blocks: [] } }), press = (path) => fetch(`${dodo.base}${path}`, { redirect: "manual" }).then((r) => r.headers.get("location"));
  try {
    step("a new person is on the free plan", (await call("GET", "billing")).plan === "free");
    step("the first resume is saved", (await resume("One")).status === 200);
    const no = await resume("Two");
    step(`the second is refused: "${no.error}"`, no.status === 422 && no.code === "plan");
    let page = (await call("POST", "billing/checkout", { plan: "pro", period: "monthly" })).url;
    step("the payment page is one of Dodo's", page.startsWith(`${dodo.base}/session/cks_`));
    let back = await press(`${new URL(page).pathname}/declined`);
    step("a declined card brings the person back without Pro", back.startsWith(`${site}/plan-billing?back=checkout`) && (await call("POST", "billing/check", {})).payment === "failed");
    page = (await call("POST", "billing/checkout", { plan: "pro", period: "yearly" })).url;
    back = await press(`${new URL(page).pathname}/pay`);
    const now = await call("POST", "billing/check", {});
    step(`paid: the person is on Pro, by the year, until ${now.plan.periodEnd.slice(0, 10)}`, now.plan.plan === "pro" && now.plan.period === "yearly");
    step("the second resume is saved now", (await resume("Two")).status === 200);
    step("the console's list says premium, paid", tables.people.get("ada@example.com").plan === "premium" && tables.people.get("ada@example.com").planBy === "dodo");
    step("the account cannot be removed while it would go on charging", (await call("POST", "account-remove", { confirm: "delete my account" })).code === "subscription");
    const move = async (plan, period, sure) => { const r = await call("POST", "billing/change", { plan, period, sure }); forgetPlans(); return r; };
    step("down to Plus: it waits for the paid time to end", (await move("plus", "monthly")).look.now === false && (await move("plus", "monthly", true)).plan.next.plan === "plus" && (await call("GET", "billing")).plan === "pro");
    step("taken back: Pro goes on", (await call("POST", "billing/stay", {})).plan.next === null);
    const portal = (await call("POST", "billing/portal", {})).url;
    await press(`${new URL(portal).pathname}/cancel`);
    const after = await call("GET", "billing");
    step("cancelled: still Pro, and it will not renew", after.plan === "pro" && !after.renews && after.state === "cancelling");
    const sub = [...dodo.state.subscriptions.values()].findLast((s) => s.status === "active");
    await send("subscription.expired", { ...sub, status: "expired" }); forgetPlans();
    step("the paid time is over: the free plan again", (await call("GET", "billing")).plan === "free");
    step("both resumes are still there, and a third is refused", (await call("GET", "resumes")).resumes.length === 2 && (await resume("Three")).code === "plan");
    step("nothing in the billing table names a card", !/card|4242/.test(JSON.stringify([...plans.values()])));
    step("what we kept is about this person only", [...plans.keys()].every((k) => k.startsWith(`USER#${ADA}|`) || k.startsWith("EVENT#")));
    console.log("The whole way works.");
  } finally { server.close(); server.closeAllConnections(); await dodo.stop(); }
}
