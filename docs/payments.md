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
**Chats with the log, and practice interviews (the last ten, for the same days), are the exception.** A new chat over the plan's number lets the oldest go, an unused one goes after the plan's days, and after a
move to a smaller plan the extra ones get a date 30 days on, which the list shows. A larger plan takes the date off. The log and everything a person made never go.

## Credits, and what each plan may cost
`services/app/test/cost.test.mjs` works out what a person can cost when they use all of their plan every day, and fails when Plus or Pro would keep
less than 60% of its price, after AWS and the payment fees. Credits are in that sum at their full cost, `CREDIT_USD` each (`plan-limits.mjs`): a job of the
help with writing takes one credit for each started US$0.001 that a language model costs us, up to the month's number (`docs/writing.md`).
When it is switched on, set `creditsOpen` in `pricing.json`. `SHOW=1 node --test test/cost.test.mjs` prints the figures.

## Boosts: a place on the project board
A person lists a project from the app, we look at it in the console (Projects), and it shows on `flexmywork.com/leaderboard`. Listing is free. A **boost** is a
one-time payment, of an amount the person picks, that places it higher for one week. It has nothing to do with plans.

| What | Where |
|---|---|
| The rules and their numbers, as enforced | `services/app/src/boost-rules.mjs` |
| The same numbers as shown, and `open` for the words on the site | `packages/shared/boost.json` (a test keeps the numbers equal) |
| Checkout, webhook, what a payment is worth | `services/billing/src/boost.mjs` |
| Cards, places, counting | `services/app/src/listings.mjs`, `projectboard.mjs` |

- **Rank.** The sum of confirmed boosts of one project in the calendar week, Monday to Sunday in UTC. On the same sum, who paid first. A boost counts in the week in which we first
  hear that it is paid. On Monday everyone is at zero, and last week's first three stay on a small list.
- **Amounts.** Whole numbers, US$2 to US$500 or ₹99 to ₹45,000, as often as one likes, up to 20 checkouts a day. ₹90 count as US$1: one fixed rate, set by hand, shown on the page. Tax is on top and never counts.
- **What makes it count.** The session must be the one our server made, for our product, and the payment is read again at Dodo each time. The amount in a request is checked
  and written down before anyone can pay, and a payment is never worth more than that. The address of the return page proves nothing. News that comes twice changes nothing.
- **Money back.** A partial refund takes its share off the board, a full one all of it. A dispute counts for nothing until it is won or withdrawn.
- **When we refuse or take down a project after it was paid for,** we pay back what was paid for it in that week, by hand: console, Projects, Boosts gives the number of the boost;
  find the payment with that `boost` in its metadata in the Dodo dashboard and refund it. The board follows by itself. The person sees the reason in the app. Nothing does this
  for us, so do it the same day. A person who takes their own project down gets nothing back; if they list it again in the same week the boost counts again.
- **Test payments** are not on the live board. They show only where the app API has `PROJECTS_SHOW_TEST=yes` (staging), and never once `BILLING_ENVIRONMENT` is `live_mode`.

The product at Dodo (Test Mode on): **one time**, **pay what you want** on, base currency **USD**, minimum price **US$1**, tax not included. The minimum is under ours because ₹99 is
US$1.10; ours is checked on our server. Dodo takes only USD, GBP or EUR as the base of such a price, so we send US cents and ask for rupees with `billing_currency`: that needs **Adaptive
Currency** switched on, and Dodo turns the dollars into rupees at its own rate, so the sum on its page can differ a little. Give the product's id to `scripts/set-dodo-keys.sh`
(the last question). Without it the app says that boosting is not open yet, and listing works. The webhook needs the same events as below.

In this order: `infra/create-app-api.sh` and `infra/create-billing.sh` (rights), `scripts/deploy-admin-api.sh`, `scripts/deploy-app-api.sh`, `scripts/deploy-billing.sh`, `infra/create-projects.sh`,
`scripts/set-dodo-keys.sh`, `infra/publish-rewrite.sh` (the name `projects`), then the site, the app and the console page. To close the board: `infra/create-projects.sh off`.
Before real money: the marked part of `terms.astro` read by a lawyer, and `"open": true` in `boost.json`.

## Setting up test mode
1. In the Dodo dashboard switch **Test Mode** on, then Developer, API Keys: make a key with write access and copy it.
2. Run `scripts/setup-dodo.sh paste` (it takes the key from the clipboard), or `scripts/setup-dodo.sh` in a terminal, which asks for it.

That one command finds or makes the four plans with the prices of `packages/shared/pricing.json`, their rupee prices, the boost, and the webhook
`https://app.flexmywork.com/api/billing/webhook` with its events. It fetches the signing secret and saves everything in the settings of `flexmywork-billing`.
Nothing is shown, a live key is refused, and products and webhooks that are not ours are not touched. After a price changed, run it again.
3. For UPI and for boosts in rupees, switch on **Adaptive Currency** in Dodo's settings. This is a switch in the dashboard, not part of the command.

`scripts/set-dodo-keys.sh` still sets single values by hand (testers, for example), and `scripts/set-dodo-keys.sh off` takes the keys off.

Then, in this order: `infra/create-billing.sh`, `infra/create-app-api.sh`, `scripts/setup-dodo.sh`, `scripts/deploy-app-api.sh`, the app and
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
