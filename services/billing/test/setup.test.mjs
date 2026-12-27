// scripts/setup-dodo.mjs against a pretend Dodo: it makes what is missing, corrects a price, and leaves other things alone.
import test from "node:test";
import assert from "node:assert/strict";
import { EVENTS, HOOK, WANTED, setUp } from "../../../scripts/setup-dodo.mjs";
import { products, boostProduct } from "../src/settings.mjs";

function pretend() {
  const s = { products: [{ product_id: "pdt_other", name: "Something else", metadata: {}, price: { price: 900 } }], local: [], hooks: [{ id: "ep_other", url: "https://example.com/hook" }], made: 0, changed: [] };
  const each = (list) => ({ async *[Symbol.asyncIterator]() { yield* list; } });
  s.dodo = {
    products: {
      list: () => each(s.products), retrieve: async (id) => s.products.find((p) => p.product_id === id),
      create: async (b) => { const p = { product_id: `pdt_made_${++s.made}`, ...b }; s.products.push(p); return p; },
      update: async (id, b) => { s.changed.push(id); Object.assign(s.products.find((p) => p.product_id === id), b); },
      localizedPrices: { list: async (id) => ({ items: s.local.filter((l) => l.product_id === id) }), create: async (id, b) => { s.local.push({ id: `lp_${s.local.length}`, product_id: id, ...b }); }, update: async (id, b) => { Object.assign(s.local.find((l) => l.id === id), b); } },
    },
    webhooks: { list: () => each(s.hooks), create: async (b) => { const h = { id: "ep_ours", ...b }; s.hooks.push(h); return h; }, update: async (id, b) => { s.changed.push(id); Object.assign(s.hooks.find((h) => h.id === id), b); }, retrieveSecret: async (id) => ({ secret: `made-up-${id}` }) },
  };
  return s;
}

test("makes the five products, the rupee prices and the webhook, in the settings the function reads", async () => {
  const s = pretend(), lines = [], env = await setUp(s.dodo, (l) => lines.push(l));
  assert.equal(s.made, 5); assert.deepEqual([...products(env).values()].map((p) => `${p.plan} ${p.period}`).sort(), ["plus monthly", "plus yearly", "pro monthly", "pro yearly"]);
  assert.ok(boostProduct(env)); assert.deepEqual(s.local.map((l) => l.amount), WANTED.filter((w) => w.inr).map((w) => w.inr));
  assert.equal(s.hooks.at(-1).url, HOOK); assert.equal(env.DODO_PAYMENTS_WEBHOOK_KEY, "made-up-ep_ours"); assert.ok(!lines.join().includes("made-up"));
  assert.ok(EVENTS.includes("payment.succeeded") && EVENTS.includes("dispute.lost"));
});
test("a second time nothing is made twice, a wrong price is put right, and what is not ours is left alone", async () => {
  const s = pretend(), first = await setUp(s.dodo); s.changed = [];
  assert.deepEqual(await setUp(s.dodo), first); assert.deepEqual([s.made, s.changed], [5, ["ep_ours"]]);
  s.products.find((p) => p.metadata.flexmywork === "pro-monthly").price = { ...WANTED[2].price, price: 1 }; s.local[0].amount = 1;
  await setUp(s.dodo); assert.equal(s.made, 5); assert.equal(s.products.find((p) => p.metadata.flexmywork === "pro-monthly").price.price, WANTED[2].price.price); assert.equal(s.local[0].amount, WANTED[0].inr);
  assert.ok(!s.changed.includes("pdt_other") && !s.changed.includes("ep_other")); assert.deepEqual(s.products[0].price, { price: 900 });
});
