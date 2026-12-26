# The product: app, admin panel, one database

How the pieces fit, what exists today, and how a change reaches people. Some parts are
still a skeleton; the State column says which.

## The pieces

| Piece | Where | What it is | State |
| --- | --- | --- | --- |
| Website | `apps/web` | the public site, flexmywork.com | live |
| App | `apps/app` | **one** codebase (Expo) that becomes the web app, the iOS app and the Android app | web app live behind sign-in, by invitation; iOS and Android not built |
| Admin panel | `apps/admin` | for the team only: users, newsletter, email journeys, cases, roadmap votes, money, releases | skeleton, sample numbers, not deployed |
| API | `services/api` | one function: newsletter, wall, scores today; accounts and the log later | live (newsletter part) |
| Data shapes | `packages/shared` | one description of the data that the app, admin and API all use | written, not stored yet |

## Where each piece lives

| Piece | Address | Hosting |
| --- | --- | --- |
| Website, blog, legal pages | `flexmywork.com` | S3 + CloudFront (as today) |
| Web app | `app.flexmywork.com` | its own S3 bucket + CloudFront distribution |
| Admin panel | `admin.flexmywork.com` | its own S3 bucket + CloudFront distribution |
| API | `/api/*` on each of the three | the same Lambda functions behind each distribution |

Subdomains, not `/app` and `/admin` paths, on purpose. A browser treats each subdomain as a separate
site, so a script injected into a blog post or the marketing site cannot read an app or admin
session; the admin panel can be locked down harder (never cached, never indexed, strict security
headers); and each can be deployed or rolled back alone. It costs nothing extra: a CloudFront
distribution and a bucket have no standing charge.

All three are static files plus the API, in this one repository. A second web app later is one more
folder in `apps/` and one more bucket and distribution.

## The blog and the legal pages

- Blog: posts are written and published in the admin console. The site reads them from the public API when it
  is built (`apps/web/src/lib/console-posts.mjs`); a production build stops if they cannot be read.
  Files in `apps/web/src/content/blog/` are no longer shown.
- `/privacy`, `/terms`, `/contact` are plain pages in `apps/web/src/pages/`. The legal texts are
  drafts for the waitlist stage and need the owner's review before the product opens.

## Who can open the admin panel

- The owner is `admin@flexmywork.com`. Only the owner can add or remove admins.
- Sign-in is email and password **plus a code sent by email, every time** (Cognito with email as the
  second step). No "remember this device".
- Roles are Cognito groups: `owner`, `admin`, `moderator`, `support`, `viewer`. The owner invites a
  person by email and picks the role. The API checks the role on every admin request; the panel
  only hides what a role cannot use.
- Admin accounts live in their own user pool, separate from customers, so a customer account can
  never become an admin by mistake.

## Where the numbers come from

The admin dashboard needs three kinds of numbers. Each has one source, added in this order:

| Numbers | Source | Cost | When |
| --- | --- | --- | --- |
| Accounts, entries, who keeps writing, paying, cases, votes | our own database, through the admin API | nothing extra | with sign-in |
| Which searches bring people to the site | Google Search Console (no script on the site, no cookies) | free | now: the owner verifies the domain |
| How people move through the app: funnels, drop-off | PostHog, in the app only, cookieless, EU hosting | free up to a large monthly allowance | once people use the app |
| Revenue, failed payments | the payments provider | its fees | with the paid plan |

Not Google Analytics: it sets cookies, needs a consent banner, and the privacy page promises no
tracking on the website. Visitor counts for the website can come from CloudFront's own reports.
When any of these is switched on, the privacy page changes first.

## One database for web, iOS and Android

The three apps never talk to a database. They all call the same API, and the API owns the data. So
there is one copy of everything, whichever device a person uses.

- Sign-in: Amazon Cognito (email + code, Google and Apple later). Not created yet.
- Data: one DynamoDB table, `flexmywork-app`, laid out in `packages/shared/src/model.ts`. Not created yet.
- Files (documents): an S3 bucket, private, one folder per person. Not created yet.
- The newsletter list stays in `flexmywork-newsletter`, linked to a person by email.
- All of it is pay-per-use: with no users it costs nothing.

## The admin panel

`apps/admin` is a static site whose sections come from one file, `src/sections.ts`. Run it with
`pnpm --filter @flexmywork/admin dev` (port 4400). Every number is a sample until a section is wired
to the API. **It is not deployed, and must not be until it has sign-in**: it will be limited to
people in the Cognito group `admin`, and the API checks that group again on every admin request.

## How a change reaches people

| What changed | How it ships | Time |
| --- | --- | --- |
| Website | merge `staging` into `main` | minutes |
| Web app | the same, once it has its own address (app.flexmywork.com) | minutes |
| App screens, text, logic | over-the-air update (`eas update`): phones fetch it on next open | minutes |
| Anything native (a new permission, a new native library, an Expo upgrade) | a new store build (`eas build`), then `eas submit`, then Apple and Google review | 1 to 3 days |
| API | `scripts/deploy-api.sh`, by hand | minutes |

Versions: the app's version (`0.1.0` in `apps/app/app.json`) is what people see in the store; raise it
for each store release. The build number is counted up by Expo automatically (`eas.json`). Risky
features go out switched off and are turned on for a few people first (feature switches, `Flag` in
the data shapes).

Automatic store deploys come last: a GitHub workflow that runs `eas build --auto-submit` when a
version tag is pushed. It needs the accounts below and one secret (an Expo token), so it is not set up.

## What only the owner can do

- An Expo account (free) to build the phone apps.
- An Apple Developer account (99 USD a year) for the App Store and TestFlight.
- A Google Play developer account (25 USD, once).
- A payments provider, when there is something to sell.

## Build order

1. Sign-in and the app table: a person can write and read their own log (web first).
2. Wire the admin overview and users to real numbers; give the panel sign-in; deploy it.
3. Resume from the log (the AI part).
4. Phone builds to TestFlight and Play internal testing.
5. Cases, roadmap votes, email journeys, payments: in the order people ask for them.
