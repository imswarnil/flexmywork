# Deploying

The site in `apps/web` is static. It is built by Astro, stored in a private S3 bucket and served by
CloudFront. There are two environments.

| | Staging | Production |
|---|---|---|
| Branch | `staging` | `main` |
| Address | https://staging.flexmywork.com (also https://d5iuajm8yhbwa.cloudfront.net) | https://flexmywork.com |
| Bucket | `flexmywork-web-staging-424052746059` | `flexmywork-web-424052746059` |
| CloudFront | `E6A7N09RR3B5J` | `E3NYV6QR2SS78M` |
| Search engines | blocked (`noindex`, `Disallow: /`) | welcome |
| App | https://staging-app.flexmywork.com, from the same branch | https://app.flexmywork.com, by hand |
| API | its own, with empty tables, once `infra/create-staging-api.sh` has run. Until then forms report that the service is not reachable | `/api/*` goes to the `flexmywork-subscribe` Lambda |

## How a change travels

1. Branch from `staging`: `git switch -c feature/short-name staging`.
2. Open a pull request into `staging`. CI builds the site both ways and runs `scripts/check-site.mjs`.
3. Merge. The `Deploy site` workflow publishes to staging. Look at it there.
4. Open a pull request from `staging` into `main`. Merge. The same workflow publishes to production.

The admin page has no staging: it is worked on locally and published straight to
`admin.flexmywork.com` (`PAGE_ONLY=1 infra/create-site.sh admin`).

## Addresses

| Address | What it is | Staging |
|---|---|---|
| `flexmywork.com` | The public site (`apps/web`) | `staging.flexmywork.com` |
| `www.flexmywork.com` | Redirects to `flexmywork.com` | |
| `app.flexmywork.com` | The product app (`apps/app`), behind sign-in | `staging-app.flexmywork.com` |
| `admin.flexmywork.com` | The team's console, owner and admin only | none: local, then live |
| `flexmywork.auth.ap-south-1.amazoncognito.com` | The sign-in page | the same one |

Each address has its own private bucket and its own CloudFront distribution, so a mistake in one cannot
change another. A new address is made with `infra/create-site.sh`. The one exception is the app's staging: its files are the folder
`_app/` of the site's staging bucket, so the pipeline's role needed no new rights.

## Staging for the site and the app

A push to `staging` publishes both: `Deploy site` when the site changed, `Deploy app to staging` when the app did. The live site follows from
`main`; the live app is published by hand (`scripts/deploy-app.sh`), after its API.

Staging has its own data. Everything has the live name with `staging-` in it (`flexmywork-staging-app`), starts empty and is never filled from
the live tables. It cannot send email, and its rights name nothing that is live. Sign-in uses the same accounts through a client of its own, so a
sign-in made on staging opens nothing on the live app.

1. `infra/create-staging-app.sh`: the address of the app's staging (done).
2. `AWS_PROFILE=<administrator profile> infra/create-staging-api.sh`: roles, functions and paths. An administrator, because it makes roles.
3. `infra/environments.sh`: `APP_MODE=live` and the `APP_CLIENT` the script printed. Until then the app on staging shows the made-up person.
4. After a change in `services/api` or `services/app`: `scripts/deploy-staging-api.sh` first, and the live scripts once it looks right.

Not on staging: payments, files, pictures of public pages, the Claude connector, and the admin console.

## The admin API and console

Not part of the pipeline. From your own machine:

- `infra/create-admin-api.sh` once: the role, the function, and `/api/*` on `admin.flexmywork.com`.
- `scripts/deploy-admin-api.sh` after a change in `services/admin`.
- `PAGE_ONLY=1 infra/create-site.sh admin` after a change in `infra/admin/index.html`, then clear the
  admin distribution's cache.

## Names in AWS

Names say what the thing is, in plain words, starting with `flexmywork-`: `flexmywork-newsletter`
(table), `flexmywork-contact` (table), `flexmywork-subscribe` (function). New things follow the same
pattern, for example `flexmywork-app-entries` or `flexmywork-admin-api`, and roles are named after
what uses them, for example `flexmywork-admin-api-role`. Only bucket names end in the account number,
because a bucket name has to be unique across all of AWS.

A fix that cannot wait: branch from `main`, pull request into `main`, then merge `main` back into `staging`.

## By hand

```bash
pnpm deploy:staging
pnpm deploy:production
```

Both use the `flexmywork` AWS profile, build with the right settings, run the site check, upload, and
clear the CloudFront cache. The check stops the deploy if the title, description, canonical address,
robots rules or structured data are wrong.

## What the check and the cache rules do

- `_astro/*` files have a fingerprint in the name and are cached for a year.
- Pages, `robots.txt`, the sitemap and the `llms` files are always revalidated, so a deploy shows at once.
- `/brand/*` pages are for local review and are never uploaded.
- Unknown addresses return the 404 page with a real 404 status.

## How GitHub gets into AWS

The workflow stores no AWS keys. Each deploy job asks GitHub for a short-lived identity token and swaps
it for the role `flexmywork-github-deploy`, which can only write the two site buckets and clear the two
CloudFront caches. The role comes from the CloudFormation stack `flexmywork-github-deploy`
(`infra/github-oidc.yml`) and trusts only this repository's `staging` and `production` environments.
Its ARN is the repository variable `AWS_DEPLOY_ROLE_ARN`. The `production` environment accepts deploys
only from `main`, `staging` only from `staging`.

If the repository is ever deleted and recreated, its ID changes: redeploy the stack with the new name
(the template's header says how to read it).

## The domain

`flexmywork.com` is the one public address. DNS is at Hostinger: `www` is a CNAME and the root an
ALIAS, both to `d3qanum1ftbksl.cloudfront.net`. The certificate is in ACM (us-east-1) and renews itself as
long as its two `_…` validation CNAMEs stay in DNS. The CloudFront function `flexmywork-rewrite`
(`infra/cf-rewrite.js`) sends `www.flexmywork.com` to `flexmywork.com`. The MX records carry the mailbox: leave them alone.

That function also serves people's pages: `flexmywork.com/<handle>` gets the one page in `apps/app/public/p/`, which the site's
build copies in, and the older `app.flexmywork.com/p/<handle>` is sent there. It is one function for all four addresses, and it is
not published by a deploy. After a change to it or to the list of names (`services/app/src/names.mjs`):

```bash
infra/publish-rewrite.sh              # shows what would change, changes nothing
infra/publish-rewrite.sh apply        # tests it on AWS, publishes, says how to undo it
```

A page added to the site needs its name in that list first; the site check says so. Then publish the app API and this function,
so nobody can take the name. The data and the pictures come through two paths added once with
`infra/create-public-pages.sh staging|production`.

## The app and the admin addresses

`app.flexmywork.com` and `admin.flexmywork.com` each have their own private bucket
(`flexmywork-app-…`, `flexmywork-admin-…`) and their own CloudFront distribution, created once by hand
with `infra/create-site.sh app|admin`. Each has its own certificate in ACM (us-east-1) and a CNAME at
Hostinger. Today both serve one page (`infra/skeleton/`): a Sign in button, marked not to be indexed.
Nothing from `apps/app` or `apps/admin` is deployed there yet. To refresh that page:
`PAGE_ONLY=1 infra/create-site.sh admin`, then clear that distribution's cache.

## Sign-in

One Cognito user pool, `flexmywork`, in Mumbai, created once with `infra/create-signin.sh`.
- Nobody can sign up by themselves. Accounts are created by the owner (`admin-create-user`); Cognito
  emails a temporary password and the person sets their own at first sign-in.
- Every sign-in needs the password and a code sent by email (sent through SES from our domain).
- Two clients without a secret, one per site, using the code flow with PKCE. A sign-in on the admin
  site lasts 8 hours, on the app 30 days.
- Groups `owner` and `admin`. The admin page only lets those through; the admin API must check the
  group again on every request, because a page in a browser can always be changed by its visitor.
- Forgotten password: reset by the owner (`admin-set-user-password` or `admin-reset-user-password`).

## The API (newsletter list, wall, welcome email)

`services/api` is one Lambda function. It is **not** deployed by GitHub Actions, on purpose: the
pipeline's role can only publish static files, so nothing merged into the public repository can change
code that handles email addresses. A maintainer deploys it after review:

```bash
pnpm --filter @flexmywork/api test
scripts/deploy-api.sh
```

- Table `flexmywork-contact`: one row per message from the contact page (`id`, `createdAt`, `status`,
  `name`, `email`, `topic`, `message`, `newsletter`, `source`). Same protections as the list. Each message
  is also emailed to `admin@flexmywork.com` with the sender as reply-to, at most 200 a day
  (`CONTACT_DAILY_CAP`). The sender joins the list only if they ticked the box.
- Table `flexmywork-newsletter`: one row per email. Encrypted, point-in-time recovery, delete protection.

  | Field | What it holds |
  | --- | --- |
  | `email` | the key, lower case |
  | `status` | `active`, `unsubscribed`, or `none`: known to us (an account, a message) but never on the list, so never sent a newsletter |
  | `topics` | set of the emails the person chose to get: `product`, `launch`, `tips` |
  | `segments` | set of labels we put on them: `waitlist`, `wall`, `player`, and by hand or later `user`, `github`, `selfhost`, `contributor`, `paid` |
  | `lastSentAt`, `lastEmail`, `sentCount` | what we last sent them, and how many emails so far |
  | `name`, `accountId`, `lastSeenAt`, `entries`, `country`, `visitors` and more | what the app, the forms and the owner add. All of them: `services/DATA.md` |
  | `token` | the secret in their email links |
  | `source`, `consentAt`, `createdAt`, `updatedAt`, `unsubscribedAt`, `welcomeSentAt` | where and when |
  | `message`, `gif`, `noteAt`, `wall` | their wall note |
  | `score`, `wpm`, `player`, `game`, `scoreAt` | their best score |

  Indexes `wall-index` and `score-index` list notes and scores without reading addresses. Rows whose
  key starts with `#` are counters (the daily welcome-email count) and delete themselves (`expiresAt`).
- Topics and segments are defined once, in `services/api/src/topics.mjs`. To add a topic, add it there
  and deploy the API: the preferences page and the send script pick it up.
- `node scripts/newsletter.mjs count` shows how many people are in each topic and segment;
  `label <segment> <address>` and `unlabel` set a segment by hand.
- Every email links to `/unsubscribe`, where a person ticks the topics they want or leaves entirely.
- The welcome email stops after `WELCOME_DAILY_CAP` sends a day (300), so the form cannot be used to
  flood strangers. People past the cap still join: `node scripts/newsletter.mjs send welcome --missing --yes`.
- The function's role is in `infra/api-role-policy.json`: single-row reads and writes on that table,
  queries on the two indexes, `ses:SendEmail` from `@flexmywork.com` only, and on `flexmywork-signals` adding
  to counts and the rows of one browser at a time. After changing the file: `infra/set-api-role.sh` (shows the
  difference), then `infra/set-api-role.sh apply`.
- Table `flexmywork-signals`: counts of visits about nobody (400 days) and, only after Allow, the steps of one
  browser (90 days). Made once with `infra/create-signals-table.sh`. Rows delete themselves. The API works
  without the table; nothing is counted there then.
- The visitor's country and region reach the API in CloudFront's own headers, which the origin request policy already sends.
- Look after the wall with `node scripts/wall.mjs list | remove <n> | close | open`.

## Email

- Templates: `services/api/src/emails/`. `layout.mjs` is the shared frame, `welcome.mjs` is sent by the
  API at signup, `update.mjs` is a starting point for product updates.
- Pictures in emails are PNG files under `apps/web/public/email/`, served by the site. They are drawn by
  `node scripts/email-art.mjs` from the same characters as the page's street scene. Deploy the site
  before the API when a new picture is added.
- Sending an update:
  ```bash
  node scripts/newsletter.mjs preview update          # writes the HTML to a temp file
  node scripts/newsletter.mjs test update you@x.com   # one address
  node scripts/newsletter.mjs send update             # dry run: how many, and today's SES allowance
  node scripts/newsletter.mjs send update --yes       # really send, one a second
  ```
- Bounces and complaints go on the SES account suppression list automatically. Unsubscribing sets
  `status` to `unsubscribed` and needs the token from the email's own link.
- While SES is in the sandbox it only delivers to verified addresses. Production access has been
  requested; check with `aws sesv2 get-account`.

## Cost and scale: how it stays pay-per-use

Nothing here runs or bills while nobody visits.

- **Pages** are static files on S3 behind CloudFront. A visit is a CDN request; there is no server.
- **The API** is one Lambda function (arm64, 256 MB, 10 s limit). It is only invoked when someone
  signs up, posts or saves a score. The two public lists (`GET /api/wall`, `GET /api/scores`) answer
  with `s-maxage=30`, and the `/api/*` behaviour uses the cache policy in
  `infra/api-cache-policy.json`, so a busy page costs one function call per 30 seconds, not two per visitor. After their own post, the page asks with `?fresh=` to see past the cache.
- **Data** is one on-demand DynamoDB table: billed per read and write, nothing when idle.
- **Email** is SES: billed per message sent.
- **Logs** are kept for 30 days.
- **Ceiling.** The account's Lambda concurrency limit caps how many copies of the function can run at
  once, so a flood is throttled instead of billed without limit. Raise the limit only when real
  traffic needs it.
- Deliberately not used, because they bill every month even when idle: WAF, NAT gateways,
  provisioned concurrency, provisioned table capacity, CloudFront access logs.

Set a monthly cost budget with an email alert in the AWS Billing console (the deploy profile has no
billing access, on purpose).

## Spending limit

One budget, `flexmywork-monthly`, 40 USD a month, on the whole AWS account (us-east-1, where budgets live).

- At **30 USD** spent, and when the forecast for the month passes 40, AWS emails `admin@flexmywork.com`.
- At **40 USD** spent, AWS attaches `infra/budget-stop-policy.json` to the API's role by itself. From
  then on the API cannot send email or use the database: signup, the wall and scores answer with an
  error. These are the parts whose cost grows with use.
- The website itself stays up. Stopping the CDN needs a small function triggered by the budget, which
  the deploy user is not allowed to create (no SNS or EventBridge access).
- AWS counts spending a few hours late, so the stop is not exact to the dollar.
- To start again: `aws iam detach-role-policy --role-name flexmywork-lambda-subscribe-role
  --policy-arn arn:aws:iam::<account>:policy/flexmywork-budget-stop`, or "Reset" on the action in the
  Budgets console. It does not undo itself when the month ends.
