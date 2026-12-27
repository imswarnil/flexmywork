# Payments and the three plans

Three plans. **Free** has the whole work log, export and deletion, always. **Plus** and **Pro** raise the limits around it. Payments go
through Dodo Payments, in **test mode**: no real money can move, and in test mode only the team and named testers can
open a checkout. Everyone else reads "Plus and Pro open soon".

## Where things are
| What | Where |
|---|---|
| Prices, and the limits as shown | `packages/shared/pricing.json` (site and app). The amount charged is the product's, at Dodo |
| Limits as enforced | `services/app/src/plan-limits.mjs`, counted only while the app API's `PLAN_LIMITS` is `on` |
| Checkout, portal, webhook | `services/billing/`, the function `flexmywork-billing`, the only one that holds the key |
| The row that says who has which plan | `services/DATA.md`, section 6 |

## How a person gets a paid plan
1. The app asks `POST /api/billing/checkout` for a page at Dodo. Our server picks the product and the way back, and sends an opaque account id.
2. The person pays there. We never see the card.
3. Dodo sends a signed webhook. The signature is checked on the raw bytes, each webhook is done once, and older news never undoes newer.
4. The page they come back to asks our server, which asks Dodo about the session we made. The address they come back to proves nothing.

A payment that fails on renewal leaves the plan on for 5 days. Cancelling keeps it to the end of the paid time. A full refund of the newest
payment, or a dispute, ends it. The owner can give Plus or Pro in the admin console; nothing is charged for that.

## Moving between plans
`POST /api/billing/change` moves a running subscription. Without `sure: true` it only says what the change means, and the app shows that first.

| Move | When | What is paid |
|---|---|---|
| To a larger plan, or the same one by the year | At once, and a new paid time begins | The new price, less what is left of the old one |
| To a smaller plan, or the same one by the month | When the paid time ends. `POST /api/billing/stay` takes it back before that | The smaller price, in place of the renewal |
| To Free | Cancel under Manage | Nothing more |

When the payment for a larger plan fails, the old plan stays. On a smaller plan everything a person made stays: they only cannot add.

## Credits, and what each plan may cost
`services/app/test/cost.test.mjs` works out what a person can cost when they use all of their plan every day, and fails when Plus or Pro would keep
less than three quarters of its price. **Credits are in that sum already**, at `CREDIT_USD` each (`plan-limits.mjs`), though nothing uses them: what
is built later must take one credit for each started US$0.005 that a language model costs us, and stop at the month's number. Then set
`CREDITS_OPEN` there and `creditsOpen` in `pricing.json`. `SHOW=1 node --test test/cost.test.mjs` prints the figures.

## Setting up test mode
In the Dodo dashboard with **Test Mode** on, the owner:
1. Creates four subscription products, with prices that match `packages/shared/pricing.json`, tax not included:
   **Flexmywork Plus monthly** US$5, **Flexmywork Plus yearly** US$48, **Flexmywork Pro monthly** US$10, **Flexmywork Pro yearly** US$96. No trial.
2. For India, adds localized prices to them, in the same order: ₹299, ₹2,899, ₹599 and ₹5,799. Subscriptions by UPI also need Adaptive Currency switched on.
3. Creates an API key (it starts with `dodo_test_`). It needs write access: checkouts are made with it.
4. After `infra/create-billing.sh`, adds a webhook endpoint `https://app.flexmywork.com/api/billing/webhook` and ticks:
   every `subscription.*` event, `payment.succeeded`, `payment.failed`, `refund.succeeded` and every `dispute.*` event.
   Then copies its signing secret (it starts with `whsec_`).

Then, in this order: `infra/create-billing.sh`, `infra/create-app-api.sh`, `scripts/set-dodo-keys.sh`, `scripts/deploy-app-api.sh`, the app and
the site. `PLAN_LIMITS` stays off until people can buy a larger plan: `scripts/set-app-key.sh PLAN_LIMITS`.

Test cards: Dodo's page "Testing Process". 4242 4242 4242 4242 works; 4000 0000 0000 0002 is declined; 4000 0000 0000 0341 pays once and
fails on renewal. Cancel test subscriptions when done: they really renew, and send "[TEST MODE]" emails.

## Going live, later
A decision of the owner, not a deploy. Dodo must have approved the business first, and a lawyer must have read the marked parts of
`terms.astro` and `privacy.astro`. Then: live products, a live key and a live webhook endpoint; on `flexmywork-billing`
`DODO_PAYMENTS_ENVIRONMENT=live_mode` and `BILLING_ALLOW_LIVE=yes` with the live values (`scripts/set-dodo-keys.sh` refuses live keys on purpose, so
this needs a change that somebody reads); on the app API `BILLING_ENVIRONMENT=live_mode`, so a plan paid with a test card stops counting, then
`PLAN_LIMITS=on`; and `"open": true` in `packages/shared/pricing.json`, then publish the site and the app.

## Trying it without Dodo
`pnpm --filter @flexmywork/billing-api local` runs the real functions against a small stand-in for Dodo on this machine.
